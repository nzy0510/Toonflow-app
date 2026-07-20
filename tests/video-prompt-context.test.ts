import assert from "node:assert/strict";
import test from "node:test";
import type { Knex } from "knex";
import { getTrackStoryboards, getVideoPromptOutputConstraint, isSeedance2Model } from "../src/lib/videoPromptContext";

test("recognizes AiToEarn and Volcengine Seedance 2 model names", () => {
  assert.equal(isSeedance2Model("seedance-2-fast-beta"), true);
  assert.equal(isSeedance2Model("seedance-2-beta-1080p"), true);
  assert.equal(isSeedance2Model("doubao-seedance-2-0-fast-260128"), true);
  assert.equal(isSeedance2Model("seedance-1-0"), false);
});

test("forces every Seedance 2 variant to return the Chinese three-part format", () => {
  const constraint = getVideoPromptOutputConstraint("aitoearn:seedance-2-fast-beta");

  assert.match(constraint, /简体中文/);
  assert.match(constraint, /主体定义.*镜头分镜.*风格约束/);
  assert.match(constraint, /不得输出.*\[References\].*\[Instruction\]/);
  assert.equal(getVideoPromptOutputConstraint("seedance-1-0"), "");
});

test("loads canonical storyboard text by track id without client media ids", async () => {
  const rows = [
    {
      id: 1,
      projectId: 7,
      trackId: 11,
      index: 1,
      videoDesc: "陈总把解除劳动合同通知书推向许薇。",
      prompt: null,
      track: null,
      duration: "10",
      shouldGenerateImage: 0,
    },
    {
      id: 2,
      projectId: 7,
      trackId: 11,
      index: 2,
      videoDesc: "许薇抬眼看向陈总。",
      prompt: null,
      track: null,
      duration: "5",
      shouldGenerateImage: 1,
    },
    {
      id: 3,
      projectId: 7,
      trackId: 12,
      index: 1,
      videoDesc: "其他轨道内容",
      prompt: null,
      track: null,
      duration: "8",
      shouldGenerateImage: 0,
    },
  ];
  let filters: Record<string, number> = {};
  const query = {
    where(value: Record<string, number>) {
      filters = value;
      return this;
    },
    orderBy() {
      return this;
    },
    async select(...columns: string[]) {
      return rows
        .filter((row) => row.trackId === filters.trackId && row.projectId === filters.projectId)
        .sort((a, b) => a.index - b.index || a.id - b.id)
        .map((row) => Object.fromEntries(columns.map((column) => [column, row[column as keyof typeof row]])));
    },
  };
  const db = ((table: string) => {
    assert.equal(table, "o_storyboard");
    return query;
  }) as unknown as Knex;

  const result = await getTrackStoryboards(db, 11, 7);

  assert.deepEqual(result, [
    {
      videoDesc: "陈总把解除劳动合同通知书推向许薇。",
      prompt: null,
      track: null,
      duration: "10",
      shouldGenerateImage: 0,
    },
    {
      videoDesc: "许薇抬眼看向陈总。",
      prompt: null,
      track: null,
      duration: "5",
      shouldGenerateImage: 1,
    },
  ]);
});
