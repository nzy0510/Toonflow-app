import type { Knex } from "knex";

export interface VideoPromptStoryboard {
  videoDesc: string | null;
  prompt: string | null;
  track: string | null;
  duration: string | null;
  shouldGenerateImage: number | null;
}

export function isSeedance2Model(modelName: string): boolean {
  const normalized = modelName.toLowerCase().replace(/\./g, "-").replace(/_/g, "-");
  return /(?:^|-)seedance-2(?:-0)?(?:-|$)/.test(normalized);
}

export async function getTrackStoryboards(db: Knex, trackId: number, projectId: number): Promise<VideoPromptStoryboard[]> {
  const rows = await db("o_storyboard")
    .where({ trackId, projectId })
    .orderBy("index", "asc")
    .orderBy("id", "asc")
    .select("videoDesc", "prompt", "track", "duration", "shouldGenerateImage");
  return rows.filter((row: VideoPromptStoryboard) => row.videoDesc?.trim());
}
