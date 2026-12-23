/**
 * 当前数据空间。
 *
 * 登录后由 authService 调 setCurrentSpace 写入该账号绑定的 app_id，
 * 未登录（验收页、本地预览）时回退到 VITE_APP_ID，保持旧行为。
 */

const legacyConfiguredAppId = import.meta.env.VITE_APP_ID || '';

let currentAppId: string | null = null;
let currentUserId: string | null = null;
export const getBoundSpaceIdentity = () => ({ userId: currentUserId, appId: currentAppId });

const spaceKeyForUser = (userId: string) => `wechat_app_id:${userId}`;

export const setCurrentSpace = (userId: string, appId: string): void => {
  currentAppId = appId;
  currentUserId = userId;
  try {
    localStorage.setItem(spaceKeyForUser(userId), appId);
  } catch {
    // 本地存储不可用时仅保留内存值
  }
};

export const getStoredSpaceForUser = (userId: string): string | null => {
  try {
    return localStorage.getItem(spaceKeyForUser(userId));
  } catch {
    return null;
  }
};

export const resetCurrentSpace = (): void => {
  currentAppId = null;
  currentUserId = null;
};

export const resolveSpaceId = (): string | null => {
  if (currentAppId) return currentAppId;
  return legacyConfiguredAppId || null;
};
