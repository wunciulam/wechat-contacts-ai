import { supabase } from './supabaseService';
import { resolveSpaceId } from './appSpace';
import { emptyData, type RenewalData } from './renewal';

// Share the successful snapshot across workspace mounts in this browser session.
let snapshot: RenewalData | undefined;
let loadedAt = 0;
let snapshotSpace: string | null = null;
let pendingSpace: string | null = null;
let pending: Promise<RenewalData> | undefined;
const listeners = new Set<(data: RenewalData) => void>();

export function getRenewalSnapshot() {
  return snapshotSpace === resolveSpaceId() ? snapshot : undefined;
}

export function hasFreshRenewalSnapshot() {
  return Boolean(getRenewalSnapshot() && Date.now() - loadedAt < 30_000);
}

export function rememberRenewalSnapshot(data: RenewalData) {
  snapshot = data;
  snapshotSpace = resolveSpaceId();
  loadedAt = Date.now();
  listeners.forEach(listener => listener(data));
}

export function subscribeRenewalSnapshot(listener: (data: RenewalData) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function loadRenewalSnapshot(force = false): Promise<RenewalData> {
  const appId = resolveSpaceId();
  if (pending && pendingSpace === appId) return pending;
  if (!force && hasFreshRenewalSnapshot()) return Promise.resolve(snapshot!);

  const startingSnapshot = getRenewalSnapshot();
  const request = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      if (!appId) throw new Error('缺少保单数据连接配置');
      const { data: row, error } = await supabase.from('app_data')
        .select('data').eq('app_id', appId).eq('data_type', 'renewal_v1')
        .abortSignal(controller.signal).maybeSingle();
      if (error) throw error;
      const data = row?.data ?? { ...emptyData, policies: [], imports: [] };
      if (!Array.isArray(data.policies) || !Array.isArray(data.imports) || !data.settings) {
        throw new Error('续期数据格式异常');
      }
      // A read in flight may predate a confirmed mutation. Do not undo the confirmation.
      if (resolveSpaceId() !== appId) throw Error("数据空间已变化，请重新加载。");
      const latest = getRenewalSnapshot();
      if (latest && latest !== startingSnapshot) return latest;
      rememberRenewalSnapshot(data);
      return data;
    } finally {
      clearTimeout(timeout);
    }
  };
  pendingSpace = appId;
  const thisRequest = request().finally(() => {
    if (pending === thisRequest) { pending = undefined; pendingSpace = null; }
  });
  pending = thisRequest;
  return thisRequest;
}
