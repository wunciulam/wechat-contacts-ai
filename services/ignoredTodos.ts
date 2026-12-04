/**
 * AI 待办的“忽略”记录。
 *
 * 待办由分析重新生成，若只存在内存里，刷新或再次分析后忽略过的项会重新出现。
 * 这里按客户存到当前浏览器，与 AI 设置一样属于设备级偏好，不改数据库结构。
 */
const KEY = "insurance-buddy:ignored-todos:";
const LIMIT = 200;

function storageKey(contactId: string) {
  return KEY + contactId;
}

export function readIgnoredTodos(contactId: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey(contactId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string" && Boolean(t.trim()))
      : [];
  } catch {
    return [];
  }
}

export function ignoreTodo(contactId: string, content: string): string[] {
  const value = content.trim();
  if (!value) return readIgnoredTodos(contactId);
  const next = [...new Set([...readIgnoredTodos(contactId), value])].slice(-LIMIT);
  try {
    localStorage.setItem(storageKey(contactId), JSON.stringify(next));
  } catch {
    /* 空间已满或被禁用时，本次忽略仍生效于当前界面 */
  }
  return next;
}

export function clearIgnoredTodos(contactId: string) {
  try {
    localStorage.removeItem(storageKey(contactId));
  } catch {
    /* ignore */
  }
}
