/**
 * Toonflow AI供应商模板 - AiToEarn
 * @version 1.0
 */

interface TextModel {
  name: string;
  modelName: string;
  type: "text";
  think: boolean;
}

interface ImageModel {
  name: string;
  modelName: string;
  type: "image";
  mode: ("text" | "singleImage" | "multiReference")[];
}

interface VideoModel {
  name: string;
  modelName: string;
  type: "video";
}

interface TTSModel {
  name: string;
  modelName: string;
  type: "tts";
}

interface ImageConfig {
  prompt: string;
  size: "1K" | "2K" | "4K";
  aspectRatio: `${number}:${number}`;
}

interface VendorConfig {
  id: string;
  version: string;
  name: string;
  author: string;
  description?: string;
  icon?: string;
  inputs: {
    key: string;
    label: string;
    type: "text" | "password" | "url";
    required: boolean;
    placeholder?: string;
  }[];
  inputValues: Record<string, string>;
  models: ImageModel[];
}

declare const exports: {
  vendor: VendorConfig;
  textRequest: (model: TextModel, think: boolean, thinkLevel: 0 | 1 | 2 | 3) => never;
  imageRequest: (config: ImageConfig, model: ImageModel) => Promise<string>;
  videoRequest: (config: unknown, model: VideoModel) => never;
  ttsRequest: (config: unknown, model: TTSModel) => never;
  checkForUpdates: () => Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }>;
  updateVendor: () => Promise<string>;
};

const vendor: VendorConfig = {
  id: "aitoearn",
  version: "1.0",
  author: "Toonflow",
  name: "AiToEarn",
  description: "AiToEarn 图片模型接入，支持 GPT Image 2 文生图。",
  icon: "",
  inputs: [
    {
      key: "apiKey",
      label: "API密钥",
      type: "password",
      required: true,
      placeholder: "AiToEarn API Key",
    },
    {
      key: "baseUrl",
      label: "请求地址",
      type: "url",
      required: true,
      placeholder: "https://aitoearn.cn/api/ai",
    },
  ],
  inputValues: {
    apiKey: "",
    baseUrl: "https://aitoearn.cn/api/ai",
  },
  models: [
    {
      name: "GPT Image 2",
      modelName: "gpt-image-2",
      type: "image",
      mode: ["text"],
    },
  ],
};

const IMAGE_SIZE_MAP: Record<ImageConfig["size"], Record<string, string>> = {
  "1K": {
    "1:1": "1024x1024",
    "3:2": "1536x1024",
    "2:3": "1024x1536",
    "4:3": "1408x1056",
    "3:4": "1056x1408",
    "5:4": "1360x1088",
    "4:5": "1088x1360",
    "16:9": "1536x864",
    "9:16": "864x1536",
  },
  "2K": {
    "1:1": "1920x1920",
    "3:2": "2304x1536",
    "2:3": "1536x2304",
    "4:3": "2176x1632",
    "3:4": "1632x2176",
    "5:4": "2080x1664",
    "4:5": "1664x2080",
    "16:9": "2560x1440",
    "9:16": "1440x2560",
  },
  "4K": {
    "1:1": "2880x2880",
    "3:2": "3504x2336",
    "2:3": "2336x3504",
    "4:3": "3264x2448",
    "3:4": "2448x3264",
    "5:4": "3200x2560",
    "4:5": "2560x3200",
    "16:9": "3840x2160",
    "9:16": "2160x3840",
  },
};

function getBaseUrl(): string {
  const baseUrl = (vendor.inputValues.baseUrl || "").trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("缺少请求地址");
  return baseUrl;
}

function getHeaders(): Record<string, string> {
  const apiKey = (vendor.inputValues.apiKey || "").trim().replace(/^Bearer\s+/i, "");
  if (!apiKey) throw new Error("缺少API Key");
  return {
    "Content-Type": "application/json",
    "X-Api-Key": apiKey,
  };
}

function getErrorMessage(payload: any, fallback: string): string {
  return payload?.message || payload?.error?.message || payload?.error || fallback;
}

function getImageResult(payload: any): string {
  const items = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  const image = items.find((item: any) => item?.url || item?.b64_json);
  if (image?.url) return image.url;
  if (image?.b64_json) return image.b64_json;
  throw new Error(getErrorMessage(payload, "AiToEarn未返回图片数据"));
}

async function requestImage(path: string, body: Record<string, unknown>): Promise<string> {
  const response = await fetch(`${getBaseUrl()}${path}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  const responseText = await response.text();
  let payload: any;
  try {
    payload = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(`AiToEarn返回了无法解析的响应：${responseText || response.statusText}`);
  }
  if (!response.ok || (typeof payload?.code === "number" && payload.code !== 0)) {
    throw new Error(getErrorMessage(payload, `AiToEarn请求失败（HTTP ${response.status}）`));
  }
  return getImageResult(payload);
}

function getImageSize(size: ImageConfig["size"], aspectRatio: ImageConfig["aspectRatio"]): string {
  const imageSize = IMAGE_SIZE_MAP[size]?.[aspectRatio];
  if (!imageSize) throw new Error(`AiToEarn不支持图片尺寸 ${size} / ${aspectRatio}`);
  return imageSize;
}

const textRequest = (): never => {
  throw new Error("AiToEarn供应商当前仅配置了图片模型");
};

const imageRequest = async (config: ImageConfig, model: ImageModel): Promise<string> => {
  return requestImage("/image/generate", {
    model: model.modelName,
    prompt: config.prompt || "",
    n: 1,
    response_format: "url",
    size: getImageSize(config.size, config.aspectRatio),
    source: "plugin",
  });
};

const videoRequest = (): never => {
  throw new Error("AiToEarn供应商当前仅配置了图片模型");
};

const ttsRequest = (): never => {
  throw new Error("AiToEarn供应商当前仅配置了图片模型");
};

const checkForUpdates = async (): Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }> => {
  return { hasUpdate: false, latestVersion: "1.0", notice: "" };
};

const updateVendor = async (): Promise<string> => {
  return "";
};

exports.vendor = vendor;
exports.textRequest = textRequest;
exports.imageRequest = imageRequest;
exports.videoRequest = videoRequest;
exports.ttsRequest = ttsRequest;
exports.checkForUpdates = checkForUpdates;
exports.updateVendor = updateVendor;

export {};
