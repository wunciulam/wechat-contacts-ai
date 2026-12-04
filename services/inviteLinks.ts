/** Invitations are bearer links, not codes users need to enter. */
/** 正式注册地址与当前发布域名保持一致，避免分享链接指向旧站点。 */
const DEFAULT_REGISTRATION_URL = "https://baobao-46d.pages.dev/";
/** 业务测试在 Node 下运行，没有 import.meta.env，读取时需要容错。 */
function configuredRegistrationUrl(): string {
  try {
    return import.meta.env?.VITE_REGISTRATION_URL?.trim() || "";
  } catch {
    return "";
  }
}
export const REGISTRATION_URL = configuredRegistrationUrl() || DEFAULT_REGISTRATION_URL;
const STORAGE_KEY = "insurance-buddy:invitation";
export const isInviteToken = (token: string): boolean => /^[a-f0-9]{64}$/.test(token);

export function buildInviteLink(token: string): string {
  if (!isInviteToken(token)) throw new Error("邀请链接生成失败，请重试。");
  const url = new URL(REGISTRATION_URL);
  // Fragments aren't sent to the web server or in referrer headers.
  url.hash = new URLSearchParams({ invite: token }).toString();
  return url.href;
}

/** null: ordinary URL; empty string: malformed invitation. */
export function parseInviteToken(url: string): string | null {
  try {
    const params = new URLSearchParams(new URL(url).hash.slice(1));
    if (!params.has("invite")) return null;
    const tokens = params.getAll("invite");
    return tokens.length === 1 && isInviteToken(tokens[0]) ? tokens[0] : "";
  } catch { return null; }
}

let memoryToken = "";
export function captureInviteLink(): void {
  if (typeof window === "undefined") return;
  const token = parseInviteToken(window.location.href);
  if (token === null) return;
  memoryToken = token || "invalid";
  try { sessionStorage.setItem(STORAGE_KEY, memoryToken); } catch { /* memory fallback */ }
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  hash.delete("invite");
  url.hash = hash.toString();
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

export function getPendingInviteToken(): string {
  try { return sessionStorage.getItem(STORAGE_KEY) || memoryToken; }
  catch { return memoryToken; }
}

export function clearInviteLink(): void {
  memoryToken = "";
  try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* unavailable storage */ }
}
