const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { transform } = require("sucrase");

function response(payload) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

test("groups Seedance references by media type so @图片N and @音频N use separate indices", async () => {
  const source = fs.readFileSync("data/vendor/volcengine.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const calls = [];
  const context = {
    exports: {},
    module: { exports: {} },
    logger: () => {},
    pollTask: async (check) => check(),
    fetch: async (url, options = {}) => {
      calls.push({ url, method: options.method || "GET", body: options.body });
      if (url.endsWith("/contents/generations/tasks") && options.method === "POST") return response({ id: "task-1" });
      if (url.endsWith("/contents/generations/tasks/task-1")) return response({ status: "succeeded", content: { video_url: "https://mock.example/video.mp4" } });
      throw new Error(`Unexpected request: ${url}`);
    },
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  context.exports.vendor.inputValues = { apiKey: "test-key", baseUrl: "https://mock.example" };
  const model = context.exports.vendor.models.find((item) => item.modelName === "doubao-seedance-2-0-fast-260128");

  await context.exports.videoRequest(
    {
      duration: 5,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "@图片2 是角色形象参考，@音频1 是角色的音色参考",
      referenceList: [
        { type: "image", sourceType: "base64", base64: "image-1" },
        { type: "audio", sourceType: "base64", base64: "audio-1" },
        { type: "image", sourceType: "base64", base64: "image-2" },
      ],
      mode: ["imageReference:9", "videoReference:3", "audioReference:3"],
    },
    model,
  );

  const submit = calls.find((call) => call.method === "POST");
  const content = JSON.parse(submit.body).content;
  assert.equal(content[0].text, "@图片2 是角色形象参考，@音频1 是角色的音色参考");
  assert.deepEqual(content.slice(1), [
    { type: "image_url", image_url: { url: "image-1" }, role: "reference_image" },
    { type: "image_url", image_url: { url: "image-2" }, role: "reference_image" },
    { type: "audio_url", audio_url: { url: "audio-1" }, role: "reference_audio" },
  ]);
});

test("exposes the full on-demand Seedance 2.0 duration and resolution range", () => {
  const source = fs.readFileSync("data/vendor/volcengine.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const context = { exports: {}, module: { exports: {} } };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);

  const model = context.exports.vendor.models.find((item) => item.modelName === "doubao-seedance-2-0-260128");
  assert.equal(context.exports.vendor.version, "3.1");
  assert.equal(model.name, "Seedance-2.0(按量·音画同生)");
  assert.deepEqual(JSON.parse(JSON.stringify(model.durationResolutionMap)), [
    { duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p", "1080p"] },
  ]);
});
