const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { transform } = require("sucrase");

function loadVendor() {
  const source = fs.readFileSync("data/vendor/zhenzhen.ts", "utf8");
  const js = transform(source, { transforms: ["typescript", "imports"] }).code;
  const calls = [];
  const context = {
    exports: {},
    module: { exports: {} },
    createOpenAI: (options) => {
      calls.push(options);
      return {
        chat: (modelName) => ({ modelName }),
      };
    },
  };
  context.module.exports = context.exports;
  vm.runInNewContext(js, context);
  return { exports: context.exports, calls };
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
