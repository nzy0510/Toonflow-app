const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

test("video workbench makes combined storyboard image and text references visible", () => {
  const imageSelect = fs.readFileSync(
    "Toonflow-web-src/src/views/production/components/workbench/generate/components/imageSelect.vue",
    "utf8",
  );
  const generatePanel = fs.readFileSync(
    "Toonflow-web-src/src/views/production/components/workbench/generate/index.vue",
    "utf8",
  );

  assert.match(imageSelect, /图\+文/);
  assert.match(imageSelect, /文字分镜：/);
  assert.match(generatePanel, /生成提示词时将同时纳入文字分镜/);
  assert.match(generatePanel, /文字分镜已纳入当前提示词/);
});
