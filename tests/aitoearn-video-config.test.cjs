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
    text: async () => JSON.stringify(payload),
  };
}

test("accepts supported AiToEarn video options when pricing omits aspect ratio", async () => {
  const source = fs.readFileSync("data/vendor/aitoearn.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const calls = [];
  const context = {
    exports: {},
    module: { exports: {} },
    sleep: async () => {},
    pollTask: async (check) => check(),
    decodeBase64: () => Buffer.alloc(0),
    Buffer,
    Blob,
    FormData,
    fetch: async (url, options = {}) => {
      calls.push({ url, method: options.method || "GET", body: options.body });
      if (url.endsWith("/models/video/generation")) {
        return response({
          data: [
            {
              name: "seedance-2-fast-beta",
              resolutions: ["480p", "720p"],
              aspectRatios: ["16:9", "9:16"],
              durations: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
              inputConstraints: {
                images: { maxCount: 9 },
                videos: { maxCount: 3 },
                audios: { maxCount: 3 },
              },
              pricing: [{ resolution: "720p", duration: 10, price: 80 }],
            },
          ],
        });
      }
      if (url.endsWith("/video/generations") && options.method === "POST") {
        return response({ data: { id: "task-1" } });
      }
      if (url.endsWith("/video/generations/task-1")) {
        return response({
          data: {
            status: "succeeded",
            videoUrl: "https://mock.example/video.mp4",
          },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    },
    console,
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  context.exports.vendor.inputValues = {
    apiKey: "test-key",
    baseUrl: "https://mock.example/api/ai",
  };
  const model = context.exports.vendor.models.find(
    (item) => item.modelName === "seedance-2-fast-beta",
  );

  const url = await context.exports.videoRequest(
    {
      duration: 10,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "test",
      referenceList: [],
      mode: model.mode,
    },
    model,
  );

  assert.equal(url, "https://mock.example/video.mp4");
  const submit = calls.find(
    (call) =>
      call.url.endsWith("/video/generations") && call.method === "POST",
  );
  assert.ok(submit, "generation request should be submitted");
  assert.deepEqual(JSON.parse(submit.body), {
    model: "seedance-2-fast-beta",
    prompt: "test",
    resolution: "720p",
    ratio: "16:9",
    duration: 10,
  });
});
