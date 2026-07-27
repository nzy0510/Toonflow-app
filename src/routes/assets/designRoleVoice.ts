import express from "express";
import u from "@/utils";
import { z } from "zod";
import { db } from "@/utils/db";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";
import { designVoice, fetchAudio, listVoiceSlots } from "@/utils/volcengineVoice";

const router = express.Router();

const schema = {
  projectId: z.number(),
  roleAssetsId: z.number(),
  mode: z.enum(["text", "image"]),
  prompt: z.string().trim().min(2).max(200),
  text: z.string().trim().min(1).max(300),
  candidateCount: z.number().int().min(1).max(3).default(3),
  imageBase64: z.string().max(15 * 1024 * 1024).optional(),
};

function readMeta(value: string | null | undefined) {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

export default router.post(
  "/",
  validateFields(schema),
  async (req, res) => {
    const { projectId, roleAssetsId, mode, prompt, text, candidateCount, imageBase64 } = req.body;
    const role = await u.db("o_assets").where({ id: roleAssetsId, projectId, type: "role" }).first();
    if (!role) return res.status(404).send(error("未找到角色资产"));

    let referenceImage = imageBase64;
    if (mode === "image" && !referenceImage) {
      const image = role.imageId ? await u.db("o_image").where("id", role.imageId).first() : null;
      if (!image?.filePath) return res.status(400).send(error("图生音色需要上传角色图，或先为角色生成图片"));
      referenceImage = await u.oss.getImageBase64(image.filePath);
    }

    try {
      const allSlots = await listVoiceSlots();
      const existingAudio = await u.db("o_assets").where({ type: "audio" }).whereNull("assetsId").select("remark");
      const usedSpeakerIds = new Set(
        existingAudio.map((item) => readMeta(item.remark).speakerId).filter(Boolean),
      );
      const slots = allSlots.filter((slot) => slot.state === "Unknown" && !usedSpeakerIds.has(slot.speakerId)).slice(0, candidateCount);
      if (slots.length < candidateCount) {
        return res.status(400).send(error(`可用未训练音色槽位仅剩 ${slots.length} 个；请减少候选数或在豆包语音控制台增加音色槽位`));
      }

      const reserved = await db.transaction(async (trx) => {
        const list: { id: number; speakerId: string }[] = [];
        for (const slot of slots) {
          const [id] = await trx("o_assets").insert({
            name: `${role.name} 音色候选`,
            describe: prompt,
            remark: JSON.stringify({ provider: "volcengineVoiceDesign", roleAssetsId, speakerId: slot.speakerId, mode, prompt, text, state: "生成中" }),
            type: "audio",
            projectId,
            startTime: Date.now(),
          });
          list.push({ id, speakerId: slot.speakerId });
        }
        return list;
      });

      const candidates = await Promise.all(
        reserved.map(async (candidate) => {
          try {
            const result = await designVoice({ speakerId: candidate.speakerId, prompt, text, imageBase64: referenceImage });
            if (!result?.demo_audio) throw new Error("豆包语音未返回试听音频");
            const savePath = `/${projectId}/assets/audio/${u.uuid()}.mp3`;
            await u.oss.writeFile(savePath, await fetchAudio(result.demo_audio));
            await db.transaction(async (trx) => {
              const [sampleId] = await trx("o_assets").insert({
                name: `${role.name} 音色试听`,
                describe: prompt,
                prompt: JSON.stringify({ provider: "volcengineVoiceDesign", speakerId: candidate.speakerId, text }),
                type: "audio",
                assetsId: candidate.id,
                projectId,
                startTime: Date.now(),
              });
              const [imageId] = await trx("o_image").insert({ filePath: savePath, type: "audio", assetsId: sampleId, state: "已完成" });
              await trx("o_assets").where("id", sampleId).update({ imageId });
              await trx("o_assets").where("id", candidate.id).update({
                remark: JSON.stringify({ provider: "volcengineVoiceDesign", roleAssetsId, speakerId: candidate.speakerId, mode, prompt, text, state: "已完成" }),
              });
            });
            return { id: candidate.id, speakerId: candidate.speakerId, state: "已完成", fileUrl: await u.oss.getFileUrl(savePath) };
          } catch (err) {
            const message = u.error(err).message;
            await u.db("o_assets").where("id", candidate.id).update({
              remark: JSON.stringify({ provider: "volcengineVoiceDesign", roleAssetsId, speakerId: candidate.speakerId, mode, prompt, text, state: "生成失败", errorReason: message }),
            });
            return { id: candidate.id, speakerId: candidate.speakerId, state: "生成失败", errorReason: message };
          }
        }),
      );
      res.status(200).send(success(candidates));
    } catch (err) {
      res.status(500).send(error(u.error(err).message));
    }
  },
);
