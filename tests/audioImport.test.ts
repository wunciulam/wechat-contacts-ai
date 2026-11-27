import test from "node:test";
import assert from "node:assert/strict";
import {
  encodePcmWavSegment,
  formatRecordingDuration,
  recordingDateFromName,
  recordingSegmentPlan,
} from "../services/audioImport.ts";

test("recording dates come only from explicit filename dates", () => {
  assert.equal(
    recordingDateFromName("2026-11-20 陈女士电话录音.m4a"),
    "2026-11-20",
  );
  assert.equal(recordingDateFromName("通话_20261120_0930.wav"), "2026-11-20");
  assert.equal(recordingDateFromName("2026年3月7日线下沟通.ogg"), "2026-03-07");
  assert.equal(recordingDateFromName("陈女士录音.m4a"), "");
  assert.equal(recordingDateFromName("13820261120录音.m4a"), "");
  assert.equal(recordingDateFromName("2026-02-31 错误日期.wav"), "");
});

test("long recordings split without omitting the final partial segment", () => {
  assert.deepEqual(
    recordingSegmentPlan(125).map((part) => [part.index, part.start, part.end]),
    [
      [1, 0, 60],
      [2, 60, 120],
      [3, 120, 125],
    ],
  );
  assert.equal(formatRecordingDuration(125), "2:05");
  assert.equal(formatRecordingDuration(3661), "1:01:01");
});

test("browser conversion emits a standard 16 kHz mono 16-bit PCM WAV", () => {
  const samples = new Float32Array(8000);
  samples[0] = 0.25;
  samples[1] = -0.25;
  const wav = encodePcmWavSegment(
    {
      duration: 1,
      sampleRate: 8000,
      numberOfChannels: 1,
      getChannelData: () => samples,
    },
    0,
    1,
  );
  const view = new DataView(wav.buffer);
  assert.equal(Buffer.from(wav.subarray(0, 4)).toString(), "RIFF");
  assert.equal(Buffer.from(wav.subarray(8, 12)).toString(), "WAVE");
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 16000 * 2);
  assert.equal(view.getInt16(44, true), 8192);
  assert.equal(view.getInt16(48, true), -8192);
});
