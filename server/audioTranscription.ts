import {
  aiRequestEnv,
  minimaxSpeechUrl,
  resolveAiProvider,
} from "./aiProvider.ts";

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_AUDIO_MS = 120000;
const VALID_RATES = new Set([8000, 16000, 22050, 24000, 32000, 44100, 48000]);

function validateWav(bytes: Buffer) {
  if (bytes.length < 44 || bytes.toString("ascii", 0, 4) !== "RIFF")
    throw Error("录音分段格式无效，请重新处理。");
  if (bytes.toString("ascii", 8, 12) !== "WAVE")
    throw Error("录音分段格式无效，请重新处理。");
  let offset = 12,
    format = 0,
    channels = 0,
    sampleRate = 0,
    bits = 0,
    dataBytes = 0;
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (size < 0 || start + size > bytes.length)
      throw Error("录音分段不完整，请重试。");
    if (id === "fmt " && size >= 16) {
      format = bytes.readUInt16LE(start);
      channels = bytes.readUInt16LE(start + 2);
      sampleRate = bytes.readUInt32LE(start + 4);
      bits = bytes.readUInt16LE(start + 14);
    } else if (id === "data") {
      dataBytes = size;
      break;
    }
    offset = start + size + (size % 2);
  }
  if (format !== 1 || ![1, 2].includes(channels) || bits !== 16)
    throw Error("录音需要转为 16 位 PCM WAV 后重试。");
  if (!VALID_RATES.has(sampleRate))
    throw Error("录音采样率不受支持，请重新处理。");
  const durationMs = (dataBytes / (sampleRate * channels * 2)) * 1000;
  if (!Number.isFinite(durationMs) || durationMs <= 0)
    throw Error("录音分段为空，请重新处理。");
  if (durationMs > MAX_AUDIO_MS + 500)
    throw Error("单段录音不能超过 120 秒。");
  return { durationMs: Math.round(durationMs) };
}

function audioBuffer(input: unknown) {
  if (typeof input !== "string" || !input)
    throw Error("录音分段为空，请重新处理。");
  const value = input.replace(/^data:audio\/wav;base64,/, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value))
    throw Error("录音分段格式无效，请重新处理。");
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length) throw Error("录音分段为空，请重新处理。");
  if (bytes.length > MAX_AUDIO_BYTES)
    throw Error("单段录音文件过大，请重新处理。");
  return bytes;
}

export async function transcribeAudio(input: any, env: Record<string, string | undefined>) {
  const provider = resolveAiProvider(
    aiRequestEnv(env, input?.aiConfig),
    input?.provider,
  );
  const bytes = audioBuffer(input?.audio);
  const meta = validateWav(bytes);
  const form = new FormData();
  form.append(
    "file",
    new Blob([bytes], { type: "audio/wav" }),
    `followup-${input?.segmentIndex || 1}.wav`,
  );
  if (provider.id === "minimax")
    form.append("model", "asr-1.0");
  const response = await fetch(
    provider.id === "minimax"
      ? minimaxSpeechUrl(provider.region || "global")
      : "https://api.deepseek.com/v1/tools/asr",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.key}` },
      body: form,
      signal: AbortSignal.timeout(140000),
    },
  );
  if (!response.ok) {
    const label = provider.id === "minimax" ? "MiniMax" : "DeepSeek";
    throw Error(
      response.status === 400
        ? "录音格式无效，请重新处理。"
        : response.status === 401
          ? provider.id === "minimax"
            ? "MiniMax Key 无效或接口地区不匹配，请检查 AI 设置。"
            : "DeepSeek Key 无效，请检查 AI 设置。"
          : response.status === 402
            ? `${label} 额度不足，请检查订阅或余额。`
            : response.status === 413
              ? "录音分段过大，请重新处理。"
              : response.status === 429
                ? `${label} 请求较多，请稍后重试。`
                : response.status === 503 || response.status === 504
                  ? "语音转录服务繁忙，请稍后重试。"
                  : "录音转录失败，请重试。",
    );
  }
  const data = await response.json().catch(() => null);
  if (!data || typeof data.text !== "string" || !data.text.trim())
    throw Error("这一段没有识别到文字，请检查录音后重试。");
  return {
    text: data.text.trim(),
    durationMs:
      provider.id === "minimax" && Number.isFinite(data.duration)
        ? Math.round(data.duration * 1000)
        : Number.isFinite(data.duration_ms)
          ? Math.round(data.duration_ms)
          : meta.durationMs,
  };
}
