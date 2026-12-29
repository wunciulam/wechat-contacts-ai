export type AiProviderId = "deepseek" | "minimax";
export type MiniMaxRegion = "global" | "cn";

export const DEEPSEEK_DEFAULT_MODEL = "deepseek-flash";
export const MINIMAX_DEFAULT_MODEL = "MiniMax-M3.1-Flash";
export const DEEPSEEK_MODELS = [
  DEEPSEEK_DEFAULT_MODEL,
  "deepseek-v4-pro",
] as const;
export const MINIMAX_MODELS = [
  MINIMAX_DEFAULT_MODEL,
  "MiniMax-M3",
] as const;

export type AiProviderInfo = {
  id: AiProviderId;
  label: string;
  configured: boolean;
  model: string;
  region: MiniMaxRegion | null;
};

export type ResolvedAiProvider = AiProviderInfo & {
  key: string;
};

export type AiRequestConfig = {
  provider: AiProviderId;
  apiKey?: string;
  model?: string;
  region?: MiniMaxRegion;
};

const PROVIDER_ORDER: AiProviderId[] = ["minimax", "deepseek"];

export function isAiProvider(value: unknown): value is AiProviderId {
  return value === "deepseek" || value === "minimax";
}

export function isMiniMaxRegion(value: unknown): value is MiniMaxRegion {
  return value === "global" || value === "cn";
}

export function isAiProviderModel(
  provider: AiProviderId,
  value: unknown,
): value is string {
  return provider === "deepseek"
    ? DEEPSEEK_MODELS.includes(value as (typeof DEEPSEEK_MODELS)[number])
    : MINIMAX_MODELS.includes(value as (typeof MINIMAX_MODELS)[number]);
}

function aiKeyIsValid(value: string) {
  return value.length >= 12 && value.length <= 512 && !/\s/.test(value);
}

export function minimaxBaseUrl(region: MiniMaxRegion) {
  return region === "cn"
    ? "https://api.minimaxi.com/v1"
    : "https://api.minimax.io/v1";
}

export function minimaxSpeechUrl(region: MiniMaxRegion) {
  return minimaxBaseUrl(region) + "/speech_to_text";
}

function providerModel(
  env: Record<string, string | undefined>,
  provider: AiProviderId,
) {
  if (provider === "deepseek") {
    const model = env.DEEPSEEK_MODEL || DEEPSEEK_DEFAULT_MODEL;
    return DEEPSEEK_MODELS.includes(
      model as (typeof DEEPSEEK_MODELS)[number],
    )
      ? model
      : DEEPSEEK_DEFAULT_MODEL;
  }
  const model = env.MINIMAX_MODEL || MINIMAX_DEFAULT_MODEL;
  return MINIMAX_MODELS.includes(model as (typeof MINIMAX_MODELS)[number])
    ? model
    : MINIMAX_DEFAULT_MODEL;
}

function providerRegion(
  env: Record<string, string | undefined>,
): MiniMaxRegion {
  return isMiniMaxRegion(env.MINIMAX_REGION) ? env.MINIMAX_REGION : "global";
}

export function aiRequestEnv(
  env: Record<string, string | undefined>,
  value: unknown,
) {
  if (value == null) return env;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("AI 配置格式有误，请重新保存。");
  const config = value as Partial<AiRequestConfig>;
  if (!isAiProvider(config.provider))
    throw Error("AI 提供商无效，请重新选择。");
  const provider = config.provider;
  const model =
    config.model === undefined ? providerModel(env, provider) : config.model;
  if (!isAiProviderModel(provider, model))
    throw Error("AI 模型无效，请重新选择。");
  const apiKey =
    config.apiKey === undefined || config.apiKey === ""
      ? ""
      : typeof config.apiKey === "string"
        ? config.apiKey.trim()
        : "";
  if (config.apiKey !== undefined && config.apiKey !== "" && !aiKeyIsValid(apiKey))
    throw Error("AI Key 格式无效，请重新填写。");
  const region =
    provider === "minimax"
      ? apiKey
        ? isMiniMaxRegion(config.region) ? config.region : "global"
        : providerRegion(env)
      : undefined;
  return {
    ...env,
    AI_PROVIDER: provider,
    ...(provider === "deepseek"
      ? { DEEPSEEK_MODEL: model }
      : { MINIMAX_MODEL: model, MINIMAX_REGION: region }),
    ...(apiKey
      ? provider === "deepseek"
        ? { DEEPSEEK_API_KEY: apiKey }
        : { MINIMAX_API_KEY: apiKey }
      : {}),
  };
}

