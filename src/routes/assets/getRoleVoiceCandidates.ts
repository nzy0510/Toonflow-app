import express from "express";
import u from "@/utils";
import { z } from "zod";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";

const router = express.Router();

function parseVoiceCandidate(value: string | null | undefined) {
  try {
    const data = JSON.parse(value || "{}");
    return data?.provider === "volcengineVoiceDesign" ? data : null;
  } catch {
    return null;
  }
}

export default router.post(
  "/",
  validateFields({ projectId: z.number(), roleAssetsId: z.number() }),
  async (req, res) => {
    const { projectId, roleAssetsId } = req.body;
    const role = await u.db("o_assets").where({ id: roleAssetsId, projectId, type: "role" }).first();
    if (!role) return res.status(404).send(error("未找到角色资产"));

    const parents = await u.db("o_assets").where({ projectId, type: "audio" }).whereNull("assetsId").orderBy("startTime", "desc");
    const matched = parents
      .map((item) => ({ item, meta: parseVoiceCandidate(item.remark) }))
      .filter(({ meta }) => meta?.roleAssetsId === roleAssetsId);
    const parentIds = matched.map(({ item }) => item.id).filter(Boolean) as number[];
    const samples = parentIds.length
      ? await u.db("o_assets").leftJoin("o_image", "o_assets.imageId", "o_image.id").select("o_assets.assetsId", "o_image.filePath").whereIn("o_assets.assetsId", parentIds)
      : [];

    const data = await Promise.all(
      matched.map(async ({ item, meta }) => {
        const sample = samples.find((value) => value.assetsId === item.id);
        return {
          id: item.id,
          speakerId: meta.speakerId,
          mode: meta.mode,
          prompt: meta.prompt,
          text: meta.text,
          state: meta.state,
          errorReason: meta.errorReason || "",
          fileUrl: sample?.filePath ? await u.oss.getFileUrl(sample.filePath) : "",
          createdAt: item.startTime,
        };
      }),
    );
    res.status(200).send(success(data));
  },
);
