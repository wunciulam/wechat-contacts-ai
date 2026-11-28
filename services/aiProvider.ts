export type AiProviderId = "deepseek" | "minimax";

const STORAGE_KEY = "insurance.ai-provider.v1";

export function selectedAiProvider(): AiProviderId {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "minimax" ? "minimax" : "deepseek";
  } catch {
    return "deepseek";
  }
}

export function rememberAiProvider(provider: AiProviderId) {
  try {
    window.localStorage.setItem(STORAGE_KEY, provider);
  } catch {}
}
