import React, { useEffect, useState } from "react";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import PasswordInput from "./ui/PasswordInput";
import type { AuthState } from "../services/authService";
import { authErrorText } from "../services/authErrorText";
import {
  claimWithInviteCode,
  finishPasswordReset,
  isWorkbenchAccountPreview as preview,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  validateInviteCode,
} from "../services/authService";
import {
  getPendingInviteCode,
  normalizeInviteCode,
} from "../services/inviteLinks";

interface AuthGateProps {
  /** invite: older unbound accounts can complete registration with a code. */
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
  const [pendingCode] = useState(getPendingInviteCode);
  const [tab, setTab] = useState<"login" | "register">(pendingCode ? "register" : "login");
  const [inviteCode, setInviteCode] = useState(
    pendingCode === "invalid" ? "" : pendingCode,
  );
  const [codeStatus, setCodeStatus] = useState<
    "idle" | "checking" | "available" | "used" | "invalid" | "error"
  >(
    pendingCode === "invalid"
      ? "invalid"
      : pendingCode
        ? "checking"
        : "idle",
  );
  const [codeTouched, setCodeTouched] = useState(pendingCode === "invalid");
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
    if (preview || !pendingCode || pendingCode === "invalid" || mode === "recovery") return;
    let active = true;
    setCodeStatus("checking");
    validateInviteCode(pendingCode)
      .then(status => { if (active) setCodeStatus(status); })
      .catch(() => { if (active) setCodeStatus("error"); });
    return () => { active = false; };
  }, [pendingCode, inviteAttempt, mode]);

  const inspectCode = async (value: string) => {
    if (preview) return "invalid" as const;
    const normalized = normalizeInviteCode(value);
    setCodeTouched(true);
    if (!normalized) {
      setCodeStatus("invalid");
      return "invalid" as const;
    }
    setCodeStatus("checking");
    try {
      const status = await validateInviteCode(normalized);
      setInviteCode(normalized);
      setCodeStatus(status);
      return status;
    } catch {
      setCodeStatus("error");
      return "error" as const;
    }
  };

  const codeNotice = codeStatus === "checking"
    ? "正在检查邀请码…"
    : codeStatus === "error"
      ? "邀请码暂时无法验证，请重试。"
      : codeStatus === "used"
        ? "该邀请码已被使用，请填写新的邀请码。"
        : codeStatus === "invalid" && codeTouched
          ? (normalizeInviteCode(inviteCode) ? "邀请码无效，请检查后重试。" : "请输入邀请码。")
          : "";

  const run = async (action: () => Promise<void>) => {
    if (busy || preview) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const message = e instanceof Error ? e.message : authErrorText(e);
      if (message.includes("已被使用")) setCodeStatus("used");
      else if (message.includes("邀请码无效") || message.includes("有效的邀请码"))
        setCodeStatus("invalid");
      else setError(message);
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
      const status = await inspectCode(inviteCode);
      if (status !== "available") return;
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
      const status = await inspectCode(inviteCode);
      if (status !== "available") return;
      onAuthenticated(await claimWithInviteCode(inviteCode));
    });

  const panelIntro = (
    <div className="buddy-auth-intro" aria-hidden="true">
      <p className="account-wordmark">
        <img src="/images/buddy-mark.svg" alt="" width={30} height={30} />
        保宝
      </p>
      <h2 className="buddy-auth-headline">
        把每次沟通，
        <br />
        变成下一步行动。
      </h2>
      <p className="buddy-auth-lede">
        整理聊天记录，掌握客户进展和续费日期。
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

  const heading = mode === "auth" ? (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">{tab === "login" ? "欢迎回来" : "创建账号"}</h2>
      {preview && <p className="buddy-auth-lead">本地预览，不接收账号和密码。</p>}
    </div>
  ) : mode === "recovery" ? (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">设置新密码</h2>
    </div>
  ) : (
    <div className="buddy-auth-heading">
      <h2 className="buddy-auth-greeting">激活账号</h2>
    </div>
  );

  const selectTab = (next: "login" | "register") => {
    setTab(next);
    setError("");
    setNotice("");
  };
  const returnToPreview = (
    <Button variant="primary" className="w-full" onClick={() => window.location.reload()}>
      返回本地预览
    </Button>
  );

  const inviteCodeField = (
    <>
      <Field label="邀请码">
        <Input
          readOnly={preview}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          value={inviteCode}
          aria-invalid={codeStatus === "invalid" || codeStatus === "used"}
          aria-describedby={codeNotice ? "invite-code-status" : undefined}
          onChange={(e) => {
            setInviteCode(e.target.value.toUpperCase());
            setCodeStatus("idle");
            setCodeTouched(false);
            setError("");
          }}
          onBlur={() => void inspectCode(inviteCode)}
          placeholder="MC-ABCDEF123456"
        />
      </Field>
      {codeNotice && (
        <p
          id="invite-code-status"
          role={codeStatus === "checking" ? "status" : "alert"}
          className={codeStatus === "used" || codeStatus === "invalid" || codeStatus === "error"
            ? "buddy-auth-error"
            : "buddy-auth-notice"}
        >
          {codeNotice}
        </p>
      )}
      {codeStatus === "error" && (
        <Button
          variant="text"
          className="buddy-auth-text-action"
          onClick={() => void inspectCode(inviteCode)}
        >
          重试验证
        </Button>
      )}
    </>
  );

  return (
    <main className="buddy-auth account-access">
      <section className="buddy-auth-panel" aria-label={mode === "recovery" ? "设置新密码" : mode === "invite" ? "激活账号" : "账号登录与注册"}>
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
                placeholder="至少 6 位"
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
            <div
              className="buddy-auth-tabs"
              role="tablist"
              aria-label="登录或注册"
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === "Home" ? "login" : event.key === "End" ? "register"
                  : tab === "login" ? "register" : "login";
                selectTab(next);
                document.getElementById("auth-" + next)?.focus();
              }}
            >
              <Button
                variant="plain"
                role="tab"
                id="auth-login"
                aria-controls="auth-form"
                tabIndex={tab === "login" ? 0 : -1}
                aria-selected={tab === "login"}
                onClick={() => selectTab("login")}
              >
                登录
              </Button>
              <Button
                variant="plain"
                role="tab"
                id="auth-register"
                aria-controls="auth-form"
                tabIndex={tab === "register" ? 0 : -1}
                aria-selected={tab === "register"}
                onClick={() => selectTab("register")}
              >
                注册
              </Button>
            </div>

            {notice && <p role="status" className="buddy-auth-notice">{notice}</p>}

            {tab === "login" ? (
              <form
                key={tab}
                role="tabpanel"
                id="auth-form"
                aria-labelledby="auth-login"
                className="buddy-auth-fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLogin();
                }}
              >
                <Field label="邮箱">
                  <Input
                    readOnly={preview}
                    type="email"
                    autoComplete={preview ? "off" : "email"}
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
                    readOnly={preview}
                    autoComplete={preview ? "off" : "current-password"}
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
                {preview ? returnToPreview : <Button
                  variant="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? "登录中…" : "登录"}
                </Button>}
                <Button
                  variant="text"
                  className="buddy-auth-text-action"
                  onClick={() => void handleReset()}
                  disabled={preview || busy || !loginEmail}
                >
                  忘记密码？发送重置邮件
                </Button>
              </form>
            ) : (
              <form
                key={tab}
                role="tabpanel"
                id="auth-form"
                aria-labelledby="auth-register"
                className="buddy-auth-fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRegister();
                }}
              >
                <Field label="邮箱">
                  <Input
                    readOnly={preview}
                    type="email"
                    autoComplete={preview ? "off" : "email"}
                    required
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Field label="密码">
                  <PasswordInput
                    readOnly={preview}
                    placeholder="至少 6 位"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                  />
                </Field>
                {inviteCodeField}
                {error && <p role="alert" className="buddy-auth-error">{error}</p>}
                {preview ? returnToPreview : <Button
                  variant="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? "注册中…" : "注册"}
                </Button>}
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
              {email} 尚未完成注册，请填写邀请码完成激活。
            </p>
            {inviteCodeField}
            {error && <p role="alert" className="buddy-auth-error">{error}</p>}
            <Button
              variant="primary"
              type="submit"
              className="w-full"
              disabled={busy}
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
