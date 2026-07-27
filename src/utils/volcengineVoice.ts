import crypto from "node:crypto";
import u from "@/utils";

const VOICE_VENDOR_ID = "volcengineVoiceDesign";
const SPEECH_API = "https://openspeech.bytedance.com/api/v3/tts";

export type VoiceDesignMode = "text" | "image";

export interface VoiceSlot {
  speakerId: string;
  state: string;
  availableTrainingTimes?: number;
  alias?: string;
  demoAudio?: string;
  createTime?: number;
  version?: string;
  instanceNo?: string;
  expireTime?: number;
}

interface VoiceConfig {
  apiKey: string;
  accessKeyId: string;
  secretAccessKey: string;
  appId: string;
}

function hmac(key: crypto.BinaryLike, value: string): Buffer {
  return crypto.createHmac("sha256", key).update(value).digest();
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function formatDate(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

async function getConfig(): Promise<VoiceConfig> {
  const row = await u.db("o_vendorConfig").where("id", VOICE_VENDOR_ID).first();
  const inputValues = JSON.parse(row?.inputValues || "{}");
  const config: VoiceConfig = {
    apiKey: String(inputValues.apiKey || "").trim(),
    accessKeyId: String(inputValues.accessKeyId || "").trim(),
    secretAccessKey: String(inputValues.secretAccessKey || "").trim(),
    appId: String(inputValues.appId || "").trim(),
  };
  if (!config.apiKey || !config.accessKeyId || !config.secretAccessKey || !config.appId) {
    throw new Error("请先在“豆包语音·音色设计”供应商中完整填写 API Key、Access Key、Secret Key 和 AppID");
  }
  return config;
}

async function openApiRequest(action: string, body: Record<string, unknown>): Promise<any> {
  const config = await getConfig();
  const host = "open.volcengineapi.com";
  const region = "cn-north-1";
  const service = "speech_saas_prod";
  const version = "2023-11-07";
  const now = formatDate(new Date());
  const shortDate = now.slice(0, 8);
  const query = `Action=${encodeURIComponent(action)}&Version=${encodeURIComponent(version)}`;
  const bodyText = JSON.stringify(body);
  const payloadHash = sha256(bodyText);
  const signedHeaders = "content-type;host;x-content-sha256;x-date";
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\nx-content-sha256:${payloadHash}\nx-date:${now}\n`;
  const canonicalRequest = `POST\n/\n${query}\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${shortDate}/${region}/${service}/request`;
  const stringToSign = `HMAC-SHA256\n${now}\n${scope}\n${sha256(canonicalRequest)}`;
  const signingKey = hmac(hmac(hmac(hmac(config.secretAccessKey, shortDate), region), service), "request");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  const response = await fetch(`https://${host}/?${query}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Sha256": payloadHash,
      "X-Date": now,
      Authorization: `HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: bodyText,
  });
  const payload = await response.json().catch(() => ({}));
  const message = payload?.ResponseMetadata?.Error?.Message;
  if (!response.ok || message) throw new Error(message || `火山引擎音色槽位请求失败（HTTP ${response.status}）`);
  return payload?.Result || {};
}

async function speechRequest(path: string, body: Record<string, unknown>): Promise<any> {
  const config = await getConfig();
  const response = await fetch(`${SPEECH_API}/${path}`, {
    method: "POST",
    signal: AbortSignal.timeout(90000),
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": config.apiKey,
      "X-Api-Request-Id": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const error: Error & { status?: number } = new Error(payload?.message || `豆包语音请求失败（HTTP ${response.status}）`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function listVoiceSlots(): Promise<VoiceSlot[]> {
  const config = await getConfig();
  const result = await openApiRequest("BatchListMegaTTSTrainStatus", {
    AppID: config.appId,
    SpeakerIDs: [],
    PageNumber: 1,
    PageSize: 100,
  });
  return (result.Statuses || []).map((item: any) => ({
    speakerId: item.SpeakerID,
    state: item.State,
    availableTrainingTimes: item.AvailableTrainingTimes,
    alias: item.Alias || "",
    demoAudio: item.DemoAudio || item.ModelTypeDetails?.[0]?.DemoAudio || "",
    createTime: item.CreateTime,
    version: item.Version || "",
    instanceNo: item.InstanceNO || "",
    expireTime: item.ExpireTime,
  }));
}

export async function getDesignedVoice(speakerId: string): Promise<any> {
  return speechRequest("get_voice", { speaker_id: speakerId });
}

export async function designVoice(input: { speakerId: string; prompt: string; text: string; imageBase64?: string }): Promise<any> {
  const prompt: Record<string, unknown> = { text_prompt: input.prompt };
  if (input.imageBase64) {
    prompt.image_prompt = { image_bytes: input.imageBase64.replace(/^data:[^;]+;base64,/, "") };
  }
  try {
    return await speechRequest("voice_design", {
      speaker_id: input.speakerId,
      text: input.text,
      prompt,
      language: "zh",
    });
  } catch (error: any) {
    if (error?.status !== 504) throw error;
    return waitForDesignedVoice(input.speakerId);
  }
}

export async function waitForDesignedVoice(speakerId: string): Promise<any> {
  let lastResult: any;
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const result = await getDesignedVoice(speakerId);
    lastResult = result;
    if (result?.demo_audio && [2, 4].includes(Number(result?.status))) return result;
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  throw new Error(lastResult?.message || "音色设计仍在处理中，请稍后刷新候选列表");
}

export async function fetchAudio(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`下载音色试听失败（HTTP ${response.status}）`);
  return Buffer.from(await response.arrayBuffer());
}
