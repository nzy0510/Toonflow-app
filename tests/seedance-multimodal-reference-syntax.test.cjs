const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

test("Seedance prompt template uses type-specific media references", () => {
  const template = fs.readFileSync("data/modelPrompt/video/seedance2Multi-parameterMode.md", "utf8");

  assert.match(template, /@图片N[\s\S]*@视频N[\s\S]*@音频N/);
  assert.doesNotMatch(template, /所有资产统一使用 `@图片N`/);
  assert.doesNotMatch(template, /音色：取自 @图片M/);
  assert.match(template, /identityAnchor[\s\S]*原样复用/);
  assert.match(template, /referenceLabel[\s\S]*必须原样使用/);
  assert.doesNotMatch(template, /从资产固定参考提取的 2-3 个稳定静态特征/);
});

test("Seedance prompt template combines optional storyboard images with authoritative storyboard text", () => {
  const template = fs.readFileSync("data/modelPrompt/video/seedance2Multi-parameterMode.md", "utf8");

  assert.match(template, /role=composition_and_start_state/);
  assert.match(template, /分镜图只负责.*构图.*起始状态/);
  assert.match(template, /videoDesc.*后续动作、运镜、台词与音效/);
  assert.match(template, /没有“分镜图参考”时按纯文本多参处理/);
  assert.doesNotMatch(template, /全部无分镜图/);
});

test("production agent recommends and waits before creating selective storyboard prompts", () => {
  const decision = fs.readFileSync("data/skills/production_agent_decision.md", "utf8");
  const panel = fs.readFileSync("data/skills/production_execution_storyboard_panel.md", "utf8");

  assert.match(decision, /run_sub_agent_storyboard_recommendation/);
  assert.match(decision, /等待用户确认/);
  assert.match(decision, /选择性分镜图多参模式/);
  assert.match(panel, /已选片段：[\s\S]*shouldGenerateImage="true"/);
  assert.match(panel, /未选片段：[\s\S]*shouldGenerateImage="false"/);
});
