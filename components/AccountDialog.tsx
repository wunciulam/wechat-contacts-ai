import { AgentConnections } from "./AgentCapture";
import { notify } from "../services/notifications";
import React, { useState } from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import PasswordInput from "./ui/PasswordInput";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import { changePassword, isWorkbenchAccountPreview as preview } from "../services/authService";
import InviteFriendsDialog from "./InviteFriendsDialog";
import { Cable, ChevronRight, LogOut, UserPlus, UserRound } from "lucide-react";

export type AccountMode = "menu" | "profile" | "invite" | "agent";

function AccountIdentity({ userEmail }: { userEmail: string }) {
  const account = userEmail || "已登录";
  return (
    <div className="account-identity">
      <WorkbenchAvatar name={account} size={36} />
      <div>
        <span>{preview ? "当前账号" : "邮箱"}</span>
        <p>{account}</p>
      </div>
    </div>
  );
}

export function AccountMenu({
  userEmail,
  onModeChange,
  onSignOut,
}: {
  userEmail: string;
  onModeChange: (mode: AccountMode) => void;
  onSignOut: () => void;
}) {
  return (
    <div className="account-page">
      <AccountIdentity userEmail={userEmail} />
      <div className="account-menu-list">
        {[
          {
            label: "修改个人信息",
            icon: UserRound,
            action: () => onModeChange("profile"),
          },
          {
            label: "邀请朋友",
            icon: UserPlus,
            action: () => onModeChange("invite"),
          },
          { label: "Agent 连接", icon: Cable, action: () => onModeChange("agent") },
          { label: "退出登录", icon: LogOut, action: onSignOut },
        ].map(({ label, icon: Icon, action }) => (
          <Button
            key={label}
            variant="plain"
            className="account-menu-row"
            onClick={action}
          >
            <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
            <span>{label}</span>
            {action !== onSignOut && <ChevronRight size={16} aria-hidden="true" />}
          </Button>
        ))}
      </div>
    </div>
  );
}

export default function AccountDialog({
  onClose,
  mode,
  userEmail,
  onModeChange,
  onSignOut,
}: {
  onClose: () => void;
  mode: AccountMode;
  userEmail: string;
  onModeChange: (mode: AccountMode) => void;
  onSignOut: () => void;
}) {
  if (mode === "agent") return <AgentConnections onClose={onClose}/>;
  if (mode === "menu")
    return (
      <WorkspaceDialog
        title="我的"
        compact
        onClose={onClose}
        mobileFullscreen
        mobileBack
      >
        <AccountMenu
          userEmail={userEmail}
          onModeChange={onModeChange}
          onSignOut={onSignOut}
        />
      </WorkspaceDialog>
    );
  return mode === "invite" ? (
    <InviteFriendsDialog onClose={onClose} />
  ) : (
    <ProfileDialog onClose={onClose} userEmail={userEmail} />
  );
}

function ProfileDialog({ onClose, userEmail }: { onClose: () => void; userEmail: string }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const handleChangePassword = async () => {
    if (passwordBusy || preview) return;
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

  const requestClose = () => {
    if (passwordBusy) return;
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
    <WorkspaceDialog
      title="修改个人信息"
      onClose={requestClose}
      closeDisabled={passwordBusy}
      compact
      mobileFullscreen
      mobileBack
    >
      <section className="account-page" aria-label="修改密码">
        <AccountIdentity userEmail={userEmail} />
        <div className="account-password-heading">
          <h3>修改密码</h3>
          {preview && <p>本地预览，密码栏只读。</p>}
        </div>
        <form id="account-password-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void handleChangePassword();
          }}
        >
          <Field label="当前密码">
            <PasswordInput
              readOnly={preview}
              autoComplete={preview ? "off" : "current-password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>
          <Field label="新密码">
            <PasswordInput
              readOnly={preview}
              autoComplete="new-password"
              minLength={6}
              placeholder="至少 6 位"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
          <Field label="确认新密码">
            <PasswordInput
              readOnly={preview}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </Field>
          {passwordError && (
            <p role="alert" className="text-sm text-red-600">{passwordError}</p>
          )}
        </form>
      </section>
      <WorkspaceDialogFooter>
        <Button variant="secondary" onClick={requestClose} disabled={passwordBusy}>取消</Button>
        <Button variant="primary" type="submit" form="account-password-form" disabled={passwordBusy || preview}>
          {passwordBusy ? "保存中…" : "保存新密码"}
        </Button>
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
