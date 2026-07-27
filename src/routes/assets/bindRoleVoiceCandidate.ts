import express from "express";
import u from "@/utils";
import { z } from "zod";
import { db } from "@/utils/db";
import { error, success } from "@/lib/responseFormat";
import { validateFields } from "@/middleware/middleware";

const router = express.Router();

function parseMeta(value: string | null | undefined) {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

export default router.post(
  "/",
  validateFields({ projectId: z.number(), roleAssetsId: z.number(), candidateId: z.number() }),
  async (req, res) => {
    const { projectId, roleAssetsId, candidateId } = req.body;
    const [role, candidate] = await Promise.all([
      u.db("o_assets").where({ id: roleAssetsId, projectId, type: "role" }).first(),
      u.db("o_assets").where({ id: candidateId, projectId, type: "audio" }).whereNull("assetsId").first(),
    ]);
    const meta = parseMeta(candidate?.remark);
    if (!role || !candidate || meta.provider !== "volcengineVoiceDesign" || meta.roleAssetsId !== roleAssetsId || meta.state !== "已完成") {
      return res.status(400).send(error("该音色候选不可绑定到当前角色"));
    }
    await db.transaction(async (trx) => {
      await trx("o_assetsRole2Audio").where("assetsRoleId", roleAssetsId).delete();
      await trx("o_assetsRole2Audio").insert({ assetsRoleId: roleAssetsId, assetsAudioId: candidateId });
      await trx("o_assets").where("id", candidateId).update({ remark: JSON.stringify({ ...meta, state: "已绑定" }) });
    });
    res.status(200).send(success({ message: "已绑定角色专属音色" }));
  },
);
