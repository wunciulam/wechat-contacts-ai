/**
 * 账号服务：注册、登录、邀请码激活、登出与数据空间绑定。
 */
import { supabase } from "./supabaseService";
import { authErrorText } from "./authErrorText";
import {
  getStoredSpaceForUser,
  resetCurrentSpace,
  setCurrentSpace,
} from "./appSpace";

export type AuthStatus = "loading" | "signedOut" | "needsInvite" | "signedIn";

export interface AuthState {
  status: AuthStatus;
  email: string;
  /** needsInvite 或 signedOut 注册页携带的待使用邀请码 */
  pendingInviteCode?: string;
}

const LAST_USER_KEY = "auth_last_user_id";
const PENDING_INVITE_KEY = "pending_invite_code";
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

const callEnsureUserSpace = async (
  inviteCode?: string,
): Promise<{ ok: true; appId: string } | { ok: false; code: string; message: string }> => {
  const { data, error } = await supabase.rpc("ensure_user_space", {
    p_code: inviteCode || null,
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

/** 登录后绑定数据空间；已绑定直接复用，未绑定则要求邀请码 */
const activateSession = async (session: {
  user: { id: string; email?: string };
}): Promise<AuthState> => {
  const user = session.user;
  const email = user.email || "";
  clearSharedCachesFor(user.id);

  const stored = getStoredSpaceForUser(user.id);
  if (stored) {
    setCurrentSpace(user.id, stored);
    return { status: "signedIn", email };
  }

  const pendingCode = readLocal(PENDING_INVITE_KEY) || undefined;
  const claimed = await callEnsureUserSpace(pendingCode);
  if (claimed.ok === true) {
    setCurrentSpace(user.id, claimed.appId);
    removeLocal(PENDING_INVITE_KEY);
    return { status: "signedIn", email };
  }
  if (claimed.ok === false) {
    if (claimed.code === "PT403") {
      return { status: "needsInvite", email, pendingInviteCode: "" };
    }
    if (claimed.code === "PT409") {
      removeLocal(PENDING_INVITE_KEY);
      return { status: "needsInvite", email };
    }
  }
  // 网络异常时不强制登出，先按未激活处理，可重试
  return { status: "needsInvite", email };
};

export const bootstrap = async (): Promise<AuthState> => {
  if (import.meta.env.VITE_AUTH_BYPASS === "1") {
    const appId = import.meta.env.VITE_APP_ID || "followup-workbench-local";
    setCurrentSpace("local-dev", appId);
    return { status: "signedIn", email: "本地预览" };
  }
  if (!supabase?.auth) {
    return { status: "signedOut", email: "" };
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

export const signUp = async (
  email: string,
  password: string,
  inviteCode: string,
): Promise<AuthState> => {
  if (!EMAIL_PATTERN.test(email.trim())) throw new Error("邮箱格式不正确。");
  if (password.length < 6) throw new Error("密码至少需要 6 位。");
  if (!inviteCode.trim()) throw new Error("请输入邀请码。");
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(authErrorText(error));
  if (!data.session) {
    // 邮箱确认开启时：注册成功但尚未登录，邀请码留到确认后自动使用
    writeLocal(PENDING_INVITE_KEY, inviteCode.trim());
    return { status: "signedOut", email: email.trim() };
  }
  return activateSession(data.session);
};

/** 用已登录身份补交邀请码（激活中断、确认邮件后回来均走这里） */
export const claimWithInviteCode = async (
  inviteCode: string,
): Promise<AuthState> => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: "signedOut", email: "" };
  const user = data.session.user;
  const claimed = await callEnsureUserSpace(inviteCode.trim());
  if (claimed.ok === false) throw new Error(claimed.message);
  const appId: string = claimed.ok === true ? claimed.appId : "";
  setCurrentSpace(user.id, appId);
  removeLocal(PENDING_INVITE_KEY);
  writeLocal(LAST_USER_KEY, user.id);
  return { status: "signedIn", email: user.email || "" };
};

export const sendPasswordReset = async (email: string): Promise<void> => {
  if (!EMAIL_PATTERN.test(email.trim())) throw new Error("邮箱格式不正确。");
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(authErrorText(error));
};

export const signOut = async (): Promise<void> => {
  resetCurrentSpace();
  removeLocal(PENDING_INVITE_KEY);
  await supabase.auth.signOut();
};

export const onAuthStateChange = (
  callback: (event: string, signedIn: boolean) => void,
): (() => void) => {
  if (!supabase?.auth) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || (event !== "INITIAL_SESSION" && !session)) {
      callback(event, false);
    } else if (event === "SIGNED_IN") {
      callback(event, true);
    }
  });
  return () => data.subscription.unsubscribe();
};
