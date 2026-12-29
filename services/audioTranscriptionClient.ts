import { fetchAiJson } from "./aiTransport.ts";
import { aiRequestConfig } from "./aiProvider";
import { resolveSpaceId } from "./appSpace";

export interface AudioTranscriptionResult {
  text: string;
  durationMs: number;
}

export async function transcribeAudioSegment(
  audio: string,
  segmentIndex: number,
  segmentCount: number,
  signal: AbortSignal,
): Promise<AudioTranscriptionResult> {
  const {response,data} = await fetchAiJson("/api/audio-transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      appId: resolveSpaceId() || '',
      aiConfig: aiRequestConfig(),
      audio,
      segmentIndex,
      segmentCount,
    })
  }, 150000, signal);
  if (!response.ok)
    throw Error(data?.message || "录音转录失败，请重试。");
  if (!data || typeof data.text !== "string" || !data.text.trim())
    throw Error("这一段没有识别到文字，请检查录音后重试。");
  return {
    text: data.text.trim(),
    durationMs: Number.isFinite(data.durationMs) ? data.durationMs : 0,
  };
}
