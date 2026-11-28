import { notify } from "../services/notifications";
import React, { useEffect, useRef, useState } from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Input from "./ui/Input";
import Select from "./ui/Select";
import Field from "./ui/Field";
import {
  rememberAiProvider,
  selectedAiProvider,
  type AiProviderId,
} from "../services/aiProvider";

type Provider = {
  id: AiProviderId;
  label: string;
  configured: boolean;
  model: string;
  region: "global" | "cn" | null;
};
type Status = {
  configured: boolean;
  model: string;
  provider: AiProviderId;
  providers: Provider[];
  editable: boolean;
};

export async function aiSettingsRequest(body?: object): Promise<any> {
  const response = await fetch("/api/ai-settings", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(data?.message || "AI 设置暂不可用，请重试。");
  return data;
}

export default function AiSettingsDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null),
    [apiKey, setApiKey] = useState(""),
    [provider, setProvider] = useState<AiProviderId>("deepseek"),
    [model, setModel] = useState("deepseek-flash"),
    [region, setRegion] = useState<"global" | "cn">("global"),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [tested, setTested] = useState(false),
    [saved, setSaved] = useState(false);
  const running = useRef(false);

  function applyStatus(data: Status, preferStored: boolean) {
    setStatus(data);
    const stored = selectedAiProvider(),
      storedProvider = data.providers.find((item) => item.id === stored),
      availableProvider =
        data.providers.find((item) => item.id === data.provider) ||
        data.providers[0];
    const active =
      preferStored && storedProvider
        ? storedProvider
        : !data.editable && storedProvider?.configured
          ? storedProvider
          : availableProvider;
    setProvider(active.id);
    setModel(active.model);
    setRegion(active.region || "global");
    if (!data.editable) rememberAiProvider(active.id);
  }

  useEffect(() => {
    let cancelled = false;
    aiSettingsRequest()
      .then((data) => {
        if (!cancelled) applyStatus(data, true);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const current = status?.providers.find((item) => item.id === provider);
  const configuredCount =
    status?.providers.filter((item) => item.configured).length || 0;
  const changed = Boolean(
    status?.editable &&
      (apiKey ||
        provider !== status.provider ||
        model !== current?.model ||
        (provider === "minimax" && region !== current?.region)),
  );

  function close() {
    if (running.current) return;
    if (changed && !saved && !window.confirm("AI 配置尚未保存，确认放弃修改？"))
      return;
    onClose();
  }

  function chooseProvider(next: AiProviderId) {
    const info = status?.providers.find((item) => item.id === next);
    setProvider(next);
    setApiKey("");
    setModel(
      info?.model ||
        (next === "minimax" ? "MiniMax-M3.1-Flash" : "deepseek-flash"),
    );
    setRegion(info?.region || "global");
    setTested(false);
    setSaved(false);
    setError("");
    if (status && !status.editable) {
      rememberAiProvider(next);
      notify("已切换当前设备的 AI 提供商", { id: "ai-provider" });
      onSaved();
    }
  }

  async function submit(action: "test" | "save") {
    if (running.current) return;
    running.current = true;
    setBusy(action);
    setError("");
    try {
      const data = await aiSettingsRequest({
        action,
        provider,
        apiKey,
        model,
        region,
      });
      if (action === "test") {
        setTested(true);
        notify("连接成功，可以使用全部 AI 导入功能。", { id: "ai-config" });
      } else {
        applyStatus(data, false);
        rememberAiProvider(data.provider);
        setApiKey("");
        setSaved(true);
        setTested(false);
        notify("已保存并启用", { id: "ai-config" });
        onSaved();
      }
    } catch (reason) {
      if (action === "test") setTested(false);
      setError(reason instanceof Error ? reason.message : "连接失败，请重试。");
    } finally {
      running.current = false;
      setBusy("");
    }
  }

  return (
    <WorkspaceDialog
      title="AI 设置"
      compact
      onClose={close}
      closeDisabled={Boolean(busy)}
    >
      <div className="space-y-5">
        {!status && !error && (
          <p role="status" className="text-sm text-gray-500">
            正在读取配置…
          </p>
        )}
        {status && current && (
          <>
            <Field label="AI 提供商">
              <Select
                value={provider}
                disabled={Boolean(busy)}
                onValueChange={(value) =>
                  chooseProvider(value as AiProviderId)
                }
              >
                {status.providers.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    disabled={
                      !status.editable &&
                      !item.configured &&
                      item.id !== provider
                    }
                  >
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="-mt-2 flex justify-end">
              <span className="text-xs text-gray-500">
                {current.configured ? "已配置" : "未配置"}
              </span>
            </div>
            {status.editable ? (
              <>
                <Field label="API Key">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={apiKey}
                    disabled={Boolean(busy)}
                    placeholder={
                      current.configured
                        ? "留空沿用已保存密钥"
                        : provider === "minimax"
                          ? "填写 MiniMax 订阅 Key"
                          : "填写 DeepSeek API Key"
                    }
                    onChange={(event) => {
                      setApiKey(event.target.value);
                      setTested(false);
                      setSaved(false);
                    }}
                  />
                </Field>
                {provider === "minimax" && (
                  <Field label="接口地区">
                    <Select
                      value={region}
                      disabled={Boolean(busy)}
                      onValueChange={(value) => {
                        setRegion(value as "global" | "cn");
                        setTested(false);
                        setSaved(false);
                      }}
                    >
                      <option value="global">国际</option>
                      <option value="cn">中国大陆</option>
                    </Select>
                  </Field>
                )}
                <Field label="模型">
                  <Select
                    value={model}
                    disabled={Boolean(busy)}
                    onValueChange={(value) => {
                      setModel(value);
                      setTested(false);
                      setSaved(false);
                    }}
                  >
                    {provider === "minimax" ? (
                      <>
                        <option value="MiniMax-M3.1-Flash">
                          MiniMax M3.1 Flash
                        </option>
                        <option value="MiniMax-M3">MiniMax M3</option>
                      </>
                    ) : (
                      <>
                        <option value="deepseek-flash">DeepSeek Flash</option>
                        <option value="deepseek-v4-pro">DeepSeek Pro</option>
                      </>
                    )}
                  </Select>
                </Field>
                <p className="text-xs text-gray-500">
                  密钥仅保存在本机服务端。文本分析、截图识别和录音转录都会使用
                  {current.label}。
                </p>
              </>
            ) : (
              <p className="text-sm text-gray-600">
                {configuredCount > 1
                  ? "切换仅影响当前设备。所有 AI 任务使用所选提供商。"
                  : "此部署的密钥由服务端管理员配置。"}
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        )}
      </div>
      <WorkspaceDialogFooter>
        {!status && error && (
          <Button
            onClick={() => {
              setError("");
              aiSettingsRequest()
                .then((data) => applyStatus(data, true))
                .catch((reason) => setError(reason.message));
            }}
          >
            重新读取
          </Button>
        )}
        {status?.editable ? (
          <>
            <Button
              disabled={
                Boolean(busy) || (!apiKey && !current?.configured)
              }
              onClick={() => submit("test")}
            >
              {busy === "test" ? "连接中…" : "测试连接"}
            </Button>
            <Button
              variant="primary"
              disabled={Boolean(busy) || !tested}
              onClick={() => submit("save")}
            >
              {busy === "save" ? "保存中…" : "保存并启用"}
            </Button>
          </>
        ) : (
          <Button onClick={close}>完成</Button>
        )}
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
