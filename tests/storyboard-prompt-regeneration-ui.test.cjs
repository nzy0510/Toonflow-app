const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

test("image workflow panel exposes storyboard prompt regeneration", () => {
  const panel = fs.readFileSync("Toonflow-web-src/src/views/production/components/editImage/generatedNode.vue", "utf8");

  assert.match(panel, /\/production\/storyboard\/regeneratePrompt/);
  assert.match(panel, /重新生成提示词/);
});
