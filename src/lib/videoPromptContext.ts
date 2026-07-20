import type { Knex } from "knex";

export interface VideoPromptStoryboard {
  videoDesc: string | null;
  prompt: string | null;
  track: string | null;
  duration: string | null;
  shouldGenerateImage: number | null;
}

export function isSeedance2Model(modelName: string): boolean {
  const normalized = modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return /(?:^|-)seedance-2(?:-0)?(?:-|$)/.test(normalized);
}

export function getVideoPromptOutputConstraint(modelName: string): string {
  if (!isSeedance2Model(modelName)) return "";
  return [
    "最终输出要求（最高优先级）：",
    "1. 全部使用简体中文；台词保持剧本原文，模型名和素材引用标记除外。",
    "2. 严格按“主体定义 → 镜头分镜 → 风格约束”三段结构输出。",
    "3. 不得输出英文版通用多参格式，不得输出 [References]、[Instruction]、Visual、Motion、Camera、Audio 或 Narrative 标题。",
  ].join("\n");
}

export async function getTrackStoryboards(db: Knex, trackId: number, projectId: number): Promise<VideoPromptStoryboard[]> {
  const rows = await db("o_storyboard")
    .where({ trackId, projectId })
    .orderBy("index", "asc")
    .orderBy("id", "asc")
    .select("videoDesc", "prompt", "track", "duration", "shouldGenerateImage");
  return rows.filter((row: VideoPromptStoryboard) => row.videoDesc?.trim());
}
