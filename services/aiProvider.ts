export type AiProviderId = "deepseek" | "minimax";
export type MiniMaxRegion = "global" | "cn";

export const AI_PROVIDERS = [
  { id: "minimax", label: "MiniMax 订阅" },
  { id: "deepseek", label: "DeepSeek" },
] as const;
export const AI_MODELS: Record<
  AiProviderId,
  readonly { value: string; label: string }[]
> = {
  deepseek: [
    { value: "deepseek-flash", label: "DeepSeek Flash" },
    { value: "deepseek-v4-pro", label: "DeepSeek Pro" },
  ],
  minimax: [
    { value: "MiniMax-M3.1-Flash", label: "MiniMax M3.1 Flash" },
    { value: "MiniMax-M3", label: "MiniMax M3" },
  ],
};

export type AiDeviceProvider = {
  key: string;
  model: string;
  region: MiniMaxRegion;
};
export type AiDeviceSettings = {
  provider: AiProviderId;
  providers: Record<AiProviderId, AiDeviceProvider>;
};
export type AiRequestConfig = {
  provider: AiProviderId;
  apiKey?: string;
  model: string;
  region: MiniMaxRegion;
};

const STORAGE_KEY = "insurance.ai-settings.v1";
const LEGACY_PROVIDER_KEY = "insurance.ai-provider.v1";

function defaults(): AiDeviceSettings {
  return {
    provider: "minimax",
    providers: {
      deepseek: {
        key: "",
        model: "deepseek-flash",
        region: "global",
      },
      minimax: {
        key: "",
        model: "MiniMax-M3.1-Flash",
        region: "global",
      },
    },
  };
}

function provider(value: unknown): AiProviderId {
  return value === "deepseek" ? "deepseek" : "minimax";
}

function region(value: unknown): MiniMaxRegion {
  return value === "cn" ? "cn" : "global";
}

function model(id: AiProviderId, value: unknown) {
  return AI_MODELS[id].some((item) => item.value === value)
    ? String(value)
    : AI_MODELS[id][0].value;
}

function key(value: unknown) {
  if (typeof value !== "string") return "";
  const next = value.trim();
  return next.length >= 12 && next.length <= 512 && !/\s/.test(next)
    ? next
    : "";
}

export function loadAiDeviceSettings(): AiDeviceSettings {
  const fallback = defaults();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    const legacy =
      window.localStorage.getItem(LEGACY_PROVIDER_KEY) || parsed.provider;
    return {
      provider: provider(legacy),
      providers: {
        deepseek: {
          key: key(parsed?.providers?.deepseek?.key),
          model: model("deepseek", parsed?.providers?.deepseek?.model),
          region: "global",
        },
        minimax: {
          key: key(parsed?.providers?.minimax?.key),
          model: model("minimax", parsed?.providers?.minimax?.model),
          region: region(parsed?.providers?.minimax?.region),
        },
      },
    };
  } catch {
    return fallback;
  }
}

function store(settings: AiDeviceSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.localStorage.removeItem(LEGACY_PROVIDER_KEY);
  } catch {
    throw Error("无法保存 AI 设置，请检查浏览器存储权限。");
  }
}

export function selectedAiProvider(): AiProviderId {
  return loadAiDeviceSettings().provider;
}

export function rememberAiProvider(next: AiProviderId) {
  const settings = loadAiDeviceSettings();
  settings.provider = provider(next);
  try {
    store(settings);
  } catch {}
}

export function saveAiDeviceProvider(
  id: AiProviderId,
  next: { apiKey?: string; model: string; region: MiniMaxRegion },
) {
  const settings = loadAiDeviceSettings();
  const current = settings.providers[id];
  settings.provider = id;
  settings.providers[id] = {
    key: next.apiKey ? key(next.apiKey) : current.key,
    model: model(id, next.model),
    region: id === "minimax" ? region(next.region) : "global",
  };
  store(settings);
  return settings;
}

export function clearAiDeviceKey(id: AiProviderId) {
  const settings = loadAiDeviceSettings();
  settings.providers[id].key = "";
  store(settings);
  return settings;
}

export function aiRequestConfig(): AiRequestConfig | undefined {
  // With no device preference, let the deployment pick its configured
  // provider/model/credential region instead of inventing a global MiniMax override.
  try {
    if (!window.localStorage.getItem(STORAGE_KEY) && !window.localStorage.getItem(LEGACY_PROVIDER_KEY)) return;
  } catch { return; }
  const settings = loadAiDeviceSettings();
  const current = settings.providers[settings.provider];
  return {
    provider: settings.provider,
    ...(current.key ? { apiKey: current.key } : {}),
    model: current.model,
    region: current.region,
  };
}
