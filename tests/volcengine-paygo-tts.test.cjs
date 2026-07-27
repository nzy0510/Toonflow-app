const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { transform } = require("sucrase");

test("exposes the generic Ark provider without a voice-design credential", async () => {
  const source = fs.readFileSync("data/vendor/volcengine.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const context = {
    exports: {},
    module: { exports: {} },
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  assert.equal(context.exports.vendor.version, "3.1");
  assert.equal(context.exports.vendor.inputs.some((input) => input.key === "speechApiKey"), false);
  assert.equal(context.exports.vendor.models.some((item) => item.type === "tts"), false);
});

test("uses a dedicated provider template for Doubao voice design credentials", () => {
  const source = fs.readFileSync("data/vendor/volcengineVoiceDesign.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const context = { exports: {}, module: { exports: {} } };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);

  assert.equal(context.exports.vendor.id, "volcengineVoiceDesign");
  assert.equal(context.exports.vendor.name, "豆包语音·音色设计");
  assert.deepEqual(JSON.parse(JSON.stringify(context.exports.vendor.inputs)), [
    {
      key: "apiKey",
      label: "豆包语音 API Key",
      type: "password",
      required: true,
      placeholder: "在豆包语音新版控制台的 API Key 管理中创建",
    },
    {
      key: "accessKeyId",
      label: "火山引擎 Access Key",
      type: "password",
      required: true,
      placeholder: "用于音色槽位管理 API",
    },
    {
      key: "secretAccessKey",
      label: "火山引擎 Secret Key",
      type: "password",
      required: true,
      placeholder: "用于音色槽位管理 API",
    },
    {
      key: "appId",
      label: "豆包语音 AppID",
      type: "text",
      required: true,
      placeholder: "在豆包语音控制台的应用详情中查看",
    },
  ]);
});
