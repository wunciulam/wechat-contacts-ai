/**
 * 账号服务：注册、登录、邀请链接激活、登出、改密、重置密码与数据空间绑定。
 */
import { supabase } from "./supabaseService";
import { authErrorText } from "./authErrorText";
import {
  getStoredSpaceForUser,
  resetCurrentSpace,
  setCurrentSpace,
} from "./appSpace";

import { buildInviteLink, captureInviteLink, clearInviteLink, getPendingInviteToken, isInviteToken, REGISTRATION_URL } from "./inviteLinks";

export type AuthStatus =
  | "loading"
  | "signedOut"
  | "needsInvite"
  | "recovery"
  | "signedIn";

export interface AuthState {
  status: AuthStatus;
  email: string;
}

const LAST_USER_KEY = "auth_last_user_id";
const SHARED_CACHE_PREFIXES = [
  "wechat-contacts",
  "wechat-categories",
  "wechat_app_id",
  "followup-daily:",
];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const readLocal = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeLocal = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
};

const removeLocal = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
};

/** 换账号登录时清掉上一账号的本地缓存，避免数据串页 */
const clearSharedCachesFor = (userId: string): void => {
  const lastUser = readLocal(LAST_USER_KEY);
  if (!lastUser || lastUser === userId) {
    writeLocal(LAST_USER_KEY, userId);
    return;
  }
  for (let i = 0; i < localStorage.length; ) {
    const key = localStorage.key(i);
    if (key && SHARED_CACHE_PREFIXES.some((p) => key.startsWith(p))) {
      removeLocal(key);
    } else {
      i += 1;
    }
  }
  writeLocal(LAST_USER_KEY, userId);
};

/** 重置密码邮件链接带 type=recovery，进入改密页而不是直接登录 */
export const isPasswordRecoveryLink = (): boolean => {
  try {
    return window.location.hash.includes("type=recovery");
  } catch {
    return false;
  }
};

const clearRecoveryHash = (): void => {
  try {
    if (window.location.hash.includes("type=recovery")) {
      history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  } catch {
    // ignore
  }
};

const callEnsureUserSpace = async (): Promise<{ ok: true; appId: string } | { ok: false; code: string; message: string }> => {
  const { data, error } = await supabase.rpc("ensure_user_space", {
    p_code: null,
  });
  if (error) {
    return {
      ok: false,
      code: error.code || "",
      message: authErrorText(error),
    };
  }
  return { ok: true, appId: String(data) };
};

/** 从数据库读取账号绑定的数据空间；数据库为准，本地缓存仅作断网兜底 */
const readBoundSpace = async (userId: string): Promise<string | null> => {
  try {
    const { data, error } = await supabase
      .from("user_spaces")
      .select("app_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data?.app_id) return null;
    return data.app_id;
  } catch {
    return null;
  }
};

/** 登录后绑定数据空间；已绑定直接复用，未绑定则要求邀请链接 */
const activateSession = async (session: {
  user: { id: string; email?: string };
}): Promise<AuthState> => {
  const user = session.user;
  const email = user.email || "";
  clearSharedCachesFor(user.id);

  const bound = await readBoundSpace(user.id);
  if (bound) {
    setCurrentSpace(user.id, bound);
    return { status: "signedIn", email };
  }

  const stored = getStoredSpaceForUser(user.id);
  if (stored) {
    setCurrentSpace(user.id, stored);
    return { status: "signedIn", email };
  }

  const claimed = await callEnsureUserSpace();
  if (claimed.ok === true) {
    setCurrentSpace(user.id, claimed.appId);
    return { status: "signedIn", email };
  }
  // 网络异常时不强制登出，先按未激活处理，可重试
  return { status: "needsInvite", email };
};

export const bootstrap = async (): Promise<AuthState> => {
  captureInviteLink();
  removeLocal("pending_invite_code");
  if (import.meta.env.VITE_AUTH_BYPASS === "1") {
    const appId = import.meta.env.VITE_APP_ID || "followup-workbench-local";
    setCurrentSpace("local-dev", appId);
    return { status: "signedIn", email: "本地预览" };
  }
  if (!supabase?.auth) {
    return { status: "signedOut", email: "" };
  }
  if (isPasswordRecoveryLink()) {
    return { status: "recovery", email: "" };
  }
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    return activateSession(data.session);
  }
  return { status: "signedOut", email: "" };
};

export const signIn = async (
  email: string,
  password: string,
): Promise<AuthState> => {
  if (!EMAIL_PATTERN.test(email.trim())) throw new Error("邮箱格式不正确。");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(authErrorText(error));
  if (!data.session) {
    throw new Error("请先到邮箱点击确认链接，再登录。");
  }
  return activateSession(data.session);
};

export const validateInviteLink = async (token: string): Promise<boolean> => {
  if (!isInviteToken(token)) return false;
  const { data, error } = await supabase.rpc("validate_invite_link", { p_token: token });
  if (error) throw new Error("邀请链接暂时无法验证，请重试。");
  return data === true;
};

export const signUp = async (
  email: string,
  password: string,
): Promise<AuthState> => {
  if (!EMAIL_PATTERN.test(email.trim())) throw new Error("邮箱格式不正确。");
  if (password.length < 6) throw new Error("密码至少需要 6 位。");
  const token = getPendingInviteToken();
  if (!token) throw new Error("请通过好友分享的邀请链接注册。");
  if (!await validateInviteLink(token)) throw new Error("邀请链接已失效，请向好友获取新链接。");
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { invite_token: token }, emailRedirectTo: REGISTRATION_URL },
  });
  if (error) throw new Error(authErrorText(error));
  // The database provisions the space at signup, including email-confirmation flows.
  // Confirmation on another device never depends on a code in this browser.
  clearInviteLink();
  if (!data.session) return { status: "signedOut", email: email.trim() };
  return activateSession(data.session);
};

