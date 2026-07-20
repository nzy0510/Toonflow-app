const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { transform } = require("sucrase");

function loadVendor() {
  const source = fs.readFileSync("data/vendor/klingaiGlobal.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const calls = [];
  const context = {
    exports: {},
    module: { exports: {} },
    axios: {
      post: async (url, body) => {
        calls.push({ method: "POST", url, body });
        return { data: { code: 0, data: { task_id: "task-1" } } };
      },
      get: async () => ({
        data: {
          code: 0,
          data: [{ status: "succeeded", outputs: [{ url: "https://mock.example/video.mp4" }] }],
        },
      }),
    },
    logger: () => {},
    pollTask: async (check) => check(),
    urlToBase64: async (url) => url,
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  context.exports.vendor.inputValues = {
    apiKey: "test-key",
    baseUrl: "https://mock.example",
  };
  return { vendor: context.exports, calls };
}

test("sends aspect ratio for Kling Omni reference generation without a first frame", async () => {
  const { vendor, calls } = loadVendor();
  const model = vendor.vendor.models.find((item) => item.modelName === "kling-3.0-omni");

  const url = await vendor.videoRequest(
    {
      duration: 7,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "test",
      referenceList: [
        { type: "image", sourceType: "base64", base64: "image-data" },
        { type: "video", sourceType: "base64", base64: "video-data" },
      ],
      mode: [["imageReference:7", "videoReference:1"]],
    },
    model,
  );

  assert.equal(url, "https://mock.example/video.mp4");
  const submit = calls.find((call) => call.method === "POST");
  assert.ok(submit, "generation request should be submitted");
  assert.equal(submit.body.settings.aspect_ratio, "16:9");
  assert.equal(submit.body.contents.some((item) => item.type === "first_frame"), false);
});

test("sends aspect ratio for Kling text-to-video generation", async () => {
  const { vendor, calls } = loadVendor();
  const model = vendor.vendor.models.find((item) => item.modelName === "kling-3.0");

  await vendor.videoRequest(
    {
      duration: 5,
      resolution: "1080p",
      aspectRatio: "9:16",
      prompt: "test",
      referenceList: [],
      mode: ["text"],
    },
    model,
  );

  const submit = calls.find((call) => call.method === "POST");
  assert.equal(submit.body.settings.aspect_ratio, "9:16");
});

test("keeps the first frame as the aspect-ratio source in Kling Omni image mode", async () => {
  const { vendor, calls } = loadVendor();
  const model = vendor.vendor.models.find((item) => item.modelName === "kling-3.0-omni");

  await vendor.videoRequest(
    {
      duration: 5,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "test",
      referenceList: [{ type: "image", sourceType: "base64", base64: "image-data" }],
      mode: ["singleImage"],
    },
    model,
  );

  const submit = calls.find((call) => call.method === "POST");
  assert.equal(submit.body.contents.some((item) => item.type === "first_frame"), true);
  assert.equal(submit.body.settings.aspect_ratio, undefined);
});
