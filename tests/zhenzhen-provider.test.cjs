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
  let uploadCount = 0;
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
        if (url.endsWith("/files")) {
          uploadCount += 1;
          return { data: { url: `https://cdn.mock/reference-${uploadCount}` } };
        }
        if (url.includes("/v2/videos/generations")) return { data: { task_id: "grok-v3-task-1" } };
        if (url.includes("/seedance/")) return { data: { id: "seedance-task-1" } };
        return { data: { id: "video-task-1" } };
      },
      get: async (url, options) => {
        httpCalls.push({ method: "GET", url, options });
        if (url.includes("/v2/videos/generations")) {
          pollCount += 1;
          return {
            data:
              pollCount === 1
                ? { status: "IN_PROGRESS" }
                : { status: "SUCCESS", data: { output: "https://mock.example/grok-v3.mp4" } },
          };
        }
        if (url.includes("/seedance/")) {
          pollCount += 1;
          return {
            data:
              pollCount === 1
                ? { status: "running" }
                : {
                    status: "succeeded",
                    content: [{ type: "video_url", video_url: { url: "https://mock.example/seedance.mp4" } }],
                  },
          };
        }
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
  const claude = exports.vendor.models.find((item) => item.modelName === "claude-opus-4-6");
  assert.ok(claude, "Claude Opus 4.6 should be configured");
  assert.equal(claude.think, true);
  assert.deepEqual(exports.textRequest(claude, false), { modelName: "claude-opus-4-6" });
  assert.deepEqual(exports.textRequest(claude, true), { modelName: "claude-opus-4-6-thinking" });
  const sonnet = exports.vendor.models.find((item) => item.modelName === "claude-sonnet-4-6");
  assert.ok(sonnet, "Claude Sonnet 4.6 should be configured");
  assert.equal(sonnet.think, true);
  assert.deepEqual(exports.textRequest(sonnet, false), { modelName: "claude-sonnet-4-6" });
  assert.deepEqual(exports.textRequest(sonnet, true), { modelName: "claude-sonnet-4-6-thinking" });
  assert.equal(calls.length, 5);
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

test("creates and polls a Grok Video 3 multi-image task", async () => {
  const { exports, httpCalls, urlConversions } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-video-3");

  assert.ok(model, "Grok Video 3 should be configured");
  assert.equal(JSON.stringify(model.mode), JSON.stringify(["text", "singleImage", ["imageReference:7"]]));
  assert.equal(
    JSON.stringify(model.durationResolutionMap),
    JSON.stringify([{ duration: [6, 10], resolution: ["720p", "1080p"] }]),
  );

  const video = await exports.videoRequest(
    {
      duration: 10,
      resolution: "1080p",
      aspectRatio: "9:16",
      prompt: "@img1 和 @img2 一起走进镜头",
      referenceList: [
        { type: "image", sourceType: "base64", base64: "data:image/png;base64,aW1hZ2Ux" },
        { type: "image", sourceType: "base64", base64: "data:image/jpeg;base64,aW1hZ2Uy" },
      ],
      mode: ["imageReference:7"],
    },
    model,
  );

  assert.equal(video, "data:video/mp4;base64,dmlkZW8=");
  assert.deepEqual(urlConversions, ["https://mock.example/grok-v3.mp4"]);
  const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/v2/videos/generations"));
  assert.equal(submit.url, "https://ai.t8star.org/v2/videos/generations");
  assert.equal(submit.options.headers.Authorization, "Bearer test-key");
  assert.deepEqual(JSON.parse(JSON.stringify(submit.body)), {
    model: "grok-video-3",
    prompt: "@img1 和 @img2 一起走进镜头",
    ratio: "9:16",
    resolution: "1080P",
    duration: 10,
    images: ["data:image/png;base64,aW1hZ2Ux", "data:image/jpeg;base64,aW1hZ2Uy"],
  });

  const polls = httpCalls.filter((call) => call.method === "GET");
  assert.equal(polls.length, 2);
  assert.equal(polls[0].url, "https://ai.t8star.org/v2/videos/generations/grok-v3-task-1");
});

test("creates a text-only Grok Video 3 task without images", async () => {
  const { exports, httpCalls } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "grok-video-3");

  await exports.videoRequest(
    {
      duration: 6,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "一只猫在夕阳下冲浪",
      referenceList: [],
      mode: "text",
    },
    model,
  );

  const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/v2/videos/generations"));
  assert.equal(Object.hasOwn(submit.body, "images"), false);
  assert.equal(submit.body.prompt, "一只猫在夕阳下冲浪");
});

