import { notify } from "../services/notifications";
import React, { useEffect, useState } from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import {
  changePassword,
  createInviteCode,
  listInviteCodes,
  type InviteCodeRow,
} from "../services/authService";
import { Copy, PlusCircle } from "lucide-react";

const formatDate = (iso: string | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  const pad = (n: number) => String(n).padStart(2, "0");
  return sameYear
    ? `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

const copyText = async (text: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
};

export default function AccountDialog({ onClose, mode, userEmail }: { onClose: () => void; mode: "profile" | "invite"; userEmail: string }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const [codes, setCodes] = useState<InviteCodeRow[] | null>(null);
  const [codesError, setCodesError] = useState("");
  const [inviteAdmin, setInviteAdmin] = useState<boolean | null>(null);
  const [generating, setGenerating] = useState(false);

  const loadCodes = async () => {
    setCodesError("");
    try {
      setCodes(await listInviteCodes());
      setInviteAdmin(true);
    } catch (e) {
      // 非管理员无邀请权限，直接隐藏邀请区；其他错误如实提示
      const msg = e instanceof Error ? e.message : "";
      if (msg === "只有管理员可以生成邀请码。") {
        setInviteAdmin(false);
      } else {
        setCodesError("邀请码读取失败，请重试。");
      }
    }
  };

  useEffect(() => {
    if (mode === "invite") void loadCodes();
  }, [mode]);

  const handleChangePassword = async () => {
    if (passwordBusy) return;
    setPasswordError("");
    if (!currentPassword) {
      setPasswordError("请输入当前密码。");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("新密码至少需要 6 位。");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致。");
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      notify("密码已修改。");
    } catch (e) {
      setPasswordError(e instanceof Error ? e.message : "密码修改失败，请重试。");
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const code = await createInviteCode();
      await loadCodes();
      notify(`已生成邀请码 ${code}`);
    } catch (e) {
      setCodesError(e instanceof Error ? e.message : "邀请码生成失败，请重试。");
    } finally {
      setGenerating(false);
    }
  };

  const requestClose = () => {
    if (passwordBusy || generating) return;
    if (currentPassword || newPassword || confirmPassword) { setConfirmDiscard(true); return; }
    onClose();
  };

  if (confirmDiscard) return <WorkspaceDialog title="放弃修改？" size="confirm" onClose={() => setConfirmDiscard(false)}>
    <p className="text-sm text-gray-600">密码尚未保存。</p>
    <WorkspaceDialogFooter>
      <Button onClick={() => setConfirmDiscard(false)}>继续修改</Button>
      <Button variant="primary" onClick={onClose}>放弃修改</Button>
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;

  return (
    <WorkspaceDialog title={mode === "profile" ? "修改个人信息" : "邀请朋友"} onClose={requestClose} closeDisabled={passwordBusy || generating} compact>
      <div className="space-y-6">
        {mode === "profile" && <section aria-label="修改密码">
          <Field label="邮箱"><Input value={userEmail} readOnly /></Field>
          <h3 className="text-sm font-medium text-gray-900 mt-4 mb-3">修改密码</h3>
          <form id="account-password-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleChangePassword();
            }}
          >
            <Field label="当前密码">
              <Input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Field>
            <Field label="新密码">
              <Input
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Field label="确认新密码">
              <Input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </Field>
            {passwordError && (
              <p role="alert" className="text-sm text-red-600">{passwordError}</p>
            )}
          </form>
        </section>}

        {mode === "invite" && inviteAdmin !== false && (
        <section aria-label="邀请码">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-medium text-gray-900">邀请码</h3>
            <Button
              variant="primary"
              size="sm"
              onClick={handleGenerate}
              disabled={generating || inviteAdmin !== true}
            >
              <PlusCircle size={14} aria-hidden="true" />
              {generating ? "生成中…" : "生成邀请码"}
            </Button>
          </div>
          {codesError && <div className="mb-3"><p role="alert" className="text-sm text-red-600">{codesError}</p><Button onClick={loadCodes}>重试</Button></div>}
          {codes && codes.length > 0 ? (
            <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
              {codes.map((row) => (
                <li
                  key={row.code}
                  className="flex flex-wrap items-center gap-3 px-3 py-2.5"
                >
                  <code className="text-sm text-gray-900 font-mono truncate flex-1 min-w-0">
                    {row.code}
                  </code>
                  <span
                    className={`text-xs break-all ${
                      row.used_at ? "text-gray-500" : "text-gray-400"
                    }`}
                  >
                    {row.used_at
                      ? `已使用 · ${row.used_email || "已注册"} · ${formatDate(row.used_at)}`
                      : "未使用"}
                  </span>
                  <Button
                    variant="text"
                    size="sm"
                    className="shrink-0"
                    onClick={async () => {
                      await copyText(row.code);
                      notify("邀请码已复制。");
                    }}
                  >
                    <Copy size={13} aria-hidden="true" />
                    复制
                  </Button>
                </li>
              ))}
            </ul>
          ) : codes && codes.length === 0 ? (
            <p className="text-sm text-gray-500">还没有邀请码，生成后发给需要注册的人。</p>
          ) : !codesError && (
            <p className="text-sm text-gray-500">正在读取邀请码…</p>
          )}
        </section>
        )}
        {mode === "invite" && inviteAdmin === false && <p className="text-sm text-gray-500">请联系管理员获取邀请码。</p>}
      </div>
      <WorkspaceDialogFooter>
        {mode === "profile" && <>
          <Button variant="secondary" onClick={requestClose} disabled={passwordBusy}>取消</Button>
          <Button variant="primary" type="submit" form="account-password-form" disabled={passwordBusy}>{passwordBusy ? "保存中…" : "保存新密码"}</Button>
        </>}
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
