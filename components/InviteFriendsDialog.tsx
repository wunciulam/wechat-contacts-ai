import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  UserPlus,
} from "lucide-react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input, { Textarea } from "./ui/Input";
import StatusBadge from "./ui/StatusBadge";
import {
  canInviteFriends,
  createInvite,
  isWorkbenchAccountPreview as preview,
  listInviteCodes,
  type CreatedInvite,
  type InviteCodeRecord,
} from "../services/authService";
import { copyText } from "../services/clipboard";

const formatDate = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return date.getFullYear() === now.getFullYear()
    ? `${date.getMonth() + 1}月${date.getDate()}日 ${time}`
    : `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
};

export default function InviteFriendsDialog({ onClose }: { onClose: () => void }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [permissionError, setPermissionError] = useState("");
  const [view, setView] = useState<"invite" | "history">("invite");
  const [generated, setGenerated] = useState<CreatedInvite | null>(null);
  const [generating, setGenerating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [copying, setCopying] = useState<"code" | "link" | null>(null);
  const [history, setHistory] = useState<InviteCodeRecord[] | null>(null);
  const [historyError, setHistoryError] = useState("");
  const active = useRef(true);
  const generateLocked = useRef(false);

  const loadPermission = async () => {
    setChecking(true);
    setPermissionError("");
    try {
      const value = await canInviteFriends();
      if (active.current) setAllowed(value);
    } catch {
      if (active.current) setPermissionError("邀请功能读取失败，请重试。");
    } finally {
      if (active.current) setChecking(false);
    }
  };

  useEffect(() => {
    active.current = true;
    void loadPermission();
    return () => {
      active.current = false;
    };
  }, []);

  const handleGenerate = async () => {
    if (generateLocked.current || allowed !== true) return;
    generateLocked.current = true;
    setGenerating(true);
    setActionError("");
    setCopied(null);
    try {
      setGenerated(await createInvite());
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "邀请码生成失败，请重试。",
      );
    } finally {
      generateLocked.current = false;
      if (active.current) setGenerating(false);
    }
  };

  const handleCopy = async (kind: "code" | "link") => {
    if (!generated || copying) return;
    setCopying(kind);
    setCopied(null);
    setActionError("");
    try {
      await copyText(kind === "code" ? generated.code : generated.link);
      if (active.current) setCopied(kind);
    } catch {
      if (active.current) setActionError("复制失败，请选中内容手动复制。");
    } finally {
      if (active.current) setCopying(null);
    }
  };

  const loadHistory = async () => {
    setHistoryError("");
    try {
      setHistory(await listInviteCodes());
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "邀请码记录读取失败，请重试。",
      );
    }
  };

  const openHistory = () => {
    setView("history");
    setHistory(null);
    void loadHistory();
  };

  return (
    <WorkspaceDialog
      title="邀请朋友"
      compact
      className="invite-dialog"
      mobileFullscreen
      mobileBack
      onClose={onClose}
      closeDisabled={generating}
    >
      {allowed === true && view === "invite" && (
        <div className="account-invite">
          <ol aria-label="邀请流程" className="invite-flow">
            {[
              { icon: KeyRound, label: "分享邀请" },
              { icon: UserPlus, label: "好友注册" },
              { icon: CheckCircle2, label: "开始使用" },
            ].map(({ icon: Icon, label }, index) => (
              <li key={label} className="invite-flow-step">
                <div>
                  <span className="account-invite-icon">
                    <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
                  </span>
                  <span>{label}</span>
                </div>
                {index < 2 && (
                  <ArrowRight
                    size={16}
                    className="invite-flow-arrow"
                    aria-hidden="true"
                  />
                )}
              </li>
            ))}
          </ol>
          <p className="account-invite-note">
            {preview
              ? "本地预览，示例邀请码和链接不能用于注册。"
              : "每个邀请码仅能使用一次。好友可打开链接注册，或手动填写邀请码。"}
          </p>
          {generated && (
            <div className="account-invite-results">
              {([
                { kind: "code", label: "邀请码", icon: Copy, confirmation: "邀请码已复制" },
                { kind: "link", label: "邀请链接", icon: Link2, confirmation: "链接已复制" },
              ] as const).map(({ kind, label, icon: Icon, confirmation }) => (
                <div key={kind}>
                  <Field label={label} className="account-invite-value">
                    <div className="account-invite-actions">
                      {copied === kind && <span role="status">{confirmation}</span>}
                      <Button
                        variant="text"
                        size="sm"
                        disabled={Boolean(copying)}
                        onClick={() => void handleCopy(kind)}
                      >
                        <Icon size={14} aria-hidden="true" />
                        {copying === kind ? "复制中…" : "复制" + label}
                      </Button>
                    </div>
                    {kind === "link" ? (
                      <Textarea
                        rows={1}
                        value={generated.link}
                        readOnly
                        onFocus={(event) => event.currentTarget.select()}
                      />
                    ) : (
                      <Input
                        value={generated.code}
                        readOnly
                        onFocus={(event) => event.currentTarget.select()}
                      />
                    )}
                  </Field>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {allowed === true && view === "history" && (
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-gray-900">邀请码记录</h3>
          {preview && <p className="account-invite-note">本地示例，未发送真实邀请。</p>}
          {historyError && (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-red-600">
                {historyError}
              </p>
              <Button onClick={() => void loadHistory()}>重试</Button>
            </div>
          )}
          {history === null && !historyError && (
            <p role="status" className="text-sm text-gray-500">
              正在读取记录…
            </p>
          )}
          {history?.length === 0 && (
            <p className="text-sm text-gray-500">还没有邀请码记录。</p>
          )}
          {history && history.length > 0 && (
            <ul className="account-invite-list">
              {history.map((row) => (
                <li key={row.code}>
                  <div className="account-invite-line">
                    <code>{row.code}</code>
                    <StatusBadge tone={row.usedAt ? "neutral" : "success"}>
                      {row.usedAt ? "已使用" : "可使用"}
                    </StatusBadge>
                  </div>
                  <dl>
                    <div>
                      <dt>创建时间</dt>
                      <dd>{formatDate(row.createdAt) || "未记录"}</dd>
                    </div>
                    {row.usedAt && (
                      <div>
                        <dt>使用时间</dt>
                        <dd>{formatDate(row.usedAt) || "未记录"}</dd>
                      </div>
                    )}
                    {row.usedEmail && (
                      <div>
                        <dt>使用账号</dt>
                        <dd>{row.usedEmail}</dd>
                      </div>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {checking && (
        <p role="status" className="text-sm text-gray-500">
          正在读取邀请功能…
        </p>
      )}
      {allowed === false && (
        <p className="text-sm text-gray-600">请联系管理员获取邀请码。</p>
      )}
      {(permissionError || actionError) && (
        <div className="mt-4 space-y-3">
          <p role="alert" className="text-sm text-red-600">
            {permissionError || actionError}
          </p>
          {permissionError && (
            <Button onClick={() => void loadPermission()}>重试</Button>
          )}
        </div>
      )}

      {allowed === true && view === "invite" && (
        <WorkspaceDialogFooter>
          <Button
            variant="text"
            className="mr-auto"
            disabled={generating}
            onClick={openHistory}
          >
            历史记录
          </Button>
          <Button
            variant="primary"
            disabled={generating}
            onClick={() => void handleGenerate()}
          >
            {generating
              ? "生成中…"
              : generated
                ? "生成新的邀请码"
                : "生成邀请码"}
          </Button>
        </WorkspaceDialogFooter>
      )}
      {allowed === true && view === "history" && (
        <WorkspaceDialogFooter>
          <Button variant="secondary" onClick={() => setView("invite")}>
            返回邀请
          </Button>
        </WorkspaceDialogFooter>
      )}
    </WorkspaceDialog>
  );
}