test("uploads references and polls a Seedance 2.0 multimodal task", async () => {
  const { exports, httpCalls, urlConversions } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "sdols-2.0");

  assert.ok(model, "Seedance 2.0 model should be configured");
  assert.equal(model.audio, "optional");
  assert.equal(
    JSON.stringify(model.mode),
    JSON.stringify(["text", "singleImage", "startEndRequired", ["imageReference:9", "videoReference:3", "audioReference:3"]]),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(model.durationResolutionMap[0].resolution)), ["480p", "720p", "1080p"]);

  const video = await exports.videoRequest(
    {
      duration: 11,
      resolution: "720p",
      aspectRatio: "16:9",
      prompt: "参考图片1的人物、视频1的运镜和音频1的节奏",
      referenceList: [
        { type: "image", sourceType: "base64", base64: "data:image/png;base64,aW1hZ2U=" },
        { type: "video", sourceType: "base64", base64: "data:video/mp4;base64,dmlkZW8=" },
        { type: "audio", sourceType: "base64", base64: "data:audio/mpeg;base64,YXVkaW8=" },
      ],
      audio: true,
      mode: ["imageReference:9", "videoReference:3", "audioReference:3"],
    },
    model,
  );

  assert.equal(video, "data:video/mp4;base64,dmlkZW8=");
  assert.deepEqual(urlConversions, ["https://mock.example/seedance.mp4"]);

  const uploads = httpCalls.filter((call) => call.method === "POST" && call.url.endsWith("/files"));
  assert.equal(uploads.length, 3);
  assert.equal(uploads[0].options.headers.Authorization, "Bearer test-key");
  assert.equal(uploads[0].body.entries[0].options.filename, "toonflow-seedance-reference-1.png");
  assert.equal(uploads[1].body.entries[0].options.filename, "toonflow-seedance-reference-2.mp4");
  assert.equal(uploads[2].body.entries[0].options.filename, "toonflow-seedance-reference-3.mp3");

  const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/contents/generations/tasks"));
  assert.equal(submit.url, "https://ai.t8star.org/seedance/v3/contents/generations/tasks");
  assert.equal(submit.options.headers.Authorization, "Bearer test-key");
  assert.equal(submit.body.model, "sdols-2.0");
  assert.equal(submit.body.duration, 11);
  assert.equal(submit.body.ratio, "16:9");
  assert.equal(submit.body.resolution, "720p");
  assert.equal(submit.body.generate_audio, true);
  assert.deepEqual(JSON.parse(JSON.stringify(submit.body.content)), [
    { type: "text", text: "参考图片1的人物、视频1的运镜和音频1的节奏" },
    { type: "image_url", image_url: { url: "https://cdn.mock/reference-1" }, role: "reference_image" },
    { type: "video_url", video_url: { url: "https://cdn.mock/reference-2" }, role: "reference_video" },
    { type: "audio_url", audio_url: { url: "https://cdn.mock/reference-3" }, role: "reference_audio" },
  ]);

  const polls = httpCalls.filter((call) => call.method === "GET");
  assert.equal(polls.length, 2);
  assert.equal(polls[0].url, "https://ai.t8star.org/seedance/v3/contents/generations/tasks/seedance-task-1");
});

