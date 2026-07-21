/**
 * Toonflow AI供应商模板 - 贞贞的AI工坊
 * @version 2.9
 */

// ============================================================
// 类型定义
// ============================================================

type VideoMode =
  | "singleImage"
  | "startEndRequired"
  | "endFrameOptional"
  | "startFrameOptional"
  | "text"
  | (`videoReference:${number}` | `imageReference:${number}` | `audioReference:${number}`)[];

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
  associationSkills?: string;
}

interface VideoModel {
  name: string;
  modelName: string;
  type: "video";
  mode: VideoMode[];
  associationSkills?: string;
  audio: "optional" | false | true;
  durationResolutionMap: { duration: number[]; resolution: string[] }[];
}

interface TTSModel {
  name: string;
  modelName: string;
  type: "tts";
  voices: { title: string; voice: string }[];
}

interface VendorConfig {
  id: string;
  version: string;
  name: string;
  author: string;
  description?: string;
  icon?: string;
  inputs: { key: string; label: string; type: "text" | "password" | "url"; required: boolean; placeholder?: string }[];
  inputValues: Record<string, string>;
  models: (TextModel | ImageModel | VideoModel | TTSModel)[];
}

type ReferenceList =
  | { type: "image"; sourceType: "base64"; base64: string }
  | { type: "audio"; sourceType: "base64"; base64: string }
  | { type: "video"; sourceType: "base64"; base64: string };

interface ImageConfig {
  prompt: string;
  referenceList?: Extract<ReferenceList, { type: "image" }>[];
  size: "1K" | "2K" | "4K";
  aspectRatio: `${number}:${number}`;
}

interface VideoConfig {
  duration: number;
  resolution: string;
  aspectRatio: "16:9" | "9:16";
  prompt: string;
  referenceList?: ReferenceList[];
  audio?: boolean;
  mode: VideoMode[];
}

interface TTSConfig {
  text: string;
  voice: string;
  speechRate: number;
  pitchRate: number;
  volume: number;
  referenceList?: Extract<ReferenceList, { type: "audio" }>[];
}

interface PollResult {
  completed: boolean;
  data?: string;
  error?: string;
}

// ============================================================
// 全局声明
// ============================================================

declare const axios: any;
declare const createOpenAI: any;
declare const decodeBase64: (value: string) => any;
declare const FormData: any;
declare const logger: (message: string) => void;
declare const pollTask: (fn: () => Promise<PollResult>, interval?: number, timeout?: number) => Promise<PollResult>;
declare const urlToBase64: (url: string) => Promise<string>;
declare const exports: {
  vendor: VendorConfig;
  textRequest: (model: TextModel, think: boolean, thinkLevel: 0 | 1 | 2 | 3) => any;
  imageRequest: (config: ImageConfig, model: ImageModel) => Promise<string>;
  videoRequest: (config: VideoConfig, model: VideoModel) => Promise<string>;
  ttsRequest: (config: TTSConfig, model: TTSModel) => Promise<string>;
  checkForUpdates?: () => Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }>;
  updateVendor?: () => Promise<string>;
};

// ============================================================
// 供应商配置
// ============================================================

