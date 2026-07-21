const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { transform } = require("sucrase");

function loadVendor(options = {}) {
  const source = fs.readFileSync("data/vendor/zhenzhen.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const calls = [];
  const httpCalls = [];
  const urlConversions = [];
  let pollCount = 0;
  const pollResponses = options.pollResponses || [
    { status: "in_progress" },
    { status: "completed", video_url: "https://mock.example/video.mp4" },
  ];
  class MockFormData {
    constructor() {
      this.entries = [];
    }

    append(name, value, options) {
      this.entries.push({ name, value, options });
    }

    getHeaders() {
      return { "content-type": "multipart/form-data; boundary=test" };
    }
  }
  const context = {
    exports: {},
    module: { exports: {} },
    axios: {
      post: async (url, body, requestOptions) => {
        httpCalls.push({ method: "POST", url, body, options: requestOptions });
        if (options.postError) throw options.postError;
        return { data: { id: "video-task-1" } };
      },
      get: async (url, options) => {
        httpCalls.push({ method: "GET", url, options });
        const response = pollResponses[Math.min(pollCount, pollResponses.length - 1)];
        pollCount += 1;
        return { data: response };
      },
    },
    createOpenAI: (options) => {
      calls.push(options);
      return {
        chat: (modelName) => ({ modelName }),
      };
    },
    decodeBase64: (value) => Buffer.from(value.split(",").pop(), "base64"),
    FormData: MockFormData,
    logger: () => {},
    pollTask: async (check) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const result = await check();
        if (result.completed || result.error) return result;
      }
      return { completed: false, error: "timeout" };
    },
    urlToBase64: async (url) => {
      urlConversions.push(url);
      return "data:video/mp4;base64,dmlkZW8=";
    },
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  return { exports: context.exports, calls, httpCalls, urlConversions };
}

test("configures Zhenzhen as an OpenAI-compatible text provider", () => {
  const { exports, calls } = loadVendor();

  assert.equal(exports.vendor.id, "zhenzhen");
  assert.equal(exports.vendor.inputValues.apiKey, "");
  assert.equal(exports.vendor.inputValues.baseUrl, "https://ai.t8star.org/v1");

  exports.vendor.inputValues.apiKey = "Bearer test-key";
  const model = exports.vendor.models[0];
  assert.deepEqual(exports.textRequest(model), { modelName: model.modelName });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].baseURL, "https://ai.t8star.org/v1");
  assert.equal(calls[0].apiKey, "test-key");
});

test("bundles Zhenzhen for automatic vendor provisioning", () => {
  const manifest = JSON.parse(fs.readFileSync("src/lib/vendor.json", "utf8"));

  assert.equal(typeof manifest["zhenzhen.ts"], "string");
  assert.match(manifest["zhenzhen.ts"], /id: "zhenzhen"/);
});

test("creates and polls a vertical Grok 1.5 15-second video", async () => {
  const { exports, httpCalls, urlConversions } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-1.5-video-15s");

  assert.ok(model, "Grok 1.5 video model should be configured");
  assert.equal(JSON.stringify(model.mode), JSON.stringify(["singleImage"]));
  assert.equal(JSON.stringify(model.durationResolutionMap), JSON.stringify([{ duration: [15], resolution: ["720p"] }]));

  const url = await exports.videoRequest(
    {
      duration: 15,
      resolution: "720p",
      aspectRatio: "9:16",
      prompt: "camera slowly pushes toward the subject",
      referenceList: [{ type: "image", sourceType: "base64", base64: "data:image/png;base64,aW1hZ2U=" }],
      mode: ["singleImage"],
    },
    model,
  );

  assert.equal(url, "data:video/mp4;base64,dmlkZW8=");
  assert.deepEqual(urlConversions, ["https://mock.example/video.mp4"]);
  const submit = httpCalls.find((call) => call.method === "POST");
  assert.equal(submit.url, "https://ai.t8star.org/v1/videos");
  assert.equal(submit.options.headers.Authorization, "Bearer test-key");
  assert.equal(submit.body.entries.find((entry) => entry.name === "model").value, "grok-1.5-video-15s");
  assert.equal(submit.body.entries.find((entry) => entry.name === "prompt").value, "camera slowly pushes toward the subject");
  assert.equal(submit.body.entries.find((entry) => entry.name === "size").value, "720x1280");
  const reference = submit.body.entries.find((entry) => entry.name === "input_reference");
  assert.equal(reference.options.contentType, "image/png");
  assert.equal(reference.options.filename, "toonflow-grok-reference.png");

  const polls = httpCalls.filter((call) => call.method === "GET");
  assert.equal(polls.length, 2);
  assert.equal(polls[0].url, "https://ai.t8star.org/v1/videos/video-task-1");
  assert.equal(polls[0].options.headers.Authorization, "Bearer test-key");
});

test("requires a first-frame image for Grok 1.5 video", async () => {
  const { exports, httpCalls } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-1.5-video-15s");

  await assert.rejects(
    exports.videoRequest(
      {
        duration: 15,
        resolution: "720p",
        aspectRatio: "16:9",
        prompt: "test",
        referenceList: [],
        mode: ["singleImage"],
      },
      model,
    ),
    /需要一张首帧参考图/,
  );
  assert.equal(httpCalls.length, 0);
});

test("surfaces the provider error when Grok video creation fails", async () => {
  const postError = { response: { data: { error: { message: "insufficient balance" } } } };
  const { exports } = loadVendor({ postError });
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-1.5-video-15s");

  await assert.rejects(
    exports.videoRequest(
      {
        duration: 15,
        resolution: "720p",
        aspectRatio: "16:9",
        prompt: "test",
        referenceList: [{ type: "image", sourceType: "base64", base64: "data:image/png;base64,aW1hZ2U=" }],
        mode: ["singleImage"],
      },
      model,
    ),
    /Grok视频任务创建失败：insufficient balance/,
  );
});

test("surfaces a failed Grok video task", async () => {
  const { exports } = loadVendor({ pollResponses: [{ status: "failed", error: { message: "generation rejected" } }] });
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-1.5-video-15s");

  await assert.rejects(
    exports.videoRequest(
      {
        duration: 15,
        resolution: "720p",
        aspectRatio: "16:9",
        prompt: "test",
        referenceList: [{ type: "image", sourceType: "base64", base64: "data:image/png;base64,aW1hZ2U=" }],
        mode: ["singleImage"],
      },
      model,
    ),
    /generation rejected/,
  );
});
