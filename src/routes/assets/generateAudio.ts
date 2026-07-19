import express from "express";
import u from "@/utils";
import { db } from "@/utils/db";
import { z } from "zod";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";

const router = express.Router();

export default router.post(
  "/",
  validateFields({
    projectId: z.number(),
    name: z.string().min(1),
    describe: z.string().optional().default(""),
    text: z.string().min(1),
    model: z.string().min(1),
    voice: z.string().min(1),
    roleAssetsId: z.number().optional(),
    speechRate: z.number().min(-50).max(100).optional().default(0),
    pitchRate: z.number().min(-12).max(12).optional().default(0),
    volume: z.number().min(-50).max(100).optional().default(0),
  }),
  async (req, res) => {
    const { projectId, name, describe, text, model, voice, roleAssetsId, speechRate, pitchRate, volume } = req.body;
    let savePath: string | undefined;

    try {
      if (roleAssetsId) {
        const role = await u.db("o_assets").where({ id: roleAssetsId, projectId }).first();
        if (!role) return res.status(404).send(error("未找到要绑定的角色资产"));
      }

      savePath = `/${projectId}/assets/audio/${u.uuid()}.mp3`;
      const audio = await u.Ai.Audio(model).run({ text, voice, speechRate, pitchRate, volume, referenceList: [] });
      await audio.save(savePath);

      const result = await db.transaction(async (trx) => {
        const [audioAssetId] = await trx("o_assets").insert({
          name,
          describe,
          type: "audio",
          projectId,
          startTime: Date.now(),
        });
        const [audioItemId] = await trx("o_assets").insert({
          name: `${name} 音色样本`,
          describe,
          prompt: JSON.stringify({ model, voice, speechRate, pitchRate, volume, text }),
          type: "audio",
          assetsId: audioAssetId,
          projectId,
          startTime: Date.now(),
        });
        const [imageId] = await trx("o_image").insert({
          filePath: savePath,
          type: "audio",
          assetsId: audioItemId,
          state: "已完成",
        });
        await trx("o_assets").where("id", audioItemId).update({ imageId });

        if (roleAssetsId) {
          await trx("o_assetsRole2Audio").where("assetsRoleId", roleAssetsId).delete();
          await trx("o_assetsRole2Audio").insert({ assetsRoleId: roleAssetsId, assetsAudioId: audioAssetId });
        }
        return { audioAssetId, audioItemId, imageId };
      });

      res.status(200).send(success({ ...result, filePath: savePath, fileUrl: await u.oss.getFileUrl(savePath) }));
    } catch (err) {
      if (savePath) await u.oss.deleteFile(savePath).catch(() => {});
      res.status(500).send(error(u.error(err).message));
    }
  },
);