export function aiProviderInfo(
  env: Record<string, string | undefined>,
): AiProviderInfo[] {
  return PROVIDER_ORDER.map((id) =>
    id === "deepseek"
      ? {
          id,
          label: "DeepSeek",
          configured: Boolean(env.DEEPSEEK_API_KEY),
          model: providerModel(env, id),
          region: null,
        }
      : {
          id,
          label: "MiniMax 订阅",
          configured: Boolean(env.MINIMAX_API_KEY),
          model: providerModel(env, id),
          region: providerRegion(env),
        },
  );
}

export function aiStatus(env: Record<string, string | undefined>) {
  const providers = aiProviderInfo(env);
  const requested = isAiProvider(env.AI_PROVIDER)
    ? env.AI_PROVIDER
    : undefined;
  const provider =
    providers.find((item) => item.id === requested && item.configured) ||
    providers.find((item) => item.configured) ||
    providers[0];
  return {
    configured: provider.configured,
    model: provider.model,
    provider: provider.id,
    providers,
  };
}

export function resolveAiProvider(
  env: Record<string, string | undefined>,
  requested?: unknown,
): ResolvedAiProvider {
  const providers = aiProviderInfo(env);
  const available = providers.filter((item) => item.configured);
  if (!available.length)
    throw Error("尚未配置 AI Key，请先打开 AI 设置。");
  const requestedProvider = isAiProvider(requested) ? requested : undefined;
  const environmentProvider = isAiProvider(env.AI_PROVIDER)
    ? env.AI_PROVIDER
    : undefined;
  const chosen =
    (requestedProvider &&
      available.find((item) => item.id === requestedProvider)) ||
    (environmentProvider &&
      available.find((item) => item.id === environmentProvider)) ||
    available[0];
  const key =
    chosen.id === "deepseek"
      ? env.DEEPSEEK_API_KEY || ""
      : env.MINIMAX_API_KEY || "";
  return { ...chosen, key };
}

function providerError(
  provider: AiProviderId,
  status: number,
  action: "文本" | "图片" | "录音",
) {
  const label = provider === "minimax" ? "MiniMax" : "DeepSeek";
  if (status === 401)
    return Error(
      provider === "minimax"
        ? "MiniMax Key 无效或接口地区不匹配，请检查 AI 设置。"
        : "DeepSeek Key 无效，请检查 AI 设置。",
    );
  if (status === 402)
    return Error(`${label} 额度不足，请检查订阅或余额。`);
  if (status === 413) return Error(`${label} 请求内容过大。`);
  if (status === 429) return Error(`${label} 请求较多，请稍后重试。`);
  if (status === 503 || status === 504)
    return Error(`${label} 服务繁忙，请稍后重试。`);
  return Error(`${label} ${action}处理失败，请稍后重试。`);
}

function jsonObjectText(text: string) {
  const start = text.indexOf("{");
  if (start < 0) return "";
  let depth = 0,
    inString = false,
    escaped = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0)
      return text.slice(start, index + 1);
  }
  return "";
}

function repairJsonText(text: string) {
  let repaired = "",
    inString = false,
    escaped = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index],
      code = char.charCodeAt(0);
    if (inString && code < 0x20) {
      if (char === "\n") repaired += "\\n";
      else if (char === "\r") {
        repaired += "\\r";
        if (text[index + 1] === "\n") index++;
      } else if (char === "\t") repaired += "\\t";
      else repaired += `\\u${code.toString(16).padStart(4, "0")}`;
      continue;
    }
    repaired += char;
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
  }

  let withoutTrailingCommas = "",
    commaInString = false,
    commaEscaped = false;
  for (let index = 0; index < repaired.length; index++) {
    const char = repaired[index];
    if (commaInString) {
      withoutTrailingCommas += char;
      if (commaEscaped) commaEscaped = false;
      else if (char === "\\") commaEscaped = true;
      else if (char === '"') commaInString = false;
      continue;
    }
    if (char === '"') {
      commaInString = true;
      withoutTrailingCommas += char;
      continue;
    }
    if (char === ",") {
      let next = index + 1;
      while (next < repaired.length && /\s/.test(repaired[next])) next++;
      if (repaired[next] === "}" || repaired[next] === "]") continue;
    }
    withoutTrailingCommas += char;
  }
  return withoutTrailingCommas;
}

