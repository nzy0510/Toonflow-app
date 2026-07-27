/**
 * Toonflow AI供应商模板 - AiToEarn
 * @version 1.4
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

type ReferenceType = "imageReference" | "videoReference" | "audioReference";
type VideoMode = "text" | "singleImage" | `${ReferenceType}:${number}`[];

interface VideoModel {
  name: string;
  modelName: string;
  type: "video";
  mode: VideoMode[];
  audio: false;
  durationResolutionMap: { duration: number[]; resolution: string[] }[];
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
  referenceList?: { type: "image"; base64: string }[];
}

interface VideoConfig {
  duration: number;
  resolution: string;
  aspectRatio: "16:9" | "9:16";
  prompt: string;
  referenceList?: { type: "image" | "video" | "audio"; sourceType: "base64"; base64: string }[];
  mode: VideoMode[];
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
  models: (ImageModel | VideoModel)[];
}

interface PollResult {
  completed: boolean;
  data?: string;
  error?: string;
}

declare const pollTask: (fn: () => Promise<PollResult>, interval?: number, timeout?: number) => Promise<PollResult>;
declare const axios: any;
declare const decodeBase64: (value: string) => any;

declare const exports: {
  vendor: VendorConfig;
  textRequest: (model: TextModel, think: boolean, thinkLevel: 0 | 1 | 2 | 3) => never;
  imageRequest: (config: ImageConfig, model: ImageModel) => Promise<string>;
  videoRequest: (config: VideoConfig, model: VideoModel) => Promise<string>;
  ttsRequest: (config: unknown, model: TTSModel) => never;
  checkForUpdates: () => Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }>;
  updateVendor: () => Promise<string>;
};

const vendor: VendorConfig = {
  id: "aitoearn",
  version: "1.4",
  author: "Toonflow",
  name: "AiToEarn",
  description: "AiToEarn 图片与视频模型接入，支持 GPT Image 2 文生图及 Seedance 文本、单图和多模态参考视频生成。",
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
      mode: ["text", "singleImage", "multiReference"],
    },
    {
      name: "Seedance 2 Beta 1080p",
      modelName: "seedance-2-beta-1080p",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["1080p"] }],
    },
    {
      name: "Seedance 2 Fast Beta",
      modelName: "seedance-2-fast-beta",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p"] }],
    },
    {
      name: "Seedance 2 Beta",
      modelName: "seedance-2-beta",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["720p"] }],
    },
    {
      name: "豆包 Seedance 2.0",
      modelName: "doubao-seedance-2-0-260128",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["720p", "1080p", "4k"] }],
    },
    {
      name: "豆包 Seedance 2.0 Fast",
      modelName: "doubao-seedance-2-0-fast-260128",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p"] }],
    },
    {
      name: "豆包 Seedance 2.0 Mini",
      modelName: "doubao-seedance-2-0-mini-260615",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: false,
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["720p"] }],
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

function getAssetsBaseUrl(): string {
  const baseUrl = getBaseUrl();
  return baseUrl.endsWith("/ai") ? baseUrl.slice(0, -3) : baseUrl;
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

async function requestJson(url: string, options: RequestInit): Promise<any> {
  const response = await fetch(url, options);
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
  return payload;
}

function assertVideoConfig(config: VideoConfig, model: VideoModel, capabilities: any[]): void {
  const capability = capabilities.find((item: any) => item?.name === model.modelName);
  if (!capability) throw new Error(`当前 API Key 不可使用视频模型 ${model.modelName}`);

  const validate = (values: unknown, value: unknown, label: string) => {
    if (!Array.isArray(values) || values.length === 0 || values.includes(value)) return;
    throw new Error(`AiToEarn 模型 ${model.modelName} 不支持${label} ${value}`);
  };

  validate(capability.resolutions, config.resolution, "分辨率");
  validate(capability.aspectRatios, config.aspectRatio, "画面比例");
  validate(capability.durations, config.duration, "时长");
  const references = config.referenceList || [];
  const imageCount = references.filter((item) => item.type === "image" && item.base64).length;
  const videoCount = references.filter((item) => item.type === "video" && item.base64).length;
  const audioCount = references.filter((item) => item.type === "audio" && item.base64).length;
  const validateInputCount = (type: "images" | "videos" | "audios", count: number, label: string) => {
    const maxCount = capability.inputConstraints?.[type]?.maxCount;
    if (typeof maxCount === "number" && maxCount >= 0 && count > maxCount) {
      throw new Error(`AiToEarn 模型 ${model.modelName} 最多支持 ${maxCount} 个${label}参考`);
    }
  };
  validateInputCount("images", imageCount, "图片");
  validateInputCount("videos", videoCount, "视频");
  validateInputCount("audios", audioCount, "音频");
  if (Array.isArray(capability.pricing) && capability.pricing.length > 0) {
    const supported = capability.pricing.some(
      (item: any) =>
        (item?.resolution == null || item.resolution === config.resolution) &&
        (item?.aspectRatio == null || item.aspectRatio === config.aspectRatio) &&
        (item?.duration == null || item.duration === config.duration),
    );
    if (!supported) throw new Error(`AiToEarn 模型 ${model.modelName} 不支持该分辨率、比例和时长组合`);
  }
}

function getReferenceFileExtension(mimeType: string, type: "image" | "video" | "audio"): string {
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/webm": "webm",
    "video/quicktime": "mov",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/ogg": "ogg",
    "audio/aac": "aac",
    "audio/flac": "flac",
    "audio/mp4": "m4a",
  };
  return extensions[mimeType] || (type === "video" ? "mp4" : type === "audio" ? "mp3" : "png");
}

async function uploadReferenceAsset(base64: string, type: "image" | "video" | "audio"): Promise<string> {
  const defaultMimeType = type === "video" ? "video/mp4" : type === "audio" ? "audio/mpeg" : "image/png";
  const mimeType = base64.match(/^data:([^;]+);base64,/)?.[1] || defaultMimeType;
  const file = decodeBase64(base64);
  const filename = `toonflow-${type}-reference-${Date.now()}.${getReferenceFileExtension(mimeType, type)}`;
  const signPayload = await requestJson(`${getAssetsBaseUrl()}/assets/uploadSign`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ filename, type: "temp", size: file.length }),
  });
  const sign = signPayload?.data;
  if (!sign?.id || !sign?.uploadUrl) throw new Error("AiToEarn未返回参考图上传地址");

  if (sign.uploadFields && Object.keys(sign.uploadFields).length > 0) {
    const formData: any = new FormData();
    for (const [key, value] of Object.entries(sign.uploadFields)) formData.append(key, String(value));
    formData.append("file", file, { filename, contentType: mimeType });
    await axios.post(sign.uploadUrl, formData, { headers: formData.getHeaders() });
  } else {
    await axios.put(sign.uploadUrl, file, { headers: { "Content-Type": mimeType } });
  }

  const confirmed = await requestJson(`${getAssetsBaseUrl()}/assets/${sign.id}/confirm`, {
    method: "POST",
    headers: getHeaders(),
    body: "{}",
  });
  const url = confirmed?.data?.url || sign.url;
  if (!url) throw new Error("AiToEarn未返回已上传参考图地址");
  return url;
}

function getImageSize(size: ImageConfig["size"], aspectRatio: ImageConfig["aspectRatio"]): string {
  const imageSize = IMAGE_SIZE_MAP[size]?.[aspectRatio];
  if (!imageSize) throw new Error(`AiToEarn不支持图片尺寸 ${size} / ${aspectRatio}`);
  return imageSize;
}

const textRequest = (): never => {
  throw new Error("AiToEarn供应商当前未配置文本模型");
};

const imageRequest = async (config: ImageConfig, model: ImageModel): Promise<string> => {
  const imageReferences = (config.referenceList || []).filter((item) => item.type === "image" && item.base64);
  if (imageReferences.length) {
    const images = await Promise.all(imageReferences.map((item) => uploadReferenceAsset(item.base64, "image")));
    const normalizedPrompt = (config.prompt || "").replace(/@(?:图片|图)(\d+)/g, "第$1张参考图");
    const prompt = [
      "参考图按传入顺序编号，提示词中的“第N张参考图”与图片数组第N项一一对应。严格保留角色参考图的人脸身份、五官、发型与服装，不得重新设计或替换人物。",
      normalizedPrompt,
    ].join("\n");
    return requestImage("/image/edit", {
      model: model.modelName,
      image: images.length === 1 ? images[0] : images,
      prompt,
      n: 1,
      response_format: "url",
      size: getImageSize(config.size, config.aspectRatio),
      source: "plugin",
    });
  }

  return requestImage("/image/generate", {
    model: model.modelName,
    prompt: config.prompt || "",
    n: 1,
    response_format: "url",
    size: getImageSize(config.size, config.aspectRatio),
    source: "plugin",
  });
};

const videoRequest = async (config: VideoConfig, model: VideoModel): Promise<string> => {
  const modelPayload = await requestJson(`${getBaseUrl()}/models/video/generation`, {
    method: "GET",
    headers: getHeaders(),
  });
  const capabilities = Array.isArray(modelPayload?.data) ? modelPayload.data : [];
  assertVideoConfig(config, model, capabilities);

  const imageReferences = (config.referenceList || []).filter((item) => item.type === "image" && item.base64);
  const videoReferences = (config.referenceList || []).filter((item) => item.type === "video" && item.base64);
  const audioReferences = (config.referenceList || []).filter((item) => item.type === "audio" && item.base64);
  const body: Record<string, unknown> = {
    model: model.modelName,
    prompt: config.prompt || "",
    resolution: config.resolution,
    ratio: config.aspectRatio,
    duration: config.duration,
  };
  if (imageReferences.length) body.images = await Promise.all(imageReferences.map((item) => uploadReferenceAsset(item.base64, "image")));
  if (videoReferences.length) body.videos = await Promise.all(videoReferences.map((item) => uploadReferenceAsset(item.base64, "video")));
  if (audioReferences.length) body.audios = await Promise.all(audioReferences.map((item) => uploadReferenceAsset(item.base64, "audio")));

  const submitPayload = await requestJson(`${getBaseUrl()}/video/generations`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  const taskId = submitPayload?.data?.id;
  if (!taskId) throw new Error("AiToEarn未返回视频任务ID");

  const result = await pollTask(
    async () => {
      const taskPayload = await requestJson(`${getBaseUrl()}/video/generations/${taskId}`, {
        method: "GET",
        headers: getHeaders(),
      });
      const task = taskPayload?.data || {};
      const status = String(task.status || "").toLowerCase();
      if (["succeeded", "success", "completed", "done"].includes(status)) {
        return task.videoUrl ? { completed: true, data: task.videoUrl } : { completed: true, error: "AiToEarn视频任务完成但未返回地址" };
      }
      if (["failed", "error", "cancelled", "canceled"].includes(status)) {
        return { completed: true, error: getErrorMessage(task, "AiToEarn视频生成失败") };
      }
      return { completed: false };
    },
    3000,
    1200000,
  );
  if (result.error) throw new Error(result.error);
  if (!result.data) throw new Error("AiToEarn视频生成超时或未返回结果");
  return result.data;
};

const ttsRequest = (): never => {
  throw new Error("AiToEarn供应商当前未配置语音模型");
};

const checkForUpdates = async (): Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }> => {
  return { hasUpdate: false, latestVersion: "1.2", notice: "" };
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
