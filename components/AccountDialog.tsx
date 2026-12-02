import { notify } from "../services/notifications";
import React, { useState } from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import { changePassword } from "../services/authService";
import InviteFriendsDialog from "./InviteFriendsDialog";

export default function AccountDialog({ onClose, mode, userEmail }: { onClose: () => void; mode: "profile" | "invite"; userEmail: string }) {
  return mode === "invite" ? <InviteFriendsDialog onClose={onClose} /> : <ProfileDialog onClose={onClose} userEmail={userEmail} />;
}

function ProfileDialog({ onClose, userEmail }: { onClose: () => void; userEmail: string }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");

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
    <WorkspaceDialog title="修改个人信息" onClose={requestClose} closeDisabled={passwordBusy} compact>
      <div className="space-y-6">
        <section aria-label="修改密码">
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
        </section>

      </div>
      <WorkspaceDialogFooter>
          <Button variant="secondary" onClick={requestClose} disabled={passwordBusy}>取消</Button>
          <Button variant="primary" type="submit" form="account-password-form" disabled={passwordBusy}>{passwordBusy ? "保存中…" : "保存新密码"}</Button>
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
