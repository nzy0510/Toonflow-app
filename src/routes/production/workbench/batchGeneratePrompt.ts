import express from "express";
import u from "@/utils";
import pLimit from "p-limit";
import { z } from "zod";
import { success, error } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";
import fs from "fs/promises";
import path from "path";
import {
  buildVideoPromptReferenceContext,
  getLinkedAudioAssetIds,
  getTrackStoryboards,
  getVideoPromptAssetConsistencyConstraint,
  getVideoPromptOutputConstraint,
  isSeedance2Model,
} from "@/lib/videoPromptContext";
const router = express.Router();

export default router.post(
  "/",
  validateFields({
    projectId: z.number(),
    trackData: z.array(
      z.object({
        trackId: z.number(),
        info: z.array(
          z.object({
            id: z.number(),
            sources: z.string(),
            fileType: z.enum(["image", "video", "audio"]).optional(),
          }),
        ),
      }),
    ),
    mode: z.string(),
    model: z.string(),
    concurrentCount: z.number().int().min(1).optional(), //并发数
  }),
  async (req, res) => {
    const { trackData, projectId, mode, model, concurrentCount = 5 } = req.body;
    try {
      // 预加载公共数据
      const [id, modelData] = model.split(/:(.+)/);
      const projectData = await u.db("o_project").select("*").where({ id: projectId }).first();
      if (!projectData) return res.status(404).send(error("项目不存在"));
      const videoPrompt = await u.db("o_prompt").where("type", "videoPromptGeneration").first();
      let videoPromptGeneration = "" as string | undefined;

      const modelPromptData = await u.db("o_modelPrompt").where("vendorId", id).where("model", modelData).first();
      //查询到 有绑定对应视频提示词
      if (modelPromptData) {
        const modelPromptRoot = u.getPath(["modelPrompt"]);
        try {
          const fullPath = path.join(modelPromptRoot, modelPromptData?.path!);
          const content = await fs.readFile(fullPath, "utf-8");
          videoPromptGeneration = content ?? "";
        } catch {}
      }

      // 未查询到绑定，根据模型名称 + mode 自动匹配 modelPrompt/video/ 下的文件
      if (!videoPromptGeneration) {
        const modelPromptRoot = u.getPath(["modelPrompt"]);
        const videoPromptDir = path.join(modelPromptRoot, "video");
        const modelLower = (modelData ?? "").toLowerCase();

        let fileName: string | null = null;

        if (modelLower.includes("wan") && modelLower.includes("2.6")) {
          // wan2.6 系列 => 单图首尾帧模式
          fileName = "wan2.6Single-imageFirstFrameMode.md";
        } else if (isSeedance2Model(modelData)) {
          // seedance 2.0 / 2-0 系列
          fileName = "seedance2Multi-parameterMode.md";
        } else if (mode === "startEndRequired" || mode === "endFrameOptional" || mode === "startFrameOptional") {
          // body.mode 为首尾帧相关 => 通用首尾帧模式
          fileName = "universalFirstAndLastFrameMode.md";
        } else if (typeof mode === "string" && mode.startsWith('["') && mode.endsWith('"]')) {
          // 其他 => 通用多参模式
          fileName = "universalMulti-parameterMode.md";
        }
        if (fileName) {
          try {
            const fullPath = path.join(videoPromptDir, fileName);
            videoPromptGeneration = await fs.readFile(fullPath, "utf-8");
          } catch {
            // 文件不存在则忽略，继续用备选
          }
        }
      }

      //备选
      if (!videoPromptGeneration) {
        if (videoPrompt && videoPrompt.useData) {
          videoPromptGeneration = videoPrompt.useData;
        } else {
          videoPromptGeneration = videoPrompt?.data ?? undefined;
        }
      }

      const outputConstraint = getVideoPromptOutputConstraint(model);
      if (outputConstraint) videoPromptGeneration = `${videoPromptGeneration ?? ""}\n\n${outputConstraint}`;
      videoPromptGeneration = `${videoPromptGeneration ?? ""}\n\n${getVideoPromptAssetConsistencyConstraint()}`;

      const artStyle = projectData?.artStyle || "无";
      const visualManual = u.getArtPrompt(artStyle, "art_skills", "art_storyboard_video");
      await u
        .db("o_videoTrack")
        .whereIn(
          "id",
          trackData.map((t: { trackId: number }) => t.trackId),
        )
        .where("projectId", projectId)
        .update({ state: "生成中", reason: "" });
      // 并发控制：每个 track 独立走 查询→拼装→AI调用→更新 流程
      const limit = pLimit(concurrentCount ?? 5);
      const tasks = trackData.map((track: { trackId: number; info: { id: number; sources: string; fileType?: "image" | "video" | "audio" }[] }) =>
        limit(async () => {
          try {
          // 查询参数
          const images = await Promise.all(
            track.info
              .filter((item: { sources: string }) => item.sources === "assets")
              .map(async (item: { id: number; sources: string; fileType?: "image" | "video" | "audio" }) => {
                // 查询素材
                const assetsData = await u
                  .db("o_assets")
                  .leftJoin("o_image", "o_image.id", "o_assets.imageId")
                  .where("o_assets.id", item.id)
                  .where("o_assets.projectId", projectId)
                  .select(
                    "o_assets.id",
                    "o_assets.type",
                    "o_assets.name",
                    "o_assets.describe",
                    "o_assets.prompt",
                    "o_image.filePath",
                  )
                  .first();
                return {
                  ...assetsData,
                  mediaType: item.fileType,
                  _type: "assets",
                };
              }),
          );

          // 参考资产由前端选择；剧情分镜必须始终以轨道数据为准。
          const assets: any[] = [];
          const storyboard = await getTrackStoryboards(u.db, track.trackId, projectId);
          if (!storyboard.length) throw new Error("当前视频轨道没有可用的分镜文字");
          const selectedStoryboardIds = new Set(
            track.info.filter((item) => item.sources === "storyboard").map((item) => item.id),
          );
          const storyboardReferences = storyboard.filter(
            (item) => selectedStoryboardIds.has(item.id) && Boolean(item.filePath),
          );
          for (const item of images) {
            if (!item) continue;
            if (item._type === "assets")
              assets.push({
                id: item.id,
                type: item.type,
                name: item.name,
                describe: item.describe,
                prompt: item.prompt,
                filePath: item.filePath,
                mediaType: item.mediaType,
              });
          }

          const assetsAudioRecord = await getLinkedAudioAssetIds(u.db, assets);

          const content = `
          **模型名称**：${modelData},
          ${buildVideoPromptReferenceContext(assets, storyboardReferences, assetsAudioRecord)},
          **分镜信息**：${storyboard.map(
            (i: any) => `<storyboardItem
  videoDesc='${i.videoDesc}'
  duration='${i.duration}'
></storyboardItem>`,
          )},
          **强制输出要求**：
          ${outputConstraint || "遵循所选模型提示词模板的输出语言和格式。"}
          `;

            const { text } = await u.Ai.Text("universalAi").invoke({
              system: videoPromptGeneration,
              messages: [
                {
                  role: "assistant",
                  content: `${visualManual}`,
                },
                {
                  role: "user",
                  content: content,
                },
              ],
            });

            await u.db("o_videoTrack").where({ id: track.trackId, projectId }).update({
              prompt: text,
              state: "已完成",
            });

            return { trackId: track.trackId, text };
          } catch (e: any) {
            await u
              .db("o_videoTrack")
              .where({ id: track.trackId, projectId })
              .update({ state: "生成失败", reason: u.error(e).message });
          }
        }),
      );

      // 后台执行，不等待结果
      void Promise.all(tasks).catch((err) => console.error("[批量生成视频提示词失败]", u.error(err).message));
      res.status(200).send(success("开始生成提示词"));
    } catch (e) {
      res.status(400).send(error(u.error(e).message));
    }
  },
);
