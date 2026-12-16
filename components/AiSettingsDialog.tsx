import { LockKeyhole } from "lucide-react";
import "../v28-intake.css";
import { resolveSpaceId } from "../services/appSpace";
import { notify } from "../services/notifications";
import React, { useEffect, useRef, useState } from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Input from "./ui/Input";
import Select from "./ui/Select";
import Field from "./ui/Field";
import {
  AI_MODELS,
  AI_PROVIDERS,
  loadAiDeviceSettings,
  rememberAiProvider,
  saveAiDeviceProvider,
  type AiDeviceSettings,
  type AiProviderId,
  type MiniMaxRegion,
} from "../services/aiProvider";

type ServerProvider = {
  id: AiProviderId;
  label: string;
  configured: boolean;
  model: string;
  region: MiniMaxRegion | null;
};
type ServerStatus = {
  provider: AiProviderId;
  providers: ServerProvider[];
};

export async function aiSettingsRequest(body?: object): Promise<any> {
  const response = await fetch("/api/ai-settings", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body
      ? JSON.stringify({
          appId: resolveSpaceId() || "",
          ...body,
        })
      : undefined,
    signal: AbortSignal.timeout(30000),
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
  const initial = useRef(loadAiDeviceSettings());
  const [device, setDevice] = useState<AiDeviceSettings>(initial.current),
    [server, setServer] = useState<ServerStatus | null>(null),
    [provider, setProvider] = useState<AiProviderId>(initial.current.provider),
    [apiKey, setApiKey] = useState(""),
    [model, setModel] = useState(
      initial.current.providers[initial.current.provider].model,
    ),
    [region, setRegion] = useState<MiniMaxRegion>(
      initial.current.providers[initial.current.provider].region,
    ),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [tested, setTested] = useState(
      Boolean(initial.current.providers[initial.current.provider].key),
    ),
    [saved, setSaved] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    let cancelled = false;
    aiSettingsRequest()
      .then((data: ServerStatus) => {
        if (cancelled) return;
        setServer(data);
        const local = device.providers[device.provider];
        const remote = data.providers.find(
          (item) => item.id === device.provider,
        );
        if (!local.key && remote) {
          setModel(remote.model);
          setRegion(remote.region || "global");
        }
        if (local.key || remote?.configured) setTested(true);
      })
      .catch(() => {
        if (!cancelled)
          setError("无法读取部署配置；仍可填写自己的 Key 后测试连接。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const local = device.providers[provider],
    remote = server?.providers.find((item) => item.id === provider),
    configured = Boolean(local.key || remote?.configured || apiKey.trim()),
    status = local.key
      ? "本机已配置"
      : remote?.configured
        ? "部署已配置"
        : "未配置";
  const changed = Boolean(
    apiKey.trim() ||
      provider !== initial.current.provider ||
      model !==
        (local.key
          ? local.model
          : remote?.model || initial.current.providers[provider].model) ||
      (provider === "minimax" &&
        region !==
          (local.key ? local.region : remote?.region || "global")),
  );

  function close() {
    if (running.current) return;
    if (changed && !saved && !window.confirm("AI 配置尚未保存，确认放弃修改？"))
      return;
    onClose();
  }

  function chooseProvider(next: AiProviderId) {
    const nextLocal = device.providers[next],
      nextRemote = server?.providers.find((item) => item.id === next);
    setProvider(next);
    setApiKey("");
    setModel(nextLocal.key ? nextLocal.model : nextRemote?.model || AI_MODELS[next][0].value);
    setRegion(
      nextLocal.key ? nextLocal.region : nextRemote?.region || "global",
    );
    setTested(Boolean(nextLocal.key || nextRemote?.configured));
    setSaved(false);
    setError("");
  }

  async function test() {
    if (running.current) return;
    const key = apiKey.trim() || local.key;
    if (!key && !remote?.configured) {
      setError("请填写 API Key。");
      return;
    }
    running.current = true;
    setBusy("test");
    setError("");
    try {
      await aiSettingsRequest({
        action: "test",
        provider,
        apiKey: key,
        model,
        region,
      });
      setTested(true);
      notify("连接成功，可以使用全部 AI 导入功能。", { id: "ai-config" });
    } catch (reason) {
      setTested(false);
      setError(reason instanceof Error ? reason.message : "连接失败，请重试。");
    } finally {
      running.current = false;
      setBusy("");
    }
  }

  function save() {
    if (running.current || !tested) return;
    if (!apiKey.trim() && !local.key && !remote?.configured) {
      setError("请填写 API Key。");
      return;
    }
    let next: AiDeviceSettings;
    try {
      next = saveAiDeviceProvider(provider, {
        apiKey: apiKey.trim() || undefined,
        model,
        region,
      });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "AI 设置未能保存，请重试。",
      );
      return;
    }
    setDevice(next);
    initial.current = next;
    rememberAiProvider(provider);
    setApiKey("");
    setSaved(true);
    setError("");
    notify("已保存并启用", { id: "ai-config" });
    onSaved();
  }

  return (
    <WorkspaceDialog
      title="AI 设置"
      className="wb-intake intake-settings"
      compact
      mobileFullscreen
      mobileBack
      onClose={close}
      closeDisabled={Boolean(busy)}
    >
      <div className="intake-form">
        <Field label="AI 提供商" className="intake-provider">
          <span className="intake-provider-status" data-ready={Boolean(local.key || remote?.configured)} role="status">{status}</span>
          <Select
            value={provider}
            disabled={Boolean(busy)}
            onValueChange={(value) =>
              chooseProvider(value as AiProviderId)
            }
          >
            {AI_PROVIDERS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="API Key">
          <Input
            type="password"
            autoComplete="new-password"
            value={apiKey}
            disabled={Boolean(busy)}
            placeholder={
              local.key
                ? "已保存在本机，留空不改"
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
        <div className="intake-fields">
        {provider === "minimax" && (
          <Field label="接口地区">
            <Select
              value={region}
              disabled={Boolean(busy)}
              onValueChange={(value) => {
                setRegion(value as MiniMaxRegion);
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
            {AI_MODELS[provider].map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        </div>
        <p className="intake-note">
          <LockKeyhole size={16} aria-hidden="true" />
          密钥保存在当前浏览器，仅在该设备发起 AI 请求时临时交给服务端；服务端不保存。
        </p>
        {error && (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        )}
      </div>
      <WorkspaceDialogFooter>
        <Button
          disabled={Boolean(busy) || (!apiKey.trim() && !local.key && !remote?.configured)}
          onClick={() => void test()}
        >
          {busy === "test" ? "连接中…" : "测试连接"}
        </Button>
        <Button
          variant="primary"
          disabled={Boolean(busy) || !tested || !configured}
          onClick={save}
        >
          保存并启用
        </Button>
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
