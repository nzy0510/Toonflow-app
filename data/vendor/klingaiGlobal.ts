/**
 * Toonflow AI供应商模板 - 可灵AI国际新版
 * @version 1.0
 */

type ReferenceType = "imageReference" | "videoReference";
type VideoMode = "text" | "singleImage" | "startEndRequired" | `${ReferenceType}:${number}`[];

interface VideoModel {
  name: string;
  modelName: string;
  type: "video";
  mode: VideoMode[];
  audio: "optional" | false | true;
  durationResolutionMap: { duration: number[]; resolution: string[] }[];
}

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

interface TTSModel {
  name: string;
  modelName: string;
  type: "tts";
  voices: { title: string; voice: string }[];
}

interface VideoConfig {
  duration: number;
  resolution: string;
  aspectRatio: "16:9" | "9:16";
  prompt: string;
  referenceList?: { type: "image" | "video" | "audio"; sourceType: "base64"; base64: string }[];
  audio?: boolean;
  mode: VideoMode[];
}

interface ImageConfig {
  prompt: string;
  imageBase64: string[];
  size: "1K" | "2K" | "4K";
  aspectRatio: `${number}:${number}`;
}

interface TTSConfig {
  text: string;
  voice: string;
  speechRate: number;
  pitchRate: number;
  volume: number;
}

interface PollResult {
  completed: boolean;
  data?: string;
  error?: string;
}

interface VendorConfig {
  id: string;
  version: string;
  name: string;
  author: string;
  description?: string;
  inputs: { key: string; label: string; type: "password" | "url"; required: boolean; placeholder?: string }[];
  inputValues: Record<string, string>;
  models: VideoModel[];
}

declare const axios: any;
declare const logger: (msg: string) => void;
declare const pollTask: (fn: () => Promise<PollResult>, interval?: number, timeout?: number) => Promise<PollResult>;
declare const urlToBase64: (url: string) => Promise<string>;
declare const exports: {
  vendor: VendorConfig;
  textRequest: (m: TextModel, t: boolean, tl: 0 | 1 | 2 | 3) => any;
  imageRequest: (c: ImageConfig, m: ImageModel) => Promise<string>;
  videoRequest: (c: VideoConfig, m: VideoModel) => Promise<string>;
  ttsRequest: (c: TTSConfig, m: TTSModel) => Promise<string>;
};

const vendor: VendorConfig = {
  id: "klingaiGlobal",
  version: "1.0",
  author: "Toonflow",
  name: "可灵AI（国际新版）",
  description:
    "可灵AI国际新版视频生成。使用国际控制台创建的单个 API Key（不是 Access Key / Secret Key）。\n\n支持 Kling 3.0 文生视频、首帧图生视频与首尾帧图生视频。\n\n在[可灵AI国际 API Console](https://kling.ai/dev/api-key)创建 API Key。",
  inputs: [
    { key: "apiKey", label: "API Key", type: "password", required: true, placeholder: "请输入可灵AI国际 API Key" },
    { key: "baseUrl", label: "请求地址", type: "url", required: true, placeholder: "默认：https://api-singapore.klingai.com" },
  ],
  inputValues: { apiKey: "", baseUrl: "https://api-singapore.klingai.com" },
  models: [
    {
      name: "Kling 3.0",
      modelName: "kling-3.0",
      type: "video",
      mode: ["text", "singleImage", "startEndRequired"],
      audio: "optional",
      durationResolutionMap: [{ duration: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["720p", "1080p", "4k"] }],
    },
    {
      name: "Kling 3.0 Omni（图片/特征视频参考）",
      modelName: "kling-3.0-omni",
      type: "video",
      mode: ["text", "singleImage", "startEndRequired", ["imageReference:7", "videoReference:1"]],
      audio: "optional",
      durationResolutionMap: [{ duration: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], resolution: ["720p", "1080p"] }],
    },
  ],
};

const getBaseUrl = (): string => (vendor.inputValues.baseUrl || "https://api-singapore.klingai.com").replace(/\/$/, "");

