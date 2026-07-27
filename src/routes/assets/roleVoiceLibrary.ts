import express from "express";
import u from "@/utils";
import { z } from "zod";
import { db } from "@/utils/db";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";
import { fetchAudio, getDesignedVoice, listVoiceSlots } from "@/utils/volcengineVoice";

const router = express.Router();

const schema = {
  action: z.enum(["list", "import", "update", "bind", "unbind"]),
  projectId: z.number(),
  speakerId: z.string().optional(),
  voiceAssetId: z.number().optional(),
  roleAssetsId: z.number().optional(),
  name: z.string().trim().min(1).max(80).optional(),
  describe: z.string().trim().max(200).optional(),
};

function readMeta(value: string | null | undefined) {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

function writeMeta(meta: Record<string, unknown>, updates: Record<string, unknown>) {
  return JSON.stringify({ ...meta, ...updates });
}

async function getLocalVoice(projectId: number, voiceAssetId?: number, speakerId?: string) {
  const candidates = await u.db("o_assets").where({ projectId, type: "audio" }).whereNull("assetsId").orderBy("startTime", "desc");
  return candidates.find((item) => {
    if (voiceAssetId && item.id !== voiceAssetId) return false;
    const meta = readMeta(item.remark);
    return meta.provider === "volcengineVoiceDesign" && (!speakerId || meta.speakerId === speakerId);
  });
}

async function getLibrary(projectId: number) {
  const [slots, audioAssets, roles] = await Promise.all([
    listVoiceSlots(),
    u.db("o_assets").where({ projectId, type: "audio" }).whereNull("assetsId").orderBy("startTime", "desc"),
    u.db("o_assets").where({ projectId, type: "role" }).select("id", "name"),
  ]);
  const localAssets = audioAssets
    .map((item) => ({ item, meta: readMeta(item.remark) }))
    .filter(({ meta }) => meta.provider === "volcengineVoiceDesign");
  const parentIds = localAssets.map(({ item }) => item.id).filter(Boolean) as number[];
  const samples = parentIds.length
    ? await u
        .db("o_assets")
        .leftJoin("o_image", "o_assets.imageId", "o_image.id")
        .select("o_assets.assetsId", "o_image.filePath")
        .whereIn("o_assets.assetsId", parentIds)
        .orderBy("o_assets.startTime", "desc")
    : [];
  const bindings = parentIds.length
    ? await u
        .db("o_assetsRole2Audio")
        .leftJoin("o_assets", "o_assetsRole2Audio.assetsRoleId", "o_assets.id")
        .select("o_assetsRole2Audio.assetsAudioId", "o_assetsRole2Audio.assetsRoleId", "o_assets.name as roleName")
        .whereIn("o_assetsRole2Audio.assetsAudioId", parentIds)
    : [];

  const data = await Promise.all(
    slots.map(async (slot) => {
      const local = localAssets.find(({ meta }) => meta.speakerId === slot.speakerId);
      const sample = local && samples.find((item) => item.assetsId === local.item.id);
      const binding = local && bindings.find((item) => item.assetsAudioId === local.item.id);
      return {
        speakerId: slot.speakerId,
        platformState: slot.state,
        availableTrainingTimes: slot.availableTrainingTimes,
        platformAlias: slot.alias || "",
        platformCreateTime: slot.createTime || null,
        platformVersion: slot.version || "",
        platformExpireTime: slot.expireTime || null,
        voiceAssetId: local?.item.id || null,
        name: local?.item.name || "",
        describe: local?.item.describe || "",
        fileUrl: sample?.filePath ? await u.oss.getFileUrl(sample.filePath) : "",
        roleAssetsId: binding?.assetsRoleId || null,
        roleName: binding?.roleName || "",
      };
    }),
  );
  return { slots: data, roles };
}

export default router.post("/", validateFields(schema), async (req, res) => {
  const { action, projectId, speakerId, voiceAssetId, roleAssetsId, name, describe } = req.body;
  try {
    if (action === "list") return res.status(200).send(success(await getLibrary(projectId)));

    if (action === "import") {
      if (!speakerId) return res.status(400).send(error("缺少 Speaker ID"));
      const existing = await getLocalVoice(projectId, undefined, speakerId);
      if (existing) return res.status(200).send(success({ voiceAssetId: existing.id, imported: false }));

      const slots = await listVoiceSlots();
      const platformSlot = slots.find((slot) => slot.speakerId === speakerId && slot.state === "Success");
      if (!platformSlot) {
        return res.status(400).send(error("仅能导入平台中训练完成的音色槽位"));
      }
      const result = platformSlot.demoAudio ? { demo_audio: platformSlot.demoAudio } : await getDesignedVoice(speakerId);
      if (!result?.demo_audio) return res.status(400).send(error("平台未返回该音色的试听音频，暂时无法导入"));

      const savePath = `/${projectId}/assets/audio/${u.uuid()}.mp3`;
      await u.oss.writeFile(savePath, await fetchAudio(result.demo_audio));
      const imported = await db.transaction(async (trx) => {
        const [parentId] = await trx("o_assets").insert({
          name: platformSlot.alias || `平台音色 ${speakerId}`,
          describe: "",
          remark: JSON.stringify({ provider: "volcengineVoiceDesign", speakerId, mode: "platform", state: "已完成", imported: true, platformAlias: platformSlot.alias || "" }),
          type: "audio",
          projectId,
          startTime: Date.now(),
        });
        const [sampleId] = await trx("o_assets").insert({
          name: `${platformSlot.alias || `平台音色 ${speakerId}`} 试听`,
          prompt: JSON.stringify({ provider: "volcengineVoiceDesign", speakerId }),
          type: "audio",
          assetsId: parentId,
          projectId,
          startTime: Date.now(),
        });
        const [imageId] = await trx("o_image").insert({ filePath: savePath, type: "audio", assetsId: sampleId, state: "已完成" });
        await trx("o_assets").where("id", sampleId).update({ imageId });
        return parentId;
      });
      return res.status(200).send(success({ voiceAssetId: imported, imported: true }));
    }

    if (action === "update") {
      if (!voiceAssetId || !name) return res.status(400).send(error("缺少音色资产或名称"));
      const voice = await getLocalVoice(projectId, voiceAssetId);
      if (!voice) return res.status(404).send(error("未找到项目内音色"));
      await u.db("o_assets").where("id", voice.id).update({ name, describe: describe || "" });
      return res.status(200).send(success({ message: "本地音色信息已保存" }));
    }

    if (action === "bind") {
      if (!voiceAssetId || !roleAssetsId) return res.status(400).send(error("缺少音色或角色"));
      const [voice, role] = await Promise.all([
        getLocalVoice(projectId, voiceAssetId),
        u.db("o_assets").where({ id: roleAssetsId, projectId, type: "role" }).first(),
      ]);
      if (!voice || !role) return res.status(404).send(error("未找到项目内音色或角色"));
      const meta = readMeta(voice.remark);
      await db.transaction(async (trx) => {
        await trx("o_assetsRole2Audio").where("assetsRoleId", roleAssetsId).delete();
        await trx("o_assetsRole2Audio").where("assetsAudioId", voice.id).delete();
        await trx("o_assetsRole2Audio").insert({ assetsRoleId: roleAssetsId, assetsAudioId: voice.id });
        await trx("o_assets").where("id", voice.id).update({ remark: writeMeta(meta, { roleAssetsId, state: "已绑定" }) });
      });
      return res.status(200).send(success({ message: "已绑定角色专属音色" }));
    }

    if (action === "unbind") {
      if (!voiceAssetId) return res.status(400).send(error("缺少音色资产"));
      const voice = await getLocalVoice(projectId, voiceAssetId);
      if (!voice) return res.status(404).send(error("未找到项目内音色"));
      const meta = readMeta(voice.remark);
      await db.transaction(async (trx) => {
        await trx("o_assetsRole2Audio").where("assetsAudioId", voice.id).delete();
        await trx("o_assets").where("id", voice.id).update({ remark: writeMeta(meta, { roleAssetsId: null, state: "已完成" }) });
      });
      return res.status(200).send(success({ message: "已解除角色音色绑定" }));
    }

    return res.status(400).send(error("不支持的操作"));
  } catch (err) {
    return res.status(500).send(error(u.error(err).message));
  }
});
