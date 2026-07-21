/**
 * Toonflow AI供应商模板 - 贞贞的AI工坊
 * @version 2.1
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
  version: "2.1",
  author: "Toonflow",
  name: "贞贞的AI工坊",
  description:
    "OpenAI 兼容接口，已适配 Grok 1.5 Video 15s 单图生视频。模型权限取决于账号地区和令牌分组；其他文本模型请按控制台显示的模型 ID 手动添加。",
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
    {
      name: "Grok 1.5 Video 15s",
      modelName: "grok-1.5-video-15s",
      type: "video",
      mode: ["singleImage"],
      audio: false,
      durationResolutionMap: [{ duration: [15], resolution: ["720p"] }],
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
  return createOpenAI({ baseURL: vendor.inputValues.baseUrl, apiKey: getApiKey() }).chat(model.modelName);
};

const imageRequest = async (config: ImageConfig, model: ImageModel): Promise<string> => {
  return "";
};

const videoRequest = async (config: VideoConfig, model: VideoModel): Promise<string> => {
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
  return { hasUpdate: false, latestVersion: "2.1", notice: "" };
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
