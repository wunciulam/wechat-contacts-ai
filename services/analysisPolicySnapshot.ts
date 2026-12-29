import { supabase } from './supabaseService';
import { getBoundSpaceIdentity, resolveSpaceId } from './appSpace';
import { getRenewalSnapshot } from './renewalCache';
import type { ManagedPolicy } from './renewal';

export const analysisSpace = () => JSON.stringify([getBoundSpaceIdentity().userId, resolveSpaceId()]);
const reads = new Map<string,Promise<ManagedPolicy[]>>();

// Analysis does not consume imports, payment reminders or account settings.
// Read only the policy array; legacy snapshots without unrelated keys are valid.
export function readAnalysisPolicies(): Promise<ManagedPolicy[]> {
  const appId = resolveSpaceId(), scope = analysisSpace();
  if (!appId || !getBoundSpaceIdentity().userId) return Promise.reject(Error("请先登录保宝，再更新分析。"));
  const pending = reads.get(scope);
  if (pending) return pending;
  const starting = getRenewalSnapshot();
  const read = async () => {
    const ctl = new AbortController(), timer = setTimeout(()=>ctl.abort(), 12000);
    try {
      const {data, error} = await supabase.from('app_data').select('policies:data->policies')
        .eq('app_id', appId).eq('data_type', 'renewal_v1').abortSignal(ctl.signal).maybeSingle();
      if (scope !== analysisSpace()) throw Error("账号已切换，请重新打开客户。");
      if (error) throw Error(error.code === "42501" || error.code === "PGRST301"
        ? "无权读取保单，请重新登录后重试。" : "关联保单未同步，请点更新分析重试。");
      const newer = getRenewalSnapshot();
      if (newer && newer !== starting) return newer.policies;
      if (data === null) return []; // no renewal row; attached policies still come from the contact
      if (!Array.isArray(data?.policies)) throw Error("关联保单数据不完整，请重试。");
      if (!data.policies.every(p=>p && typeof p==="object" && !Array.isArray(p) && typeof p.id==="string")) throw Error("关联保单数据不完整，请重试。");
      return data.policies as unknown as ManagedPolicy[];
    } finally { clearTimeout(timer); }
  };
  const result = read().finally(()=>{ if (reads.get(scope)===result) reads.delete(scope); });
  reads.set(scope,result);
  return result;
}