const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${vendor.inputValues.apiKey}`,
});

const getImageInput = (base64: string): string => (base64.startsWith("data:") ? base64 : `data:image/jpeg;base64,${base64}`);

const getReferenceInput = (base64: string, type: "image" | "video"): string => {
  if (base64.startsWith("data:")) return base64;
  return `data:${type === "image" ? "image/jpeg" : "video/mp4"};base64,${base64}`;
};

const getTaskVideoUrl = (task: any): string | undefined => {
  const outputs = task?.outputs || task?.task_result?.videos || [];
  return outputs.find((item: any) => item?.url)?.url;
};

const submitAndPoll = async (path: string, body: any): Promise<string> => {
  const baseUrl = getBaseUrl();
  const submitResp = await axios.post(`${baseUrl}${path}`, body, { headers: getHeaders() });
  if (submitResp.data?.code !== 0) throw new Error(`提交任务失败: ${submitResp.data?.message || JSON.stringify(submitResp.data)}`);

  const taskId = submitResp.data?.data?.task_id || submitResp.data?.data?.id;
  if (!taskId) throw new Error("提交任务成功但未返回任务ID");
  logger(`可灵AI国际任务已提交: ${taskId}`);

  const result = await pollTask(
    async () => {
      const queryResp = await axios.get(`${baseUrl}/tasks`, { headers: getHeaders(), params: { task_ids: taskId } });
      if (queryResp.data?.code !== 0) return { completed: true, error: `查询任务失败: ${queryResp.data?.message || "未知错误"}` };

      const task = queryResp.data?.data?.[0];
      if (!task) return { completed: false };
      if (task.status === "succeeded") {
        const url = getTaskVideoUrl(task);
        return url ? { completed: true, data: url } : { completed: true, error: "任务完成但未返回视频地址" };
      }
      if (task.status === "failed") return { completed: true, error: `视频生成失败: ${task.message || "未知错误"}` };
      return { completed: false };
    },
    5000,
    600000,
  );

  if (result.error) throw new Error(result.error);
  return urlToBase64(result.data!);
};

const videoRequest = async (config: VideoConfig, model: VideoModel): Promise<string> => {
  if (!vendor.inputValues.apiKey) throw new Error("缺少可灵AI国际 API Key");

  if (model.modelName === "kling-3.0-omni") {
    const imageRefs = (config.referenceList || []).filter((item) => item.type === "image");
    const videoRefs = (config.referenceList || []).filter((item) => item.type === "video");
    const audioRefs = (config.referenceList || []).filter((item) => item.type === "audio");
    if (audioRefs.length) throw new Error("Kling 3.0 Omni 不支持直接音频参考；请先在可灵创建 Voice/Element 后绑定使用");

    const contents: any[] = [{ type: "prompt", text: config.prompt || "根据参考素材生成视频" }];
    if (config.mode.includes("startEndRequired")) {
      if (imageRefs.length < 2) throw new Error("首尾帧模式需要两张参考图");
      contents.push({ type: "first_frame", url: getReferenceInput(imageRefs[0].base64, "image"), id: "first_frame" });
      contents.push({ type: "last_frame", url: getReferenceInput(imageRefs[1].base64, "image"), id: "last_frame" });
    } else if (config.mode.includes("singleImage") && imageRefs[0]) {
      contents.push({ type: "first_frame", url: getReferenceInput(imageRefs[0].base64, "image"), id: "first_frame" });
    } else {
      imageRefs.forEach((item, index) => contents.push({ type: "refer_image", url: getReferenceInput(item.base64, "image"), id: `image_${index + 1}` }));
    }
    videoRefs.forEach((item, index) => contents.push({ type: "feature_video", url: getReferenceInput(item.base64, "video"), id: `video_${index + 1}` }));

    return submitAndPoll(`/omni-video/${model.modelName}`, {
      contents,
      settings: {
        resolution: config.resolution || "720p",
        duration: config.duration || 5,
        audio: config.audio ? "native" : "off",
        multi_shot: false,
        ...(contents.some((item) => item.type === "first_frame") ? {} : { aspect_ratio: config.aspectRatio || "16:9" }),
      },
    });
  }

  const imageRefs = (config.referenceList || []).filter((item) => item.type === "image");
  const isImageMode = config.mode.includes("singleImage") || config.mode.includes("startEndRequired");
  if (isImageMode) {
    if (!imageRefs.length) throw new Error("图生视频模式需要至少一张参考图");
    if (config.mode.includes("startEndRequired") && imageRefs.length < 2) throw new Error("首尾帧模式需要两张参考图");

    const contents: any[] = [{ type: "prompt", text: config.prompt || "根据参考图片生成视频" }, { type: "first_frame", url: getImageInput(imageRefs[0].base64) }];
    if (config.mode.includes("startEndRequired")) contents.push({ type: "last_frame", url: getImageInput(imageRefs[1].base64) });
    return submitAndPoll(`/image-to-video/${model.modelName}`, {
      contents,
      settings: { resolution: config.resolution || "720p", duration: config.duration || 5, audio: config.audio ? "native" : "off", multi_shot: false },
    });
  }

  if (!config.prompt) throw new Error("文生视频模式需要提供提示词");
  return submitAndPoll(`/text-to-video/${model.modelName}`, {
    prompt: config.prompt,
    settings: {
      resolution: config.resolution || "720p",
      duration: config.duration || 5,
      audio: config.audio ? "native" : "off",
      multi_shot: false,
      aspect_ratio: config.aspectRatio || "16:9",
    },
  });
};

const textRequest = (_model: TextModel, _think: boolean, _thinkLevel: 0 | 1 | 2 | 3) => "";

const imageRequest = async (_config: ImageConfig, _model: ImageModel): Promise<string> => "";

const ttsRequest = async (_config: TTSConfig, _model: TTSModel): Promise<string> => "";

exports.vendor = vendor;
exports.textRequest = textRequest;
exports.imageRequest = imageRequest;
exports.videoRequest = videoRequest;
exports.ttsRequest = ttsRequest;

export {};
