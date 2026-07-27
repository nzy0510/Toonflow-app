import assert from "node:assert/strict";
import test from "node:test";
import { regenerateStoryboardImagePrompt } from "../src/lib/storyboardPromptRegeneration";

test("regenerates a static first-frame prompt from storyboard text and ordered assets", async () => {
  let receivedSystem = "";
  let receivedUser = "";

  const prompt = await regenerateStoryboardImagePrompt(
    {
      videoDesc: "中景，许薇坐在会议桌左侧，抬眼看向右侧的陈总，随后开口说话。",
      artStylePrompt: "真人都市职场剧，写实电影质感。",
      assets: [
        { id: 11, type: "role", name: "许薇", describe: "黑色齐肩发，炭灰色西装", hasReferenceImage: true },
        { id: 12, type: "role", name: "陈总", describe: "短发，深色西装", hasReferenceImage: true },
        { id: 13, type: "scene", name: "会议室", describe: "现代长桌会议室", hasReferenceImage: false },
      ],
    },
    async ({ system, user }) => {
      receivedSystem = system;
      receivedUser = user;
      return "  @图1 位于画面左侧，@图2 位于画面右侧，中景静态首帧。  ";
    },
  );

  assert.equal(prompt, "@图1 位于画面左侧，@图2 位于画面右侧，中景静态首帧。");
  assert.match(receivedSystem, /单一静态首镜/);
  assert.match(receivedSystem, /不得包含.*运镜.*台词.*音效/);
  assert.match(receivedUser, /@图1.*许薇/);
  assert.match(receivedUser, /@图2.*陈总/);
  assert.doesNotMatch(receivedUser, /@图3/);
  assert.match(receivedUser, /随后开口说话/);
});
