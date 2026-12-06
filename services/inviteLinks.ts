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
const STORAGE_KEY = "insurance-buddy:invite-code";
const INVITE_CODE_PATTERN = /^MC-[A-Z0-9]{8,16}$/;

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isInviteCode(code: string): boolean {
  return INVITE_CODE_PATTERN.test(normalizeInviteCode(code));
}

export function buildInviteLink(code: string): string {
  const normalized = normalizeInviteCode(code);
  if (!isInviteCode(normalized)) throw new Error("邀请链接生成失败，请重试。");
  const url = new URL(REGISTRATION_URL);
  // Fragments aren't sent to the web server or in referrer headers.
  url.hash = new URLSearchParams({ invite: normalized }).toString();
  return url.href;
}

/** null: ordinary URL; empty string: malformed invitation. */
export function parseInviteCode(url: string): string | null {
  try {
    const params = new URLSearchParams(new URL(url).hash.slice(1));
    if (!params.has("invite")) return null;
    const codes = params.getAll("invite");
    const code = normalizeInviteCode(codes[0] || "");
    return codes.length === 1 && isInviteCode(code) ? code : "";
  } catch { return null; }
}

let memoryCode = "";
export function captureInviteCode(): void {
  if (typeof window === "undefined") return;
  const code = parseInviteCode(window.location.href);
  if (code === null) return;
  memoryCode = code || "invalid";
  try { sessionStorage.setItem(STORAGE_KEY, memoryCode); } catch { /* memory fallback */ }
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  hash.delete("invite");
  url.hash = hash.toString();
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

export function getPendingInviteCode(): string {
  try { return sessionStorage.getItem(STORAGE_KEY) || memoryCode; }
  catch { return memoryCode; }
}

export function clearInviteCode(): void {
  memoryCode = "";
  try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* unavailable storage */ }
}