export function parseAiJson(value: unknown) {
  if (typeof value !== "string") throw Error("AI 返回格式不完整，请重试。");
  const text = value
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const object = jsonObjectText(text),
    candidates = object && object !== text ? [text, object] : [text];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {}
    try {
      return JSON.parse(repairJsonText(candidate));
    } catch {}
  }
  throw Error("分析格式有误，请重试。");
}

async function aiChat(
  provider: ResolvedAiProvider,
  system: string,
  content: unknown,
  options: {
    maxTokens: number;
    action: "文本" | "图片" | "录音";
    signal?: AbortSignal;
  },
) {
  const miniMax = provider.id === "minimax";
  const body = miniMax
    ? {
        model: provider.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        max_completion_tokens: options.maxTokens,
        reasoning_split: true,
        ...(provider.model === "MiniMax-M3"
          ? { thinking: { type: "disabled" } }
          : {
              thinking: { type: "adaptive" },
              reasoning_effort: "low",
            }),
      }
    : {
        model: provider.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        response_format: { type: "json_object" },
        thinking: { type: "disabled" },
        max_tokens: options.maxTokens,
      };
  const timeout = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(120000)])
    : AbortSignal.timeout(120000);
  let response: Response;
  try {
    response = await fetch(
      miniMax
        ? minimaxBaseUrl(provider.region || "global") + "/chat/completions"
        : "https://api.deepseek.com/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${provider.key}`,
        },
        body: JSON.stringify(body),
        signal: timeout,
      },
    );
  } catch {
    throw Error("连接超时或网络不可用，请重试。");
  }
  if (!response.ok)
    throw providerError(provider.id, response.status, options.action);
  const data: any = await response.json().catch(() => null);
  const choice = data?.choices?.[0];
  if (
    data?.base_resp?.status_code &&
    data.base_resp.status_code !== 0
  )
    throw Error(`${provider.label} 请求失败，请检查配置后重试。`);
  if (
    !choice ||
    choice.finish_reason !== "stop" ||
    typeof choice.message?.content !== "string"
  )
    throw Error(
      options.action === "文本"
        ? "分析结果未完整返回，请重试。"
        : `${options.action}结果未完整返回，请重试。`,
    );
  return choice.message.content;
}

export async function askAiJson(
  env: Record<string, string | undefined>,
  requestedProvider: unknown,
  system: string,
  content: unknown,
  options: {
    maxTokens?: number;
    action?: "文本" | "图片" | "录音";
    signal?: AbortSignal;
  } = {},
) {
  const provider = resolveAiProvider(env, requestedProvider);
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await aiChat(
      provider,
      attempt === 0
        ? system
        : system +
            "\n上一次输出不是有效 JSON。请只输出严格有效的 JSON 对象，字符串内的换行必须转义，不得添加解释或 Markdown。",
      content,
      {
        maxTokens: options.maxTokens || 4000,
        action: options.action || "文本",
        signal: options.signal,
      },
    );
    try {
      return parseAiJson(text);
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
  throw Error("分析格式有误，请重试。");
}

export async function askAiText(
  apiKey: string,
  provider: AiProviderId,
  model: string,
  region: MiniMaxRegion,
  system: string,
  content: unknown,
  maxTokens = 512,
) {
  const resolved: ResolvedAiProvider = {
    id: provider,
    label: provider === "minimax" ? "MiniMax 订阅" : "DeepSeek",
    configured: true,
    model,
    region: provider === "minimax" ? region : null,
    key: apiKey,
  };
  return aiChat(resolved, system, content, {
    maxTokens,
    action: provider === "minimax" ? "文本" : "文本",
  });
}
