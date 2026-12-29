import {
  chmodSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import {
  DEEPSEEK_DEFAULT_MODEL,
  DEEPSEEK_MODELS,
  MINIMAX_DEFAULT_MODEL,
  MINIMAX_MODELS,
  aiStatus,
  askAiText,
  isAiProvider,
  isAiProviderModel,
  isMiniMaxRegion,
  minimaxBaseUrl,
  parseAiJson,
  resolveAiProvider,
  type AiProviderId,
  type MiniMaxRegion,
} from "./aiProvider.ts";

type StoredSettings = {
  provider: AiProviderId;
  deepseek: { key: string; model: string };
  minimax: {
    key: string;
    model: string;
    region: MiniMaxRegion;
  };
};

function keyIsValid(key: string) {
  return key.length >= 12 && key.length <= 512 && !/\s/.test(key);
}

function validKey(key: unknown): key is string {
  return typeof key === "string" && keyIsValid(key);
}

function initialSettings(
  env: Record<string, string>,
  value: unknown,
): StoredSettings {
  const legacy = value as any;
  const deepseek = {
    key:
      typeof legacy?.deepseek?.key === "string"
        ? legacy.deepseek.key
        : typeof legacy?.key === "string"
          ? legacy.key
          : env.DEEPSEEK_API_KEY || "",
    model: DEEPSEEK_MODELS.includes(legacy?.deepseek?.model)
      ? legacy.deepseek.model
      : DEEPSEEK_MODELS.includes(legacy?.model)
        ? legacy.model
        : env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL,
  };
  const minimax = {
    key:
      typeof legacy?.minimax?.key === "string"
        ? legacy.minimax.key
        : env.MINIMAX_API_KEY || "",
    model: MINIMAX_MODELS.includes(legacy?.minimax?.model)
      ? legacy.minimax.model
      : env.MINIMAX_MODEL || MINIMAX_DEFAULT_MODEL,
  };
  const region = isMiniMaxRegion(legacy?.minimax?.region)
    ? legacy.minimax.region
    : isMiniMaxRegion(env.MINIMAX_REGION)
      ? env.MINIMAX_REGION
      : "global";
  const provider = isAiProvider(legacy?.provider)
    ? legacy.provider
    : isAiProvider(env.AI_PROVIDER)
      ? env.AI_PROVIDER
      : "minimax";
  return { provider, deepseek, minimax: { ...minimax, region } };
}

async function testConnection(
  key: string,
  provider: AiProviderId,
  model: string,
  region: MiniMaxRegion,
  fetcher: typeof fetch,
) {
  if (!validKey(key))
    throw Error(
      provider === "minimax"
        ? "请填写有效的 MiniMax 订阅 Key。"
        : "请填写有效的 DeepSeek API Key。",
    );
  if (provider === "deepseek") {
    let response: Response;
    try {
      response = await fetcher("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "user", content: '请返回 JSON：{"connected":true}' },
          ],
          response_format: { type: "json_object" },
          thinking: { type: "disabled" },
          max_tokens: 64,
        }),
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw Error("连接超时或网络不可用，请重试。");
    }
    if (!response.ok) {
      if (response.status === 401)
        throw Error("API Key 无效，请检查后重试。");
      if (response.status === 402)
        throw Error("DeepSeek 余额不足，请充值后重试。");
      if (response.status === 429)
        throw Error("DeepSeek 请求较多，请稍后重试。");
      throw Error("DeepSeek 暂不可用，请检查模型权限或稍后重试。");
    }
    try {
      const choice = (await response.json()).choices?.[0];
      if (
        choice?.finish_reason !== "stop" ||
        parseAiJson(choice?.message?.content)?.connected !== true
      )
        throw Error();
    } catch {
      throw Error("连接返回格式不完整，请重新测试。");
    }
    return;
  }

  let response: Response;
  try {
    response = await fetcher(
      minimaxBaseUrl(region) + "/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "user",
              content: '只返回 JSON：{"connected":true}',
            },
          ],
          max_completion_tokens: 1024,
          reasoning_split: true,
          ...(model === "MiniMax-M3"
            ? { thinking: { type: "disabled" } }
            : {
                thinking: { type: "adaptive" },
                reasoning_effort: "low",
              }),
        }),
        signal: AbortSignal.timeout(30000),
      },
    );
  } catch {
    throw Error("连接超时或网络不可用，请重试。");
  }
  if (!response.ok) {
    if (response.status === 401)
      throw Error("MiniMax Key 无效或接口地区不匹配，请检查后重试。");
    if (response.status === 402)
      throw Error("MiniMax 订阅额度不足，请检查套餐或积分。");
    if (response.status === 429)
      throw Error("MiniMax 请求较多，请稍后重试。");
    throw Error("MiniMax 暂不可用，请检查模型权限或稍后重试。");
  }
  try {
    const data: any = await response.json();
    const choice = data?.choices?.[0];
    if (
      data?.base_resp?.status_code ||
      choice?.finish_reason !== "stop" ||
      parseAiJson(choice?.message?.content)?.connected !== true
    )
      throw Error();
  } catch {
    throw Error("连接返回格式不完整，请重新测试。");
  }
}