const vendor: VendorConfig = {
  id: "zhenzhen",
  version: "2.9",
  author: "Toonflow",
  name: "贞贞的AI工坊",
  description:
    "OpenAI 兼容接口，已适配 Claude Opus / Sonnet 4.6、Grok 1.5 Video 15s、Grok Video 3 与 Seedance 2.0 / Fast / Mini 多种生视频模式。模型权限取决于账号地区和令牌分组。",
  inputs: [
    { key: "apiKey", label: "API密钥", type: "password", required: true },
    {
      key: "baseUrl",
      label: "请求地址",
      type: "url",
      required: true,
      placeholder: "以v1结束，示例：https://ai.t8star.org/v1",
    },
  ],
  inputValues: {
    apiKey: "",
    baseUrl: "https://ai.t8star.org/v1",
  },
  models: [
    { name: "GPT-4o", modelName: "gpt-4o", type: "text", think: false },
    { name: "Claude Opus 4.6", modelName: "claude-opus-4-6", type: "text", think: true },
    { name: "Claude Sonnet 4.6", modelName: "claude-sonnet-4-6", type: "text", think: true },
    {
      name: "Grok 1.5 Video 15s",
      modelName: "grok-1.5-video-15s",
      type: "video",
      mode: ["singleImage"],
      audio: false,
      durationResolutionMap: [{ duration: [15], resolution: ["720p"] }],
    },
    {
      name: "Grok Video 3（需开通）",
      modelName: "grok-video-3",
      type: "video",
      mode: ["text", "singleImage", ["imageReference:7"]],
      audio: false,
      durationResolutionMap: [{ duration: [6, 10], resolution: ["720p", "1080p"] }],
    },
    {
      name: "Seedance 2.0",
      modelName: "sdols-2.0",
      type: "video",
      mode: ["text", "singleImage", "startEndRequired", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: "optional",
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p", "1080p"] }],
    },
    {
      name: "Seedance 2.0 Fast",
      modelName: "sdols-2.0-fast",
      type: "video",
      mode: ["text", "singleImage", "startEndRequired", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: "optional",
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p"] }],
    },
    {
      name: "Seedance 2.0 Mini",
      modelName: "doubao-seedance-2.0-mini",
      type: "video",
      mode: ["text", "singleImage", "startEndRequired", ["imageReference:9", "videoReference:3", "audioReference:3"]],
      audio: "optional",
      durationResolutionMap: [{ duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["480p", "720p"] }],
    },
  ],
};

// ============================================================
// 辅助工具
// ============================================================

const getApiKey = (): string => {
  if (!vendor.inputValues.apiKey) throw new Error("缺少API Key");
  return vendor.inputValues.apiKey.replace(/^Bearer\s+/i, "");
};

const getBaseUrl = (): string => vendor.inputValues.baseUrl.replace(/\/+$/, "");

const getApiRoot = (): string => getBaseUrl().replace(/\/v1$/, "");

const getErrorMessage = (error: any): string => {
  const responseData = error?.response?.data;
  if (typeof responseData === "string") return responseData;
  if (typeof responseData?.error === "string") return responseData.error;
  return responseData?.error?.message || responseData?.message || error?.message || String(error);
};

// ============================================================
// 适配器函数
// ============================================================

const textRequest = (model: TextModel, think: boolean, thinkLevel: 0 | 1 | 2 | 3) => {
  const supportsThinkingVariant = ["claude-opus-4-6", "claude-sonnet-4-6"].includes(model.modelName);
  const requestModel = supportsThinkingVariant && think ? `${model.modelName}-thinking` : model.modelName;
  return createOpenAI({ baseURL: vendor.inputValues.baseUrl, apiKey: getApiKey() }).chat(requestModel);
};

const imageRequest = async (config: ImageConfig, model: ImageModel): Promise<string> => {
  return "";
};

const uploadSeedanceReference = async (reference: ReferenceList, index: number, apiKey: string): Promise<string> => {
  const defaultMime = { image: "image/png", video: "video/mp4", audio: "audio/mpeg" }[reference.type];
  const mimeType = reference.base64.match(/^data:([^;]+);base64,/)?.[1] || defaultMime;
  const extensions: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
  };
  const formData = new FormData();
  formData.append("file", decodeBase64(reference.base64), {
    filename: `toonflow-seedance-reference-${index}.${extensions[mimeType] || "bin"}`,
    contentType: mimeType,
  });

  let response: any;
  try {
    response = await axios.post(`${getBaseUrl()}/files`, formData, {
      headers: { ...formData.getHeaders(), Authorization: `Bearer ${apiKey}` },
    });
  } catch (error) {
    throw new Error(`Seedance参考素材上传失败：${getErrorMessage(error)}`);
  }

  const url = response.data?.url;
  if (!url) throw new Error("Seedance参考素材上传失败：未返回文件地址");
  return url;
};

const seedanceVideoRequest = async (config: VideoConfig, model: VideoModel): Promise<string> => {
  const apiKey = getApiKey();
  const taskUrl = `${getApiRoot()}/seedance/v3/contents/generations/tasks`;
  const content: any[] = config.prompt ? [{ type: "text", text: config.prompt }] : [];

  if (typeof config.mode === "string" && config.mode !== "text") {
    const frameLimit = config.mode === "singleImage" ? 1 : 2;
    const frames = (config.referenceList ?? []).filter((item) => item.type === "image").slice(0, frameLimit);
    if (config.mode === "singleImage" && frames.length < 1) throw new Error("首帧生视频需要一张图片");
    if (config.mode === "startEndRequired" && frames.length < 2) throw new Error("首尾帧生视频需要两张图片");
    for (let index = 0; index < frames.length; index += 1) {
      const url = await uploadSeedanceReference(frames[index], index + 1, apiKey);
      content.push({ type: "image_url", image_url: { url }, role: index === 0 ? "first_frame" : "last_frame" });
    }
  } else if (Array.isArray(config.mode)) {
    const limits = { image: 9, video: 3, audio: 3 };
    const references = config.referenceList ?? [];
    if (references.some((item) => item.type === "audio") && !references.some((item) => item.type === "image" || item.type === "video")) {
      throw new Error("音频参考需要至少搭配一张图片或一个视频");
    }
    let uploadIndex = 0;
    for (const type of ["image", "video", "audio"] as const) {
      const typedReferences = references.filter((item) => item.type === type).slice(0, limits[type]);
      for (const reference of typedReferences) {
        const url = await uploadSeedanceReference(reference, ++uploadIndex, apiKey);
        if (reference.type === "image") {
          content.push({ type: "image_url", image_url: { url }, role: "reference_image" });
        } else if (reference.type === "video") {
          content.push({ type: "video_url", video_url: { url }, role: "reference_video" });
        } else {
          content.push({ type: "audio_url", audio_url: { url }, role: "reference_audio" });
        }
      }
    }
  }

  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  logger(`[Seedance视频] 提交任务，时长: ${config.duration}s，分辨率: ${config.resolution}`);
  let createResponse: any;
  try {
    createResponse = await axios.post(
      taskUrl,
      {
        model: model.modelName,
        content,
        generate_audio: config.audio !== false,
        ratio: config.aspectRatio,
        duration: config.duration,
        resolution: config.resolution || "720p",
        watermark: false,
      },
      { headers },
    );
  } catch (error) {
    throw new Error(`Seedance视频任务创建失败：${getErrorMessage(error)}`);
  }

  const taskId = createResponse.data?.id;
  if (!taskId) throw new Error("Seedance视频任务创建失败：未返回任务ID");

  const result = await pollTask(
    async (): Promise<PollResult> => {
      let response: any;
      try {
        response = await axios.get(`${taskUrl}/${encodeURIComponent(taskId)}`, { headers });
      } catch (error: any) {
        const message = getErrorMessage(error);
        const transientCodes = ["ECONNRESET", "ETIMEDOUT", "ECONNABORTED", "EAI_AGAIN"];
        const isTransientNetworkError =
          !error?.response &&
          (transientCodes.includes(error?.code) ||
            message.includes("Client network socket disconnected before secure TLS connection was established"));
        if (!isTransientNetworkError) {
          return { completed: true, error: `Seedance视频任务查询失败：${message}` };
        }
        logger(`[Seedance视频] 查询任务状态时网络异常，将继续轮询：${message}`);
        return { completed: false };
      }
      const task = response.data;
      logger(`[Seedance视频] 任务状态: ${task.status}`);
      if (task.status === "succeeded") {
        const videoUrl = Array.isArray(task.content)
          ? task.content.find((item: any) => item.type === "video_url")?.video_url?.url
          : task.content?.video_url;
        return videoUrl
          ? { completed: true, data: videoUrl }
          : { completed: true, error: "Seedance视频任务已完成但未返回视频地址" };
      }
      if (["failed", "expired", "cancelled"].includes(task.status)) {
        return { completed: true, error: task.error?.message || `Seedance视频生成失败：${task.status}` };
      }
      return { completed: false };
    },
    10000,
    1800000,
  );

  if (result.error) throw new Error(result.error);
  if (!result.data) throw new Error("Seedance视频生成超时");
  return await urlToBase64(result.data);
};

const grokVideo3Request = async (config: VideoConfig, model: VideoModel): Promise<string> => {
  const apiKey = getApiKey();
  const taskUrl = `${getApiRoot()}/v2/videos/generations`;
  const images = (config.referenceList ?? [])
    .filter((item) => item.type === "image")
    .slice(0, 7)
    .map((item) => item.base64);
  const body: Record<string, unknown> = {
    model: model.modelName,
    prompt: config.prompt,
    ratio: config.aspectRatio,
    resolution: config.resolution.replace(/p$/i, "P"),
    duration: config.duration,
  };
  if (images.length) body.images = images;

  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  logger(`[Grok Video 3] 提交任务，时长: ${config.duration}s，分辨率: ${config.resolution}`);
  let createResponse: any;
  try {
    createResponse = await axios.post(taskUrl, body, { headers });
  } catch (error) {
    throw new Error(`Grok Video 3 任务创建失败：${getErrorMessage(error)}`);
  }
  const taskId = createResponse.data?.task_id;
  if (!taskId) throw new Error("Grok Video 3 任务创建失败：未返回任务ID");

  const result = await pollTask(
    async (): Promise<PollResult> => {
      const response = await axios.get(`${taskUrl}/${encodeURIComponent(taskId)}`, { headers });
      const task = response.data;
      logger(`[Grok Video 3] 任务状态: ${task.status}`);
      if (task.status === "SUCCESS") {
        const videoUrl = task.data?.output || task.data?.outputs?.[0];
        return videoUrl
          ? { completed: true, data: videoUrl }
          : { completed: true, error: "Grok Video 3 任务已完成但未返回视频地址" };
      }
      if (task.status === "FAILURE") {
        return { completed: true, error: task.fail_reason || "Grok Video 3 生成失败" };
      }
      return { completed: false };
    },
    5000,
    1800000,
  );

  if (result.error) throw new Error(result.error);
  if (!result.data) throw new Error("Grok Video 3 生成超时");
  return await urlToBase64(result.data);
};

const videoRequest = async (config: VideoConfig, model: VideoModel): Promise<string> => {
  if (["sdols-2.0", "sdols-2.0-fast", "doubao-seedance-2.0-mini"].includes(model.modelName)) {
    return await seedanceVideoRequest(config, model);
  }
  if (model.modelName === "grok-video-3") return await grokVideo3Request(config, model);
  if (model.modelName !== "grok-1.5-video-15s") throw new Error(`暂不支持视频模型 ${model.modelName}`);
  if (config.duration !== 15) throw new Error("Grok 1.5 Video 仅支持15秒时长");

  const reference = config.referenceList?.find((item) => item.type === "image");
  if (!reference) throw new Error("Grok 1.5 Video 需要一张首帧参考图");

  const apiKey = getApiKey();
  const baseUrl = getBaseUrl();
  const mimeType = reference.base64.match(/^data:([^;]+);base64,/)?.[1] || "image/png";
  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/webp" ? "webp" : "png";
  const formData = new FormData();
  formData.append("model", model.modelName);
  formData.append("prompt", config.prompt);
  formData.append("size", config.aspectRatio === "9:16" ? "720x1280" : "1280x720");
  formData.append("input_reference", decodeBase64(reference.base64), {
    filename: `toonflow-grok-reference.${extension}`,
    contentType: mimeType,
  });

  logger(`[Grok视频] 提交任务，模型: ${model.modelName}，尺寸: ${config.aspectRatio}`);
  let createResponse: any;
  try {
    createResponse = await axios.post(`${baseUrl}/videos`, formData, {
      headers: {
        ...formData.getHeaders(),
        Authorization: `Bearer ${apiKey}`,
      },
    });
  } catch (error) {
    throw new Error(`Grok视频任务创建失败：${getErrorMessage(error)}`);
  }
  const taskId = createResponse.data?.id;
  if (!taskId) throw new Error("Grok视频任务创建失败：未返回任务ID");
  logger(`[Grok视频] 任务已创建，ID: ${taskId}`);

  const result = await pollTask(
    async (): Promise<PollResult> => {
      let response: any;
      try {
        response = await axios.get(`${baseUrl}/videos/${encodeURIComponent(taskId)}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
      } catch (error) {
        return { completed: true, error: `Grok视频任务查询失败：${getErrorMessage(error)}` };
      }
      const task = response.data;
      logger(`[Grok视频] 任务状态: ${task.status}`);
      if (task.status === "completed") {
        if (!task.video_url) return { completed: true, error: "Grok视频任务已完成但未返回视频地址" };
        return { completed: true, data: task.video_url };
      }
      if (task.status === "failed") {
        const message = typeof task.error === "string" ? task.error : task.error?.message;
        return { completed: true, error: message || "Grok视频生成失败" };
      }
      return { completed: false };
    },
    5000,
    1800000,
  );

  if (result.error) throw new Error(result.error);
  if (!result.data) throw new Error("Grok视频生成超时");
  return await urlToBase64(result.data);
};

const ttsRequest = async (config: TTSConfig, model: TTSModel): Promise<string> => {
  return "";
};

const checkForUpdates = async (): Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }> => {
  return { hasUpdate: false, latestVersion: "2.9", notice: "" };
};

const updateVendor = async (): Promise<string> => {
  return "";
};

// ============================================================
// 导出
// ============================================================

exports.vendor = vendor;
exports.textRequest = textRequest;
exports.imageRequest = imageRequest;
exports.videoRequest = videoRequest;
exports.ttsRequest = ttsRequest;
exports.checkForUpdates = checkForUpdates;
exports.updateVendor = updateVendor;

export {};
