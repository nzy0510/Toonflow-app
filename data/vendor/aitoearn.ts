/**
 * Toonflow AI供应商模板 - AiToEarn
 * @version 1.0
 */

type ImageReference = {
  type: "image";
  base64: string;
};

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
  referenceList?: ImageReference[];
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

declare const logger: (message: unknown) => void;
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
  description: "AiToEarn 图片模型接入，支持 GPT Image 2 文生图和单图编辑。",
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
      mode: ["text", "singleImage"],
    },
  ],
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
  const items = Array.isArray(payload?.data?.list)
    ? payload.data.list
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.list)
        ? payload.list
        : [];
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

const textRequest = (): never => {
  throw new Error("AiToEarn供应商当前仅配置了图片模型");
};

const imageRequest = async (config: ImageConfig, model: ImageModel): Promise<string> => {
  const references = (config.referenceList || []).filter((item) => item.type === "image" && item.base64);
  const commonBody = {
    model: model.modelName,
    prompt: config.prompt || "",
    n: 1,
    response_format: "url",
    size: config.size,
    aspectRatio: config.aspectRatio,
    source: "plugin",
  };

  if (references.length > 0) {
    if (references.length > 1) logger(`AiToEarn单图编辑仅使用第一张参考图，已忽略其余 ${references.length - 1} 张`);
    return requestImage("/image/edit", {
      ...commonBody,
      image: references[0].base64,
    });
  }

  return requestImage("/image/generate", commonBody);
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
