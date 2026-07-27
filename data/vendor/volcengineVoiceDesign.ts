/**
 * Toonflow AI供应商模板 - 豆包语音音色设计
 * @version 1.1
 */

interface VendorConfig {
  id: string;
  version: string;
  name: string;
  author: string;
  description?: string;
  icon?: string;
  inputs: { key: string; label: string; type: "text" | "password" | "url"; required: boolean; placeholder?: string }[];
  inputValues: Record<string, string>;
  models: [];
}

declare const exports: {
  vendor: VendorConfig;
  textRequest: () => never;
  imageRequest: () => Promise<string>;
  videoRequest: () => Promise<string>;
  ttsRequest: () => Promise<string>;
  checkForUpdates: () => Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }>;
  updateVendor: () => Promise<string>;
};

const vendor: VendorConfig = {
  id: "volcengineVoiceDesign",
  version: "1.0",
  author: "Toonflow",
  name: "豆包语音·音色设计",
  description: "用于角色的文生音色与图生音色。API Key 用于音色设计与合成；AK/SK 与 AppID 用于读取已购买的音色槽位并为候选分配独立 Speaker ID。",
  icon: "",
  inputs: [
    { key: "apiKey", label: "豆包语音 API Key", type: "password", required: true, placeholder: "在豆包语音新版控制台的 API Key 管理中创建" },
    { key: "accessKeyId", label: "火山引擎 Access Key", type: "password", required: true, placeholder: "用于音色槽位管理 API" },
    { key: "secretAccessKey", label: "火山引擎 Secret Key", type: "password", required: true, placeholder: "用于音色槽位管理 API" },
    { key: "appId", label: "豆包语音 AppID", type: "text", required: true, placeholder: "在豆包语音控制台的应用详情中查看" },
  ],
  inputValues: { apiKey: "", accessKeyId: "", secretAccessKey: "", appId: "" },
  models: [],
};

const textRequest = (): never => {
  throw new Error("该供应商仅提供角色音色设计");
};

const imageRequest = async (): Promise<string> => {
  throw new Error("该供应商仅提供角色音色设计");
};

const videoRequest = async (): Promise<string> => {
  throw new Error("该供应商仅提供角色音色设计");
};

const ttsRequest = async (): Promise<string> => {
  throw new Error("请在角色中使用文生音色或图生音色");
};

const checkForUpdates = async (): Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }> => {
  return { hasUpdate: false, latestVersion: "1.1", notice: "" };
};

const updateVendor = async (): Promise<string> => "";

exports.vendor = vendor;
exports.textRequest = textRequest;
exports.imageRequest = imageRequest;
exports.videoRequest = videoRequest;
exports.ttsRequest = ttsRequest;
exports.checkForUpdates = checkForUpdates;
exports.updateVendor = updateVendor;

export {};
