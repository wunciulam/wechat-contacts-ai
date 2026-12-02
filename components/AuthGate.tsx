import React, { useEffect, useState } from "react";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import type { AuthState } from "../services/authService";
import { authErrorText } from "../services/authErrorText";
import {
  claimWithInviteLink,
  finishPasswordReset,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  validateInviteLink,
} from "../services/authService";
import { getPendingInviteToken } from "../services/inviteLinks";

interface AuthGateProps {
  /** invite: older unbound accounts can complete registration through a shared link. */
  mode: "auth" | "invite" | "recovery";
  email?: string;
  onAuthenticated: (state: AuthState) => void;
}

const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  email = "",
  onAuthenticated,
}) => {
  const [inviteToken] = useState(getPendingInviteToken);
  const [tab, setTab] = useState<"login" | "register">(inviteToken ? "register" : "login");
  const [inviteStatus, setInviteStatus] = useState<"checking" | "valid" | "invalid" | "error">(inviteToken ? "checking" : "invalid");
  const [inviteAttempt, setInviteAttempt] = useState(0);
  const [loginEmail, setLoginEmail] = useState(email);
  const [loginPassword, setLoginPassword] = useState("");
  const [registerEmail, setRegisterEmail] = useState(email);
  const [registerPassword, setRegisterPassword] = useState("");
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoveryConfirm, setRecoveryConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (!inviteToken || mode === "recovery") return;
    let active = true;
    setInviteStatus("checking");
    validateInviteLink(inviteToken)
      .then(valid => { if (active) setInviteStatus(valid ? "valid" : "invalid"); })
      .catch(() => { if (active) setInviteStatus("error"); });
    return () => { active = false; };
  }, [inviteToken, inviteAttempt, mode]);

  const invitationNotice = inviteStatus === "checking"
    ? "正在检查邀请链接…"
    : inviteStatus === "error" ? "邀请链接暂时无法验证，请重试。"
    : inviteToken ? "邀请链接已失效，请向好友获取新链接。"
    : "请通过好友分享的邀请链接注册。";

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

  const handleRecovery = () =>
    run(async () => {
      if (recoveryPassword.length < 6)
        throw new Error("新密码至少需要 6 位。");
      if (recoveryPassword !== recoveryConfirm)
        throw new Error("两次输入的新密码不一致。");
      const state = await finishPasswordReset(recoveryPassword);
      onAuthenticated(state);
    });

  const handleClaim = () =>
    run(async () => {
      onAuthenticated(await claimWithInviteLink());
    });

  return (
    <main className="min-h-screen bg-white flex flex-col lg:flex-row">
      <aside className="hidden lg:flex lg:w-1/2 items-center justify-center p-12 border-r border-gray-100" aria-hidden="true">
        <img
          src="/images/login-assistant.png"
          alt=""
          width={1254}
          height={1254}
          className="w-full max-w-lg h-auto"
        />
      </aside>
      <section className="flex flex-1 items-center justify-center px-6 py-12 lg:px-12" aria-label="账号登录与注册">
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold text-gray-900 mb-6">
          保险buddy
        </h1>

        {mode === "recovery" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleRecovery();
            }}
          >
            <p className="text-sm text-gray-600">
              请设置新密码。
            </p>
            <Field label="新密码">
              <Input
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={recoveryPassword}
                onChange={(e) => setRecoveryPassword(e.target.value)}
              />
            </Field>
            <Field label="确认新密码">
              <Input
                type="password"
                autoComplete="new-password"
                value={recoveryConfirm}
                onChange={(e) => setRecoveryConfirm(e.target.value)}
              />
            </Field>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <Button
              variant="primary"
              type="submit"
              className="w-full"
              disabled={busy}
            >
              {busy ? "保存中…" : "保存新密码"}
            </Button>
          </form>
        ) : mode === "auth" ? (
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

            {notice && <p role="status" className="text-sm text-gray-600 mb-4">{notice}</p>}

            {tab === "login" ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLogin();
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
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                {resetSent && (
                  <p role="status" className="text-sm text-gray-500">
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
                  onClick={() => void handleReset()}
                  disabled={busy || !loginEmail}
                >
                  忘记密码？发送重置邮件
                </Button>
              </form>
            ) : inviteStatus !== "valid" ? (
              <div className="space-y-4">
                <p role={inviteStatus === "checking" ? "status" : "alert"} className="text-sm text-gray-600">{invitationNotice}</p>
                {inviteStatus === "error" && <Button onClick={() => setInviteAttempt(n => n + 1)}>重试</Button>}
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRegister();
                }}
              >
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
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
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
              void handleClaim();
            }}
          >
            <p className="text-sm text-gray-600">
              {email} 尚未完成注册。{inviteToken && inviteStatus === "valid" ? "" : invitationNotice}
            </p>
            {inviteStatus === "error" && <Button onClick={() => setInviteAttempt(n => n + 1)}>重试</Button>}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <Button
              variant="primary"
              type="submit"
              className="w-full"
              disabled={busy || (Boolean(inviteToken) && inviteStatus !== "valid")}
            >
              {busy ? "处理中…" : "完成注册"}
            </Button>
            <Button
              variant="text"
              className="text-gray-500"
              onClick={() =>
                void run(async () => {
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
      </section>
    </main>
  );
};

export default AuthGate;
