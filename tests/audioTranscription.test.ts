import test from "node:test";
import assert from "node:assert/strict";
import { encodePcmWavSegment } from "../services/audioImport.ts";
import { transcribeAudio } from "../server/audioTranscription.ts";

function wav(seconds = 1) {
  const frames = Math.round(seconds * 8000);
  return Buffer.from(
    encodePcmWavSegment(
      {
        duration: seconds,
        sampleRate: 8000,
        numberOfChannels: 1,
        getChannelData: () => new Float32Array(frames),
      },
      0,
      seconds,
    ),
  ).toString("base64");
}

test("audio segments are forwarded as a WAV file with the server-side key", async () => {
  const original = globalThis.fetch;
  let request: { url: string; auth: string; file: Blob } | null = null;
  globalThis.fetch = async (url, init) => {
    const form = init?.body as FormData;
    request = {
      url: String(url),
      auth: new Headers(init?.headers).get("Authorization") || "",
      file: form.get("file") as Blob,
    };
    return new Response(
      JSON.stringify({ text: "客户询问医疗保障，我请对方发来保障表。", duration_ms: 1000 }),
      { status: 200 },
    );
  };
  try {
    const result = await transcribeAudio(
      { audio: wav(), segmentIndex: 1, segmentCount: 2 },
      { DEEPSEEK_API_KEY: "fixture-key" },
    );
    assert.equal(result.text, "客户询问医疗保障，我请对方发来保障表。");
    assert.equal(result.durationMs, 1000);
    assert.equal(request?.url, "https://api.deepseek.com/v1/tools/asr");
    assert.equal(request?.auth, "Bearer fixture-key");
    assert.equal(request?.file.type, "audio/wav");
    assert.equal(request?.file.size, 44 + 16000 * 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("MiniMax subscription handles recording transcription and converts its duration", async () => {
  const original = globalThis.fetch;
  let request: { url: string; form: FormData } | null = null;
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), form: init?.body as FormData };
    return new Response(
      JSON.stringify({
        text: "客户询问医疗保障。",
        duration: 1.25,
      }),
      { status: 200 },
    );
  };
  try {
    const result = await transcribeAudio(
      {
        audio: wav(),
        aiConfig: {
          provider: "minimax",
          apiKey: "fixture-minimax",
          model: "MiniMax-M3.1-Flash",
          region: "cn",
        },
        segmentIndex: 1,
        segmentCount: 1,
      },
      {},
    );
    assert.equal(result.text, "客户询问医疗保障。");
    assert.equal(result.durationMs, 1250);
    assert.equal(
      request?.url,
      "https://api.minimaxi.com/v1/speech_to_text",
    );
    assert.equal(request?.form.get("model"), "asr-1.0");
    assert.equal(
      (request?.form.get("file") as Blob).type,
      "audio/wav",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("missing key, malformed audio and long segments fail without false success", async () => {
  await assert.rejects(
    transcribeAudio({ audio: wav() }, {}),
    /尚未配置/,
  );
  await assert.rejects(
    transcribeAudio({ audio: "not-base64" }, { DEEPSEEK_API_KEY: "fixture" }),
    /格式无效/,
  );
  await assert.rejects(
    transcribeAudio({ audio: wav(121) }, { DEEPSEEK_API_KEY: "fixture" }),
    /120 秒/,
  );
});

test("provider throttling and empty transcripts surface actionable failures", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("{}", { status: 429 });
    await assert.rejects(
      transcribeAudio({ audio: wav() }, { DEEPSEEK_API_KEY: "fixture" }),
      /请求较多/,
    );
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ text: "" }), { status: 200 });
    await assert.rejects(
      transcribeAudio({ audio: wav() }, { DEEPSEEK_API_KEY: "fixture" }),
      /没有识别到文字/,
    );
    globalThis.fetch = async () => new Response("{}", { status: 504 });
    await assert.rejects(
      transcribeAudio({ audio: wav() }, { DEEPSEEK_API_KEY: "fixture" }),
      /服务繁忙/,
    );
  } finally {
    globalThis.fetch = original;
  }
});
