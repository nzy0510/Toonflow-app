import assert from "node:assert/strict";
import test from "node:test";
import type { Knex } from "knex";
import {
  buildVideoPromptAssetContext,
  buildVideoPromptReferenceContext,
  getTrackStoryboards,
  getLinkedAudioAssetIds,
  getVideoPromptAssetConsistencyConstraint,
  getVideoPromptOutputConstraint,
  inferReferenceMediaType,
  isSeedance2Model,
} from "../src/lib/videoPromptContext";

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

test("includes stable asset descriptions and prompts in video prompt context", () => {
  const context = buildVideoPromptAssetContext([
    {
      id: 11,
      type: "role",
      name: "许薇",
      describe: "30岁左右，黑色齐肩发，狭长眼型，身形纤瘦",
      prompt: "black shoulder-length hair, narrow eyes, slim build, charcoal suit",
      filePath: "/7/role/xuwei.png",
      mediaType: "image",
    },
    {
      id: 12,
      type: "role",
      name: "陈总",
      describe: "",
      prompt: null,
      filePath: "/7/role/chen.png",
      mediaType: "image",
    },
    {
      id: 13,
      type: "scene",
      name: "会议室",
      describe: "冷色现代会议室",
      prompt: "modern conference room",
      filePath: null,
    },
  ]);

  assert.match(context, /\[11,role,许薇\]/);
  assert.match(context, /30岁左右，黑色齐肩发，狭长眼型，身形纤瘦/);
  assert.match(context, /"identityAnchor":"30岁左右，黑色齐肩发，狭长眼型，身形纤瘦"/);
  assert.match(context, /"referenceLabel":"@图片1"/);
  assert.match(context, /"referenceLabel":"@图片2"/);
  assert.match(context, /black shoulder-length hair, narrow eyes, slim build, charcoal suit/);
  assert.match(context, /\[12,role,陈总\]/);
  assert.doesNotMatch(context, /会议室/);
});

test("forbids inventing or changing character identity between segments", () => {
  const constraint = getVideoPromptAssetConsistencyConstraint();

  assert.match(constraint, /同一 assetId.*identityAnchor.*原样复用.*跨片段.*完全一致/);
  assert.match(constraint, /fixedDescription 优先.*assetPrompt 仅用于补充稳定外观/);
  assert.match(constraint, /年龄段.*脸型.*五官.*发型.*体型.*基础服装/);
  assert.match(constraint, /不得猜测或编造/);
  assert.match(constraint, /referenceLabel.*不得自行重新判断媒体类型或编号/);
});

test("precomputes independent reference labels for mixed media", () => {
  const context = buildVideoPromptAssetContext([
    { id: 1, type: "role", name: "角色A", filePath: "/a.png", mediaType: "image" },
    { id: 2, type: "clip", name: "视频A", filePath: "/a.mp4", mediaType: "video" },
    { id: 3, type: "audio", name: "音频A", filePath: "/a.wav", mediaType: "audio" },
    { id: 4, type: "scene", name: "场景A", filePath: "/b.png", mediaType: "image" },
  ]);

  assert.match(context, /"id":1[^}]*"referenceLabel":"@图片1"/);
  assert.match(context, /"id":2[^}]*"referenceLabel":"@视频1"/);
  assert.match(context, /"id":3[^}]*"referenceLabel":"@音频1"/);
  assert.match(context, /"id":4[^}]*"referenceLabel":"@图片2"/);
});

test("keeps storyboard text while labeling a generated storyboard image as composition context", () => {
  const context = buildVideoPromptReferenceContext(
    [
      { id: 11, type: "role", name: "许薇", filePath: "/role.png", mediaType: "image" },
      { id: 12, type: "scene", name: "会议室", filePath: "/room.png", mediaType: "image" },
      { id: 13, type: "audio", name: "许薇音色", filePath: "/voice.wav", mediaType: "audio" },
    ],
    [
      {
        id: 101,
        index: 1,
        videoDesc: "许薇坐在会议桌左侧，抬眼看向陈总，随后开口说话。",
        prompt: "中景，许薇位于画面左侧，陈总位于画面右侧。",
        filePath: "/storyboard/101.png",
      },
    ],
  );

  assert.match(context, /"referenceLabel":"@图片3"/);
  assert.match(context, /"role":"composition_and_start_state"/);
  assert.match(context, /许薇坐在会议桌左侧，抬眼看向陈总，随后开口说话。/);
  assert.match(context, /图像负责构图与起始状态，文字分镜负责后续动作、镜头、台词与音效/);
});

test("keeps the previous asset-only context when no storyboard image exists", () => {
  const assets = [{ id: 11, type: "role", name: "许薇", filePath: "/role.png", mediaType: "image" as const }];
  assert.equal(buildVideoPromptReferenceContext(assets, []), buildVideoPromptAssetContext(assets));
});

test("infers the real media type for storyboard-linked clips", () => {
  assert.equal(inferReferenceMediaType("/7/assets/reference.mp4", "clip"), "video");
  assert.equal(inferReferenceMediaType("/7/assets/voice.wav", "clip"), "audio");
  assert.equal(inferReferenceMediaType("/7/assets/portrait.png", "clip"), "image");
  assert.equal(inferReferenceMediaType("/7/role/generated", "role"), "image");
  assert.equal(inferReferenceMediaType(null, "audio"), "audio");
});

test("maps selected audio references to their bound characters", async () => {
  const rows = [
    { id: 201, assetsRoleId: 11 },
    { id: 202, assetsRoleId: 12 },
  ];
  const query = {
    whereIn(_column: string, ids: number[]) {
      assert.deepEqual(ids, [201, 202]);
      return this;
    },
    join() {
      return this;
    },
    async select() {
      return rows;
    },
  };
  const db = ((table: string) => {
    assert.equal(table, "o_assets");
    return query;
  }) as unknown as Knex;

  const result = await getLinkedAudioAssetIds(db, [
    { id: 11, type: "role", name: "许薇", filePath: "/role.png" },
    { id: 201, type: "audio", name: "许薇音色", filePath: "/voice-1.wav" },
    { id: 202, type: "audio", name: "陈总音色", filePath: "/voice-2.wav" },
  ]);

  assert.deepEqual(result, { 11: 201, 12: 202 });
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
      filePath: null,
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
      filePath: "/7/storyboard/2.png",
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
      id: 1,
      index: 1,
      videoDesc: "陈总把解除劳动合同通知书推向许薇。",
      prompt: null,
      filePath: null,
      track: null,
      duration: "10",
      shouldGenerateImage: 0,
    },
    {
      id: 2,
      index: 2,
      videoDesc: "许薇抬眼看向陈总。",
      prompt: null,
      filePath: "/7/storyboard/2.png",
      track: null,
      duration: "5",
      shouldGenerateImage: 1,
    },
  ]);
});
