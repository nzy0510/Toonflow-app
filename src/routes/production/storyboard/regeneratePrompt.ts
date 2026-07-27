import express from "express";
import { z } from "zod";
import u from "@/utils";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";
import { regenerateStoryboardImagePrompt } from "@/lib/storyboardPromptRegeneration";

const router = express.Router();

export default router.post(
  "/",
  validateFields({
    id: z.number(),
    projectId: z.number(),
    save: z.boolean().optional(),
  }),
  async (req, res) => {
    const { id, projectId, save = false } = req.body;
    try {
      const storyboard = await u.db("o_storyboard").where({ id, projectId }).select("id", "videoDesc").first();
      if (!storyboard) return res.status(404).send(error("分镜不存在"));
      if (!storyboard.videoDesc?.trim()) return res.status(400).send(error("当前分镜缺少文字分镜，无法生成图片提示词"));

      const project = await u.db("o_project").where({ id: projectId }).select("artStyle").first();
      if (!project) return res.status(404).send(error("项目不存在"));

      const assets = await u
        .db("o_assets2Storyboard")
        .where("o_assets2Storyboard.storyboardId", id)
        .join("o_assets", "o_assets.id", "o_assets2Storyboard.assetId")
        .leftJoin("o_image", "o_image.id", "o_assets.imageId")
        .orderBy("o_assets2Storyboard.rowid")
        .select(
          "o_assets.id",
          "o_assets.type",
          "o_assets.name",
          "o_assets.describe",
          "o_assets.prompt",
          "o_image.filePath",
        );

      const artStylePrompt = project.artStyle
        ? u.getArtPrompt(project.artStyle, "art_skills", "director_storyboard")
        : "";
      const prompt = await regenerateStoryboardImagePrompt(
        {
          videoDesc: storyboard.videoDesc,
          artStylePrompt,
          assets: assets.map((asset) => ({
            id: asset.id,
            type: asset.type,
            name: asset.name,
            describe: asset.describe,
            prompt: asset.prompt,
            hasReferenceImage: Boolean(asset.filePath),
          })),
        },
        async ({ system, user }) => {
          const { text } = await u.Ai.Text("universalAi").invoke({
            system,
            messages: [{ role: "user", content: user }],
          });
          return text;
        },
      );

      if (save) await u.db("o_storyboard").where({ id, projectId }).update({ prompt });

      res.status(200).send(success({ prompt }));
    } catch (e) {
      res.status(400).send(error(u.error(e).message));
    }
  },
);
