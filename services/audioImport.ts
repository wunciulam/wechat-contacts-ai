import { checkAbort } from "./aiTransport.ts";
import { isChatDate } from "./chatAnalysis.ts";

export const AUDIO_SEGMENT_SECONDS = 60;
export const AUDIO_SAMPLE_RATE = 16000;
export const MAX_AUDIO_FILE_BYTES = 200 * 1024 * 1024;
export const AUDIO_ACCEPT =
  ".mp3,.m4a,.aac,.wav,.ogg,.opus,.mov,.mp4,audio/*,video/quicktime,video/mp4";
export const RECORDING_TYPE_HINT =
  "MP3、M4A、AAC、WAV、OGG 录音或 MOV/MP4 录屏";

export interface AudioSegmentPlan {
  index: number;
  start: number;
  end: number;
}

export interface DecodedRecording {
  duration: number;
  sampleRate: number;
  numberOfChannels: number;
  getChannelData?(channel: number): Float32Array;
  segmentWav?(
    startSeconds: number,
    endSeconds: number,
  ): Uint8Array | null | Promise<Uint8Array | null>;
  releaseSegment?(startSeconds: number, endSeconds: number): void;
}

type AudioBufferLike = {
  sampleRate: number;
  numberOfChannels: number;
  duration?: number;
  getChannelData(channel: number): Float32Array;
};

export function isVideoRecording(file: File) {
  return (
    /\.(?:mov|mp4)$/i.test(file.name) ||
    /^video\/(?:quicktime|mp4)$/i.test(file.type)
  );
}

export function isSupportedRecording(file: File) {
  return (
    /\.(?:mp3|m4a|aac|wav|ogg|opus|mov|mp4)$/i.test(file.name) ||
    /^audio\//i.test(file.type) ||
    /^video\/(?:quicktime|mp4)$/i.test(file.type)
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

export async function encodeRecordingSegment(
  audio: DecodedRecording,
  startSeconds: number,
  endSeconds: number,
) {
  const direct = audio.segmentWav
    ? await audio.segmentWav(startSeconds, endSeconds)
    : null;
  if (direct) return direct;
  if (!audio.getChannelData) throw Error("无法读取这一段录音。");
  return encodePcmWavSegment(
    {
      duration: audio.duration,
      sampleRate: audio.sampleRate,
      numberOfChannels: audio.numberOfChannels,
      getChannelData: (channel) => audio.getChannelData!(channel),
    },
    startSeconds,
    endSeconds,
  );
}

async function decodeAudioFile(
  file: File,
  signal: AbortSignal,
): Promise<DecodedRecording> {
  if (file.size > MAX_AUDIO_FILE_BYTES)
    throw Error("录音超过 200MB，请压缩后重试。");
  if (typeof AudioContext === "undefined")
    throw Error("此浏览器无法处理录音，请改用最新版浏览器。");
  const bytes = await file.arrayBuffer();
  checkAbort(signal);
  let context: AudioContext;
  try {
    context = new AudioContext({ sampleRate: AUDIO_SAMPLE_RATE });
  } catch {
    context = new AudioContext();
  }
  try {
    const audio = await context.decodeAudioData(bytes.slice(0));
    checkAbort(signal);
    if (!Number.isFinite(audio.duration) || audio.duration <= 0)
      throw Error("录音没有可转录的声音。");
    return audio;
  } catch (error) {
    if (
      error instanceof Error &&
      /没有可转录/.test(error.message)
    )
      throw error;
    throw Error(`无法读取这段录音，请换成${RECORDING_TYPE_HINT}后重试。`);
  } finally {
    await context.close().catch(() => {});
  }
}

export async function decodeRecording(
  file: File,
  signal: AbortSignal,
): Promise<DecodedRecording> {
  if (!isSupportedRecording(file))
    throw Error(`请选择${RECORDING_TYPE_HINT}。`);
  if (isVideoRecording(file)) {
    try {
      const { extractMovieAudio } = await import("./movieAudio");
      return await extractMovieAudio(file, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      if (
        error instanceof Error &&
        /录屏|音轨|没有可转录/.test(error.message)
      )
        throw error;
      if (file.size <= MAX_AUDIO_FILE_BYTES) {
        try {
          return await decodeAudioFile(file, signal);
        } catch {
          // Keep the movie-specific failure below.
        }
      }
      throw Error(
        "无法读取这段录屏，请确认是包含音轨的 MOV 或 MP4 录屏后重试。",
      );
    }
  }
  return decodeAudioFile(file, signal);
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
