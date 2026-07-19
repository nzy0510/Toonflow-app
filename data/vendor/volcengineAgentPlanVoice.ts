/**
 * Toonflow AI供应商模板 - 火山方舟 Agent Plan 语音
 * @version 1.0
 */

interface TTSModel {
  name: string;
  modelName: string;
  type: "tts";
  voices: { title: string; voice: string }[];
}

interface TTSConfig {
  text: string;
  voice: string;
  speechRate: number;
  pitchRate: number;
  volume: number;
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
  models: TTSModel[];
}

declare const axios: any;
declare const decodeBase64: (value: string) => any;
declare const exports: {
  vendor: VendorConfig;
  textRequest: () => never;
  imageRequest: () => Promise<string>;
  videoRequest: () => Promise<string>;
  ttsRequest: (config: TTSConfig, model: TTSModel) => Promise<string>;
  checkForUpdates: () => Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }>;
  updateVendor: () => Promise<string>;
};

const vendor: VendorConfig = {
  id: "volcengineAgentPlanVoice",
  version: "1.0",
  author: "Toonflow",
  name: "火山方舟 Agent Plan 语音",
  description:
    "使用 Agent Plan Medium 的豆包语音合成模型 2.0。必须使用套餐专属地址；请在方舟 Agent Plan 的「API Key 管理」创建专属 API Key。当前套餐不包含声音复刻服务。",
  icon: "",
  inputs: [
    { key: "apiKey", label: "专属 API Key", type: "password", required: true, placeholder: "Agent Plan 专属 API Key" },
    {
      key: "baseUrl",
      label: "语音合成地址",
      type: "url",
      required: true,
      placeholder: "https://openspeech.bytedance.com/api/v3/plan/tts/unidirectional",
    },
  ],
  inputValues: {
    apiKey: "",
    baseUrl: "https://openspeech.bytedance.com/api/v3/plan/tts/unidirectional",
  },
  models: [
    {
      name: "Doubao-语音合成模型 2.0",
      modelName: "seed-tts-2.0",
      type: "tts",
      voices: [
        { title: "甜美桃子", voice: "zh_female_tianmeitaozi_mars_bigtts" },
        { title: "Vivi", voice: "zh_female_vv_uranus_bigtts" },
        { title: "悬疑解说", voice: "zh_male_xuanyijieshuo_uranus_bigtts" },
        { title: "刘飞", voice: "zh_male_liufei_uranus_bigtts" },
      ],
    },
  ],
};

function getBaseUrl(): string {
  const baseUrl = (vendor.inputValues.baseUrl || "").trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("缺少 Agent Plan 语音合成地址");
  if (!/\/api\/v3\/plan\/tts\/unidirectional$/.test(baseUrl)) {
    throw new Error("必须使用 Agent Plan 专属语音地址，避免产生套餐外费用");
  }
  return baseUrl;
}

function getHeaders(): Record<string, string> {
  const apiKey = (vendor.inputValues.apiKey || "").trim();
  if (!apiKey) throw new Error("缺少 Agent Plan 专属 API Key");
  return {
    "Content-Type": "application/json",
    "X-Api-Key": apiKey,
    "X-Api-Resource-Id": "seed-tts-2.0",
    "X-Api-App-Key": "aGjiRDfUWi",
  };
}

function joinAudioChunks(chunks: string[]): string {
  if (!chunks.length) throw new Error("豆包语音未返回音频数据");
  const buffers = chunks.map((chunk) => decodeBase64(chunk));
  const BufferConstructor = buffers[0].constructor;
  return BufferConstructor.concat(buffers).toString("base64");
}

function parseTtsResponse(responseText: string): string {
  const chunks: string[] = [];
  for (const rawLine of responseText.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^data:\s*/, "");
    if (!line) continue;
    let payload: any;
    try {
      payload = JSON.parse(line);
    } catch {
      throw new Error(`豆包语音返回了无法解析的数据：${line.slice(0, 200)}`);
    }
    if (payload.code === 0 && payload.data) {
      chunks.push(payload.data);
      continue;
    }
    if (payload.code === 20000000) continue;
    if (payload.code !== 0) throw new Error(payload.message || payload.msg || "豆包语音合成失败");
  }
  return `data:audio/mpeg;base64,${joinAudioChunks(chunks)}`;
}

const textRequest = (): never => {
  throw new Error("该供应商仅提供语音合成模型");
};

const imageRequest = async (): Promise<string> => {
  throw new Error("该供应商仅提供语音合成模型");
};

const videoRequest = async (): Promise<string> => {
  throw new Error("该供应商仅提供语音合成模型");
};

const ttsRequest = async (config: TTSConfig): Promise<string> => {
  if (!config.text?.trim()) throw new Error("语音合成文本不能为空");
  if (!config.voice?.trim()) throw new Error("请选择音色");

  try {
    const response = await axios.post(
      getBaseUrl(),
      {
        user: { uid: "toonflow" },
        req_params: {
          text: config.text,
          speaker: config.voice,
          audio_params: {
            format: "mp3",
            sample_rate: 24000,
            speech_rate: config.speechRate,
            loudness_rate: config.volume,
          },
          additions: JSON.stringify({ post_process: { pitch: config.pitchRate } }),
        },
      },
      {
        headers: getHeaders(),
        responseType: "text",
        transformResponse: [(data: string) => data],
        timeout: 120000,
      },
    );
    return parseTtsResponse(String(response.data || ""));
  } catch (error: any) {
    const responseData = error?.response?.data;
    const message = typeof responseData === "string" ? responseData : responseData?.message || error?.message;
    throw new Error(`豆包 Agent Plan 语音合成失败：${message || "未知错误"}`);
  }
};

const checkForUpdates = async (): Promise<{ hasUpdate: boolean; latestVersion: string; notice: string }> => {
  return { hasUpdate: false, latestVersion: "1.0", notice: "" };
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