export async function testAiConnection(
  input: any,
  env: Record<string, string | undefined>,
  fetcher: typeof fetch = fetch,
) {
  if (!isAiProvider(input?.provider))
    throw Error("AI 提供商无效，请重新选择。");
  if (!isAiProviderModel(input.provider, input?.model))
    throw Error("AI 模型无效，请重新选择。");
  const provider = input.provider as AiProviderId;
  const requestedKey =
    typeof input?.apiKey === "string" ? input.apiKey.trim() : "";
  const requestedRegion = requestedKey ? input.region : env.MINIMAX_REGION;
  const region = provider === "minimax" && isMiniMaxRegion(requestedRegion) ? requestedRegion : "global";
  const fallbackKey =
    provider === "deepseek"
      ? env.DEEPSEEK_API_KEY || ""
      : env.MINIMAX_API_KEY || "";
  const apiKey = requestedKey || fallbackKey;
  if (!apiKey)
    throw Error("尚未配置 AI Key，请先填写并测试。");
  await testConnection(apiKey, provider, input.model, region, fetcher);
  return { tested: true };
}

export function createAiSettings(
  env: Record<string, string>,
  file = ".deepseek-settings.local",
  fetcher: typeof fetch = fetch,
) {
  let settings: StoredSettings;
  try {
    settings = initialSettings(
      env,
      JSON.parse(readFileSync(file, "utf8")),
    );
    chmodSync(file, 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      throw Error("本地 AI 配置无法读取，请检查配置文件。");
    settings = initialSettings(env, {});
  }
  let verified = { digest: "", at: 0 };
  let calls: number[] = [];
  const effective = () => ({
    ...env,
    AI_PROVIDER: settings.provider,
    DEEPSEEK_API_KEY: settings.deepseek.key,
    DEEPSEEK_MODEL: settings.deepseek.model,
    MINIMAX_API_KEY: settings.minimax.key,
    MINIMAX_MODEL: settings.minimax.model,
    MINIMAX_REGION: settings.minimax.region,
  });
  const status = () => ({ ...aiStatus(effective()), editable: true });
  async function update(input: any) {
    if (
      !input ||
      !["test", "save"].includes(input.action) ||
      !isAiProvider(input.provider) ||
      typeof input.apiKey !== "string" ||
      input.apiKey.length > 512 ||
      typeof input.model !== "string"
    )
      throw Error("配置格式有误，请重新填写。");
    const provider = input.provider as AiProviderId;
    const region = isMiniMaxRegion(input.region)
      ? input.region
      : settings.minimax.region;
    const current =
      provider === "deepseek" ? settings.deepseek : settings.minimax;
    if (
      !(provider === "deepseek"
        ? DEEPSEEK_MODELS.includes(input.model)
        : MINIMAX_MODELS.includes(input.model))
    )
      throw Error("配置格式有误，请重新填写模型。");
    const key = input.apiKey.trim() || current.key;
    if (!validKey(key)) throw Error("请填写有效的 AI Key。");
    const digest = createHash("sha256")
      .update([provider, key, input.model, region].join("\0"))
      .digest("hex");
    if (input.action === "test") {
      verified = { digest: "", at: 0 };
      calls = calls.filter((time) => Date.now() - time < 60000);
      if (calls.length >= 10) throw Error("测试较频繁，请稍后重试。");
      calls.push(Date.now());
      await testConnection(key, provider, input.model, region, fetcher);
      verified = { digest, at: Date.now() };
      return { tested: true };
    }
    if (verified.digest !== digest || Date.now() - verified.at > 300000)
      throw Error("请先测试当前配置，再保存。");
    const next: StoredSettings =
      provider === "deepseek"
        ? {
            ...settings,
            provider,
            deepseek: { key, model: input.model },
          }
        : {
            ...settings,
            provider,
            minimax: { key, model: input.model, region },
          };
    const tmp = file + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(tmp, JSON.stringify(next), {
        mode: 0o600,
        flag: "wx",
      });
      renameSync(tmp, file);
    } catch {
      try {
        unlinkSync(tmp);
      } catch {}
      throw Error("配置未能保存，请重试。");
    }
    settings = next;
    verified = { digest: "", at: 0 };
    return status();
  }
  return { effective, status, update };
}

export async function testDeepseekConnection(
  key: string,
  model: string,
  fetcher: typeof fetch = fetch,
) {
  await testConnection(key, "deepseek", model, "global", fetcher);
}

export const createDeepseekSettings = createAiSettings;
