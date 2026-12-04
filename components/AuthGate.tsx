import React, { useEffect, useState } from "react";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import PasswordInput from "./ui/PasswordInput";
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
  const [narrow, setNarrow] = useState(() =>
    typeof window === "undefined"
      ? false
      : !window.matchMedia("(min-width: 1024px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setNarrow(!media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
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

  const panelIntro = (
    <div className="buddy-auth-intro" aria-hidden="true">
      <p className="buddy-auth-eyebrow">你的保险跟进助手</p>
      <h2 className="buddy-auth-headline">
        把每次沟通，
        <br />
        变成下一步行动。
      </h2>
      <p className="buddy-auth-lede">
        整理聊天记录、掌握客户进展，
        <br />
        让跟进更清晰，也更从容。
      </p>
      <div className="buddy-auth-illustration-slot">
        <img
          src="/images/login-illustration.png"
          alt=""
          className="buddy-auth-illustration"
        />
      </div>
    </div>
  );

  const heading = mode === "auth" && inviteToken && tab === "register" ? (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">使用邮箱注册</h2>
      <p className="buddy-auth-lead">注册后即可开始使用保宝。</p>
    </div>
  ) : mode === "auth" ? (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">{tab === "login" ? "欢迎回来" : "创建账号"}</h2>
      <p className="buddy-auth-lead">
        {tab === "login" ? "登录保宝，继续今天的跟进。" : "填写邮箱和密码即可开始使用。"}
      </p>
    </div>
  ) : mode === "recovery" ? (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">设置新密码</h2>
    </div>
  ) : null;

  return (
    <main className="buddy-auth">
      <section className="buddy-auth-panel" aria-label="账号登录与注册">
        {panelIntro}
        <div className="buddy-auth-form">
          {narrow && (
            <div className="buddy-auth-brand">
              <img src="/images/buddy-mark.svg" alt="" aria-hidden="true" width={48} height={48} />
              <div className="buddy-auth-brand-copy">
                <p className="buddy-auth-title">保宝</p>
                <p className="buddy-auth-slogan">你的专属保险跟进智能助手</p>
              </div>
            </div>
          )}

        {heading}

        {mode === "recovery" ? (
          <form
            className="buddy-auth-fields"
            onSubmit={(e) => {
              e.preventDefault();
              void handleRecovery();
            }}
          >
            <Field label="新密码">
              <PasswordInput
                autoComplete="new-password"
                minLength={6}
                value={recoveryPassword}
                onChange={(e) => setRecoveryPassword(e.target.value)}
              />
            </Field>
            <Field label="确认新密码">
              <PasswordInput
                autoComplete="new-password"
                value={recoveryConfirm}
                onChange={(e) => setRecoveryConfirm(e.target.value)}
              />
            </Field>
            {error && <p role="alert" className="buddy-auth-error">{error}</p>}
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
          <div className="buddy-auth-account">
            {!inviteToken && <div className="buddy-auth-tabs" role="tablist" aria-label="登录或注册">
              <Button
                variant="plain"
                role="tab"
                aria-selected={tab === "login"}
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
                onClick={() => {
                  setTab("register");
                  setError("");
                  setNotice("");
                }}
              >
                注册
              </Button>
            </div>}

            {notice && <p role="status" className="buddy-auth-notice">{notice}</p>}

            {tab === "login" ? (
              <form
                className="buddy-auth-fields"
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
                  <PasswordInput
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </Field>
                {error && <p role="alert" className="buddy-auth-error">{error}</p>}
                {resetSent && (
                  <p role="status" className="buddy-auth-notice">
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
                  className="buddy-auth-text-action"
                  onClick={() => void handleReset()}
                  disabled={busy || !loginEmail}
                >
                  忘记密码？发送重置邮件
                </Button>
                {inviteToken && (
                  <Button variant="text" className="buddy-auth-text-action" onClick={() => { setTab("register"); setError(""); }}>
                    返回邀请注册
                  </Button>
                )}
              </form>
            ) : inviteStatus !== "valid" ? (
              <div className="buddy-auth-fields">
                <p role={inviteStatus === "checking" ? "status" : "alert"} className="text-sm text-gray-600">{invitationNotice}</p>
                {inviteStatus === "error" && <Button onClick={() => setInviteAttempt(n => n + 1)}>重试</Button>}
              </div>
            ) : (
              <form
                className="buddy-auth-fields"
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
                  <PasswordInput
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                  />
                </Field>
                {error && <p role="alert" className="buddy-auth-error">{error}</p>}
                <Button
                  variant="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? "注册中…" : "注册"}
                </Button>
                {inviteToken && (
                  <Button variant="text" className="buddy-auth-text-action" onClick={() => { setTab("login"); setError(""); }}>
                    已有账号？登录
                  </Button>
                )}
              </form>
            )}
          </div>
        ) : (
          <form
            className="buddy-auth-fields"
            onSubmit={(e) => {
              e.preventDefault();
              void handleClaim();
            }}
          >
            <p className="buddy-auth-notice">
              {email} 尚未完成注册。{inviteToken && inviteStatus === "valid" ? "" : invitationNotice}
            </p>
            {inviteStatus === "error" && <Button onClick={() => setInviteAttempt(n => n + 1)}>重试</Button>}
            {error && <p role="alert" className="buddy-auth-error">{error}</p>}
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
              className="buddy-auth-text-action"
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
