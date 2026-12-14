import test from "node:test";
import assert from "node:assert/strict";
import {
  aiRequestConfig,
  clearAiDeviceKey,
  loadAiDeviceSettings,
  rememberAiProvider,
  saveAiDeviceProvider,
  selectedAiProvider,
} from "../services/aiProvider.ts";

const values = new Map<string, string>();
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  },
});

test("new visitors default to MiniMax without any local configuration", () => {
  values.clear();
  assert.equal(selectedAiProvider(), "minimax");
  const settings = loadAiDeviceSettings();
  assert.equal(settings.provider, "minimax");
  assert.deepEqual(aiRequestConfig(), {
    provider: "minimax",
    model: "MiniMax-M3.1-Flash",
    region: "global",
  });
});

test("AI settings stay on this device and migrate the previous provider choice", () => {
  values.clear();
  values.set("insurance.ai-provider.v1", "minimax");
  assert.equal(selectedAiProvider(), "minimax");

  saveAiDeviceProvider("minimax", {
    apiKey: "fixture-minimax-local",
    model: "MiniMax-M3",
    region: "cn",
  });
  const settings = loadAiDeviceSettings();
  assert.equal(settings.provider, "minimax");
  assert.equal(settings.providers.minimax.key, "fixture-minimax-local");
  assert.equal(settings.providers.minimax.model, "MiniMax-M3");
  assert.equal(settings.providers.minimax.region, "cn");
  assert.deepEqual(aiRequestConfig(), {
    provider: "minimax",
    apiKey: "fixture-minimax-local",
    model: "MiniMax-M3",
    region: "cn",
  });

  rememberAiProvider("deepseek");
  assert.equal(selectedAiProvider(), "deepseek");
  assert.equal(aiRequestConfig().apiKey, undefined);
  clearAiDeviceKey("minimax");
  assert.equal(loadAiDeviceSettings().providers.minimax.key, "");
});