test("uploads and sends a Seedance 2.0 first frame", async () => {
  const { exports, httpCalls } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "sdols-2.0");

  await exports.videoRequest(
    {
      duration: 5,
      resolution: "720p",
      aspectRatio: "9:16",
      prompt: "从首帧画面开始，人物缓慢转身",
      referenceList: [{ type: "image", sourceType: "base64", base64: "data:image/jpeg;base64,aW1hZ2U=" }],
      audio: false,
      mode: "singleImage",
    },
    model,
  );

  const upload = httpCalls.find((call) => call.method === "POST" && call.url.endsWith("/files"));
  assert.equal(upload.body.entries[0].options.filename, "toonflow-seedance-reference-1.jpg");
  const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/contents/generations/tasks"));
  assert.deepEqual(JSON.parse(JSON.stringify(submit.body.content)), [
    { type: "text", text: "从首帧画面开始，人物缓慢转身" },
    { type: "image_url", image_url: { url: "https://cdn.mock/reference-1" }, role: "first_frame" },
  ]);
  assert.equal(submit.body.generate_audio, false);
});

test("uploads and sends Seedance 2.0 first and last frames", async () => {
  const { exports, httpCalls } = loadVendor();
  exports.vendor.inputValues.apiKey = "test-key";
  const model = exports.vendor.models.find((item) => item.modelName === "sdols-2.0");

  await exports.videoRequest(
    {
      duration: 6,
      resolution: "1080p",
      aspectRatio: "16:9",
      prompt: "从首帧平滑过渡到尾帧",
      referenceList: [
        { type: "image", sourceType: "base64", base64: "data:image/png;base64,ZnJvbQ==" },
        { type: "image", sourceType: "base64", base64: "data:image/jpeg;base64,dG8=" },
      ],
      audio: true,
      mode: "startEndRequired",
    },
    model,
  );

  const uploads = httpCalls.filter((call) => call.method === "POST" && call.url.endsWith("/files"));
  assert.equal(uploads.length, 2);
  const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/contents/generations/tasks"));
  assert.deepEqual(JSON.parse(JSON.stringify(submit.body.content)), [
    { type: "text", text: "从首帧平滑过渡到尾帧" },
    { type: "image_url", image_url: { url: "https://cdn.mock/reference-1" }, role: "first_frame" },
    { type: "image_url", image_url: { url: "https://cdn.mock/reference-2" }, role: "last_frame" },
  ]);
  assert.equal(submit.body.resolution, "1080p");
});

test("routes Seedance 2.0 Fast and Mini through the multimodal task endpoint", async () => {
  const variants = [
    { modelName: "sdols-2.0-fast", resolutions: ["480p", "720p"] },
    { modelName: "doubao-seedance-2.0-mini", resolutions: ["480p", "720p"] },
  ];

  for (const variant of variants) {
    const { exports, httpCalls } = loadVendor();
    exports.vendor.inputValues.apiKey = "test-key";
    const model = exports.vendor.models.find((item) => item.modelName === variant.modelName);
    assert.ok(model, `${variant.modelName} should be configured`);
    assert.equal(
      JSON.stringify(model.mode),
      JSON.stringify(["text", "singleImage", "startEndRequired", ["imageReference:9", "videoReference:3", "audioReference:3"]]),
    );
    assert.deepEqual(JSON.parse(JSON.stringify(model.durationResolutionMap[0].resolution)), variant.resolutions);

    await exports.videoRequest(
      {
        duration: 4,
        resolution: "480p",
        aspectRatio: "16:9",
        prompt: "一只小猫在草地上奔跑",
        referenceList: [],
        audio: true,
        mode: "text",
      },
      model,
    );

    const submit = httpCalls.find((call) => call.method === "POST" && call.url.includes("/contents/generations/tasks"));
    assert.equal(submit.body.model, variant.modelName);
  }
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
