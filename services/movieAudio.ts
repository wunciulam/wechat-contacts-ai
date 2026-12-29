import { checkAbort } from "./aiTransport.ts";
import {
  AudioBufferSink,
  BlobSource,
  Input,
  MP4,
  QTFF,
} from "mediabunny";
import {
  AUDIO_SAMPLE_RATE,
  AUDIO_SEGMENT_SECONDS,
  type DecodedRecording,
} from "./audioImport";

function monoChannel(buffer: AudioBuffer) {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < data.length; index++)
      mono[index] += data[index] / buffer.numberOfChannels;
  }
  return mono;
}

function encodePcm16Wav(samples: Int16Array) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++)
      bytes[offset + index] = value.charCodeAt(index);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, AUDIO_SAMPLE_RATE, true);
  view.setUint32(28, AUDIO_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let index = 0; index < samples.length; index++)
    view.setInt16(44 + index * 2, samples[index], true);
  return bytes;
}

function segmentIndex(
  startSeconds: number,
  endSeconds: number,
  duration: number,
) {
  const index = Math.floor(startSeconds / AUDIO_SEGMENT_SECONDS + 0.000001);
  const expectedStart = index * AUDIO_SEGMENT_SECONDS;
  const expectedEnd = Math.min(
    duration,
    expectedStart + AUDIO_SEGMENT_SECONDS,
  );
  if (
    Math.abs(expectedStart - startSeconds) > 0.01 ||
    Math.abs(expectedEnd - endSeconds) > 0.01
  )
    return -1;
  return index;
}

export async function extractMovieAudio(
  file: File,
  signal: AbortSignal,
): Promise<DecodedRecording> {
  const input = new Input({
    formats: [QTFF, MP4],
    source: new BlobSource(file),
  });
  try {
    const tracks = await input.getTracks();
    checkAbort(signal);
    const track = tracks.find((item) => item.isAudioTrack());
    if (!track) throw Error("这段录屏没有音轨，请检查录制设置后重试。");

    const sourceDuration = await input.computeDuration([track]);
    checkAbort(signal);
    if (!Number.isFinite(sourceDuration) || sourceDuration <= 0)
      throw Error("录屏没有可转录的声音。");

    return {
      duration: sourceDuration,
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfChannels: 1,
      async segmentWav(startSeconds, endSeconds) {
        const index = segmentIndex(
          startSeconds,
          endSeconds,
          sourceDuration,
        );
        if (index < 0) return null;
        return decodeMovieRange(file, signal, startSeconds, endSeconds);
      },
    };
  } finally {
    input.dispose();
  }
}

async function decodeMovieRange(
  file: File,
  signal: AbortSignal,
  startSeconds: number,
  endSeconds: number,
) {
  const input = new Input({
    formats: [QTFF, MP4],
    source: new BlobSource(file),
  });
  try {
    const tracks = await input.getTracks();
    checkAbort(signal);
    const track = tracks.find((item) => item.isAudioTrack());
    if (!track) throw Error("这段录屏没有音轨，请检查录制设置后重试。");

    const startFrame = Math.round(startSeconds * AUDIO_SAMPLE_RATE);
    const endFrame = Math.round(endSeconds * AUDIO_SAMPLE_RATE);
    const samples = new Int16Array(Math.max(0, endFrame - startFrame));
    let writtenFrames = 0;
    const sink = new AudioBufferSink(track);

    for await (const wrapped of sink.buffers(
      Math.max(0, startSeconds - 2),
      endSeconds,
    )) {
      checkAbort(signal);
      const buffer = wrapped.buffer;
      if (!buffer.length) continue;
      const mono = monoChannel(buffer);
      const bufferStartFrame = Math.round(
        wrapped.timestamp * AUDIO_SAMPLE_RATE,
      );
      const bufferEndFrame = Math.round(
        (wrapped.timestamp + wrapped.duration) * AUDIO_SAMPLE_RATE,
      );
      const fromFrame = Math.max(
        bufferStartFrame,
        startFrame + writtenFrames,
      );
      const toFrame = Math.min(bufferEndFrame, endFrame);
      if (toFrame <= fromFrame) continue;
      for (let frame = fromFrame; frame < toFrame; frame++) {
        const position = Math.min(
          mono.length - 1,
          Math.max(
            0,
            (frame / AUDIO_SAMPLE_RATE - wrapped.timestamp) *
              buffer.sampleRate,
          ),
        );
        const left = Math.min(
          mono.length - 1,
          Math.max(0, Math.floor(position)),
        );
        const right = Math.min(mono.length - 1, left + 1);
        const ratio = Math.max(0, position - left);
        const sample =
          (mono[left] || 0) * (1 - ratio) + (mono[right] || 0) * ratio;
        samples[frame - startFrame] = Math.round(
          Math.max(-1, Math.min(1, sample)) * 0x7fff,
        );
      }
      writtenFrames = Math.max(writtenFrames, toFrame - startFrame);
    }

    return encodePcm16Wav(samples.subarray(0, writtenFrames));
  } finally {
    input.dispose();
  }
}
