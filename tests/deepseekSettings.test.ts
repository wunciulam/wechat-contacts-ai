import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAiSettings,
  testAiConnection,
  testDeepseekConnection,
} from "../server/aiSettings.ts";
import { aiRequestEnv } from "../server/aiProvider.ts";

const ok = () =>
  new Response(
    JSON.stringify({
      choices: [
        {
          finish_reason: "stop",
          message: { content: '{"connected":true}' },
        },
      ],
      base_resp: { status_code: 0 },
    }),
  );

test("DeepSeek and MiniMax keys switch independently, survive reload and never enter public status", async () => {
  const dir = mkdtempSync(join(tmpdir(), "insurance-ai-")),
    file = join(dir, "settings.local"),
    sent: any[] = [];
  const deepseekKey = "fixture-deepseek-not-real";
  const minimaxKey = "fixture-minimax-not-real";
  try {
    const settings = createAiSettings({}, file, async (url, init) => {
      sent.push({ url: String(url), init });
      return ok();
    });
    assert.equal(settings.status().configured, false);
    assert.equal(settings.status().provider, "minimax");

    await assert.rejects(
      settings.update({
        action: "save",
        provider: "deepseek",
        apiKey: deepseekKey,
        model: "deepseek-flash",
      }),
      /先测试/,
    );
    await settings.update({
      action: "test",
      provider: "deepseek",
      apiKey: deepseekKey,
      model: "deepseek-flash",
    });
    await settings.update({
      action: "save",
      provider: "deepseek",
      apiKey: deepseekKey,
      model: "deepseek-flash",
    });
    assert.equal(settings.status().provider, "deepseek");

    await settings.update({
      action: "test",
      provider: "minimax",
      apiKey: minimaxKey,
      model: "MiniMax-M3.1-Flash",
      region: "cn",
    });
    await settings.update({
      action: "save",
      provider: "minimax",
      apiKey: minimaxKey,
      model: "MiniMax-M3.1-Flash",
      region: "cn",
    });
    const status = settings.status();
    assert.equal(status.provider, "minimax");
    assert.equal(
      status.providers.find((item) => item.id === "minimax")?.configured,
      true,
    );
    assert.equal(
      status.providers.find((item) => item.id === "deepseek")?.configured,
      true,
    );
    assert.ok(!JSON.stringify(status).includes(deepseekKey));
    assert.ok(!JSON.stringify(status).includes(minimaxKey));
    assert.equal(statSync(file).mode & 0o777, 0o600);
    const stored = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(stored.deepseek.key, deepseekKey);
    assert.equal(stored.minimax.key, minimaxKey);
    assert.equal(stored.minimax.region, "cn");

    const deepseekRequest = sent.find((item) =>
      item.url.includes("api.deepseek.com"),
    );
    assert.equal(
      JSON.parse(String(deepseekRequest.init.body)).response_format.type,
      "json_object",
    );
    const minimaxRequest = sent.find((item) =>
      item.url.includes("api.minimaxi.com"),
    );
    const minimaxBody = JSON.parse(String(minimaxRequest.init.body));
    assert.equal(minimaxBody.model, "MiniMax-M3.1-Flash");
    assert.equal(minimaxBody.reasoning_effort, "low");
    assert.equal(minimaxBody.thinking.type, "adaptive");

    const loaded = createAiSettings({}, file, async () => ok());
    assert.equal(loaded.effective().MINIMAX_API_KEY, minimaxKey);
    assert.equal(loaded.effective().DEEPSEEK_API_KEY, deepseekKey);
    assert.equal(loaded.effective().AI_PROVIDER, "minimax");
    await loaded.update({
      action: "test",
      provider: "deepseek",
      apiKey: "",
      model: "deepseek-v4-pro",
    });
    await loaded.update({
      action: "save",
      provider: "deepseek",
      apiKey: "",
      model: "deepseek-v4-pro",
    });
    assert.equal(loaded.effective().AI_PROVIDER, "deepseek");
    assert.equal(loaded.effective().DEEPSEEK_API_KEY, deepseekKey);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("legacy DeepSeek settings still load and bad keys do not count as a successful test", async () => {
  const dir = mkdtempSync(join(tmpdir(), "insurance-ai-legacy-")),
    file = join(dir, "settings.local");
  try {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(
      file,
      JSON.stringify({
        key: "legacy-fixture-not-real",
        model: "deepseek-flash",
      }),
      { mode: 0o600 },
    );
    const settings = createAiSettings({}, file, async () => ok());
    assert.equal(settings.effective().DEEPSEEK_API_KEY, "legacy-fixture-not-real");
    assert.equal(settings.effective().AI_PROVIDER, "minimax");
    assert.equal(settings.status().provider, "deepseek");
    await assert.rejects(
      createAiSettings({}, file, async () => ok()).update({
        action: "test",
        provider: "minimax",
        apiKey: "short",
        model: "MiniMax-M3.1-Flash",
        region: "global",
      }),
      /有效/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("provider errors do not expose credentials or count as a successful test", async () => {
  await assert.rejects(
    testDeepseekConnection("short", "deepseek-flash", async () => ok()),
    /有效/,
  );
  for (const [code, msg] of [
    [401, "无效"],
    [402, "余额不足"],
    [429, "较多"],
    [500, "暂不可用"],
  ] as const)
    await assert.rejects(
      testDeepseekConnection(
        "fixture-sensitive-value",
        "deepseek-flash",
        async () =>
          new Response("provider leaked raw credentials", { status: code }),
      ),
      new RegExp(msg),
    );
  await assert.rejects(
    testDeepseekConnection(
      "fixture-sensitive-value",
      "deepseek-flash",
      async () => {
        throw Error("raw secret");
      },
    ),
    /网络不可用/,
  );
  await assert.rejects(
    testDeepseekConnection(
      "fixture-sensitive-value",
      "deepseek-flash",
      async () => new Response("{}"),
    ),
    /格式/,
  );
});

test("a visitor can test a private request key without persisting it on the server", async () => {
  let request: { url: string; authorization: string; body: any } | null = null;
  await testAiConnection(
    {
      provider: "minimax",
      apiKey: "visitor-fixture-key",
      model: "MiniMax-M3.1-Flash",
      region: "cn",
    },
    {},
    async (url, init) => {
      request = {
        url: String(url),
        authorization: String((init?.headers as any)?.Authorization),
        body: JSON.parse(String(init?.body)),
      };
      return ok();
    },
  );
  assert.equal(
    request?.url,
    "https://api.minimaxi.com/v1/chat/completions",
  );
  assert.equal(request?.authorization, "Bearer visitor-fixture-key");
  assert.equal(request?.body.model, "MiniMax-M3.1-Flash");
  assert.ok(
    !JSON.stringify(request?.body).includes("visitor-fixture-key"),
  );
});

test("request-scoped AI configuration overrides server defaults without mutation", () => {
  const server = {
    DEEPSEEK_API_KEY: "server-deepseek-fixture",
    MINIMAX_API_KEY: "server-minimax-fixture",
    AI_PROVIDER: "deepseek",
  };
  const effective = aiRequestEnv(server, {
    provider: "minimax",
    apiKey: "visitor-minimax-fixture",
    model: "MiniMax-M3",
    region: "cn",
  });
  assert.equal(effective.AI_PROVIDER, "minimax");
  assert.equal(effective.MINIMAX_API_KEY, "visitor-minimax-fixture");
  assert.equal(effective.MINIMAX_MODEL, "MiniMax-M3");
  assert.equal(effective.MINIMAX_REGION, "cn");
  assert.equal(server.MINIMAX_API_KEY, "server-minimax-fixture");
  assert.equal(server.AI_PROVIDER, "deepseek");
  assert.throws(
    () =>
      aiRequestEnv(server, {
        provider: "minimax",
        apiKey: "short",
        model: "MiniMax-M3",
        region: "cn",
      }),
    /Key 格式/,
  );
});

test("failed replacement keeps the prior key and disk failures are reported", async () => {
  const dir = mkdtempSync(join(tmpdir(), "insurance-ai-save-")),
    file = join(dir, "config.local");
  let failing = false;
  try {
    const settings = createAiSettings(
      { DEEPSEEK_API_KEY: "existing-fixture-value" },
      file,
      async () => {
        if (failing) return new Response("", { status: 401 });
        return ok();
      },
    );
    await settings.update({
      action: "test",
      provider: "deepseek",
      apiKey: "replacement-fixture",
      model: "deepseek-flash",
    });
    failing = true;
    await assert.rejects(
      settings.update({
        action: "test",
        provider: "deepseek",
        apiKey: "other-fixture-value",
        model: "deepseek-flash",
      }),
    );
    assert.equal(settings.effective().DEEPSEEK_API_KEY, "existing-fixture-value");
    failing = false;
    await settings.update({
      action: "test",
      provider: "deepseek",
      apiKey: "replacement-fixture",
      model: "deepseek-flash",
    });
    rmSync(dir, { recursive: true });
    await assert.rejects(
      settings.update({
        action: "save",
        provider: "deepseek",
        apiKey: "replacement-fixture",
        model: "deepseek-flash",
      }),
      /未能保存/,
    );
    assert.equal(settings.effective().DEEPSEEK_API_KEY, "existing-fixture-value");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a cached global device cannot send the deployment's China key to the wrong region", async () => {
  const deployment = {MINIMAX_REGION:"cn", MINIMAX_API_KEY:"fixture-cn-deployment-key"};
  const cached = {provider:"minimax",model:"MiniMax-M3.1-Flash",region:"global"};
  assert.equal(aiRequestEnv(deployment,cached).MINIMAX_REGION,"cn");
  assert.equal(aiRequestEnv(deployment,{...cached,apiKey:"fixture-global-device-key"}).MINIMAX_REGION,"global");
  await testAiConnection(cached,deployment,async (url) => {
    assert.equal(new URL(String(url)).hostname,"api.minimaxi.com");
    return ok();
  });
});