/** Continue an older, unbound account using a link, or retry its server-side binding. */
export const claimWithInviteLink = async (): Promise<AuthState> => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: "signedOut", email: "" };
  const token = getPendingInviteToken();
  const result = token
    ? await supabase.rpc("activate_invite_link", { p_token: token })
    : await supabase.rpc("ensure_user_space", { p_code: null });
  if (result.error) throw new Error(authErrorText(result.error));
  setCurrentSpace(data.session.user.id, String(result.data));
  clearInviteLink();
  writeLocal(LAST_USER_KEY, data.session.user.id);
  return { status: "signedIn", email: data.session.user.email || "" };
};

export const sendPasswordReset = async (email: string): Promise<void> => {
  if (!EMAIL_PATTERN.test(email.trim())) throw new Error("邮箱格式不正确。");
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(authErrorText(error));
};

/** 重置邮件链接落地后，设置新密码完成找回 */
export const finishPasswordReset = async (
  newPassword: string,
): Promise<AuthState> => {
  if (newPassword.length < 6) throw new Error("密码至少需要 6 位。");
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) throw new Error(authErrorText(error));
  clearRecoveryHash();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: "signedOut", email: "" };
  return activateSession(data.session);
};

/** 登录后修改密码：先验证当前密码，再更新 */
export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  if (newPassword.length < 6) throw new Error("密码至少需要 6 位。");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const email = user?.email;
  if (!email) throw new Error("登录状态已失效，请重新登录。");
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyError) throw new Error("当前密码不正确。");
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(authErrorText(error));
};

export const canInviteFriends = async (): Promise<boolean> => {
  const { data, error } = await supabase.rpc("can_invite_friends");
  if (error) throw new Error(authErrorText(error));
  return data === true;
};

export const createInviteLink = async (): Promise<string> => {
  const { data, error } = await supabase.rpc("create_invite_link");
  if (error) throw new Error(authErrorText(error));
  return buildInviteLink(String(data));
};

export const signOut = async (): Promise<void> => {
  resetCurrentSpace();
  clearInviteLink();
  await supabase.auth.signOut();
};

export const onAuthStateChange = (
  callback: (event: string, signedIn: boolean) => void,
): (() => void) => {
  if (!supabase?.auth) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      callback(event, true);
    } else if (
      event === "SIGNED_OUT" ||
      (event !== "INITIAL_SESSION" && !session)
    ) {
      callback(event, false);
    } else if (event === "SIGNED_IN") {
      callback(event, true);
    }
  });
  return () => data.subscription.unsubscribe();
};
