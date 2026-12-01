import React, { useState } from "react";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import type { AuthState } from "../services/authService";
import { authErrorText } from "../services/authErrorText";
import {
  claimWithInviteCode,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
} from "../services/authService";

interface AuthGateProps {
  /** auth：登录/注册；invite：已登录但尚未绑定数据空间，需补交邀请码 */
  mode: "auth" | "invite";
  email?: string;
  pendingInviteCode?: string;
  onAuthenticated: (state: AuthState) => void;
}

const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  email = "",
  pendingInviteCode = "",
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [loginEmail, setLoginEmail] = useState(email);
  const [loginPassword, setLoginPassword] = useState("");
  const [registerEmail, setRegisterEmail] = useState(email);
  const [registerPassword, setRegisterPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(pendingInviteCode);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : authErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = () =>
    run(async () => {
      onAuthenticated(await signIn(loginEmail, loginPassword));
    });

  const handleRegister = () =>
    run(async () => {
      const state = await signUp(
        registerEmail,
        registerPassword,
        inviteCode,
      );
      if (state.status === "signedOut") {
        setNotice("确认邮件已发送，请到邮箱点击链接后登录。");
        setTab("login");
        setLoginEmail(registerEmail);
        return;
      }
      onAuthenticated(state);
    });

  const handleReset = () =>
    run(async () => {
      await sendPasswordReset(loginEmail);
      setResetSent(true);
    });

  const handleClaim = () =>
    run(async () => {
      onAuthenticated(await claimWithInviteCode(inviteCode));
    });

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold text-gray-900 mb-6">
          保险跟单仔
        </h1>

        {mode === "auth" ? (
          <>
            <div className="flex gap-2 mb-4" role="tablist" aria-label="登录或注册">
              <Button
                variant="plain"
                role="tab"
                aria-selected={tab === "login"}
                className={tab === "login" ? "bg-gray-100 text-gray-900" : "text-gray-500"}
                onClick={() => {
                  setTab("login");
                  setError("");
                  setNotice("");
                }}
              >
                登录
              </Button>
              <Button
                variant="plain"
                role="tab"
                aria-selected={tab === "register"}
                className={tab === "register" ? "bg-gray-100 text-gray-900" : "text-gray-500"}
                onClick={() => {
                  setTab("register");
                  setError("");
                  setNotice("");
                }}
              >
                注册
              </Button>
            </div>

            {tab === "login" ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
              >
                <Field label="邮箱">
                  <Input
                    type="email"
                    autoComplete="email"
                    required
                    value={loginEmail}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      setResetSent(false);
                    }}
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="密码">
                  <Input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </Field>
                {error && <p className="text-sm text-red-600">{error}</p>}
                {resetSent && (
                  <p className="text-sm text-gray-500">
                    重置邮件已发送，请到邮箱查收。
                  </p>
                )}
                <Button
                  variant="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? "登录中…" : "登录"}
                </Button>
                <Button
                  variant="text"
                  className="text-gray-500"
                  onClick={handleReset}
                  disabled={busy}
                >
                  忘记密码？发送重置邮件
                </Button>
              </form>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRegister();
                }}
              >
                <Field label="邀请码" required>
                  <Input
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="MC-XXXXXXXXXX"
                    aria-label="邀请码"
                  />
                </Field>
                <Field label="邮箱">
                  <Input
                    type="email"
                    autoComplete="email"
                    required
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="密码">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                  />
                </Field>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <Button
                  variant="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? "注册中…" : "注册"}
                </Button>
              </form>
            )}
          </>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              handleClaim();
            }}
          >
            <p className="text-sm text-gray-600">
              {email} 尚未绑定数据空间，输入邀请码完成激活。
            </p>
            <Field label="邀请码" required>
              <Input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="MC-XXXXXXXXXX"
                aria-label="邀请码"
              />
            </Field>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button
              variant="primary"
              type="submit"
              className="w-full"
              disabled={busy}
            >
              {busy ? "激活中…" : "激活"}
            </Button>
            <Button
              variant="text"
              className="text-gray-500"
              onClick={() =>
                run(async () => {
                  await signOut();
                  onAuthenticated({ status: "signedOut", email: "" });
                })
              }
              disabled={busy}
            >
              退出登录
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default AuthGate;
