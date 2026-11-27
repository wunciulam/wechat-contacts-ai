import { isChatDate } from "./chatAnalysis.ts";

export const AUDIO_SEGMENT_SECONDS = 60;
export const AUDIO_SAMPLE_RATE = 16000;
export const MAX_AUDIO_SECONDS = 60 * 60;
export const MAX_AUDIO_FILE_BYTES = 200 * 1024 * 1024;
export const AUDIO_ACCEPT = ".mp3,.m4a,.aac,.wav,.ogg,.opus,audio/*";

export interface AudioSegmentPlan {
  index: number;
  start: number;
  end: number;
}

type AudioBufferLike = {
  sampleRate: number;
  numberOfChannels: number;
  duration?: number;
  getChannelData(channel: number): Float32Array;
};

export function isSupportedRecording(file: File) {
  return (
    /\.(?:mp3|m4a|aac|wav|ogg|opus)$/i.test(file.name) ||
    /^audio\//i.test(file.type)
  );
}

export function recordingDateFromName(name: string) {
  const patterns = [
    /(?:^|\D)(20\d{2})[-_.年](\d{1,2})[-_.月](\d{1,2})日?/,
    /(?:^|\D)(20\d{2})(\d{2})(\d{2})(?!\d)/,
  ];
  for (const pattern of patterns) {
    const match = name.match(pattern);
    if (!match) continue;
    const date = [
      match[1],
      match[2].padStart(2, "0"),
      match[3].padStart(2, "0"),
    ].join("-");
    if (isChatDate(date)) return date;
  }
  return "";
}

export function recordingSegmentPlan(
  durationSeconds: number,
  maxSeconds = AUDIO_SEGMENT_SECONDS,
) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0)
    throw Error("录音没有可转录的声音。");
  if (durationSeconds > MAX_AUDIO_SECONDS + 0.5)
    throw Error("录音超过 1 小时，请先缩短后再导入。");
  const plan: AudioSegmentPlan[] = [];
  for (let start = 0; start < durationSeconds - 0.000001; ) {
    const end = Math.min(durationSeconds, start + maxSeconds);
    plan.push({ index: plan.length + 1, start, end });
    start = end;
  }
  return plan;
}

export function formatRecordingDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
    : `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function encodePcmWavSegment(
  audio: AudioBufferLike,
  startSeconds: number,
  endSeconds: number,
  sampleRate = AUDIO_SAMPLE_RATE,
) {
  const start = Math.max(0, startSeconds);
  const end = Math.min(audio.duration ?? Number.POSITIVE_INFINITY, endSeconds);
  if (end <= start) throw Error("这一段录音为空。");
  const frames = Math.max(1, Math.round((end - start) * sampleRate));
  const bytes = new Uint8Array(44 + frames * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + frames * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, frames * 2, true);
  const channel = audio.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    const source = (start + i / sampleRate) * audio.sampleRate;
    const left = Math.floor(source);
    const right = Math.min(channel.length - 1, left + 1);
    const ratio = source - left;
    const value =
      (channel[Math.min(channel.length - 1, left)] || 0) * (1 - ratio) +
      (channel[right] || 0) * ratio;
    view.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, value)) * 0x7fff),
      true,
    );
  }
  return bytes;
}

export async function decodeRecording(file: File, signal: AbortSignal) {
  if (file.size > MAX_AUDIO_FILE_BYTES)
    throw Error("录音超过 200MB，请压缩后重试。");
  if (!isSupportedRecording(file))
    throw Error("请选择 MP3、M4A、AAC、WAV 或 OGG 录音。");
  if (typeof AudioContext === "undefined")
    throw Error("此浏览器无法处理录音，请改用最新版浏览器。");
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  let context: AudioContext;
  try {
    context = new AudioContext({ sampleRate: AUDIO_SAMPLE_RATE });
  } catch {
    context = new AudioContext();
  }
  try {
    const audio = await context.decodeAudioData(bytes.slice(0));
    signal.throwIfAborted();
    if (!Number.isFinite(audio.duration) || audio.duration <= 0)
      throw Error("录音没有可转录的声音。");
    if (audio.duration > MAX_AUDIO_SECONDS + 0.5)
      throw Error("录音超过 1 小时，请先缩短后再导入。");
    return audio;
  } catch (error) {
    if (
      error instanceof Error &&
      /录音超过|没有可转录/.test(error.message)
    )
      throw error;
    throw Error("无法读取这段录音，请换成 MP3、M4A、WAV 或 OGG 后重试。");
  } finally {
    await context.close().catch(() => {});
  }
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk)
    binary += String.fromCharCode(
      ...bytes.subarray(offset, Math.min(bytes.length, offset + chunk)),
    );
  return btoa(binary);
}
