import { supabase } from "./supabaseService";
import { resolveSpaceId } from "./appSpace";
import { expiryRenewalConfirmed, nextPayment as importNextPayment } from "./renewal";
import type { RenewalData } from "./renewal";
import type { Contact, NonRenewalDecision } from "../types";
// One PostgREST insert statement commits both rows together; rejected on any constraint failure.
export async function saveImport(data: RenewalData, contacts: Contact[]) {
  const appId = resolveSpaceId();
  if (!appId) throw new Error("数据空间尚未就绪，请刷新后重试");
  const { data: savedRows, error } = await supabase.from("app_data").upsert(
    [
      {
        app_id: appId,
        data_type: "renewal_v1",
        data,
        updated_at: new Date().toISOString(),
      },
      {
        app_id: appId,
        data_type: "contacts",
        data: contacts,
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: "app_id,data_type" },
  ).select("data_type,data");
  if (error) throw error;
  const saved=savedRows?.find(row=>row.data_type==='contacts')?.data;
  if(!Array.isArray(saved))throw new Error('未收到客户保存确认，请刷新核对。');
  return saved as Contact[];
}

export type PolicyMarkKind = 'contact' | 'expiry_contact' | 'payment' | 'renewal' | 'non_renewal';
export interface PolicyMarkResult { payments: import('./renewal').Payment[]; renewed?: boolean; renewedAtExpiryDate?: string | null; renewalConfirmedAt?: string | null; renewalHistory?: { date: string; at?: string }[]; nonRenewal?: NonRenewalDecision | null; reminderContacted?: {date: string; at: string} | null }
// Send only the selected installment; the database updates both projections atomically.
export async function savePolicyMark(policy: import('./renewal').ManagedPolicy, kind: PolicyMarkKind, date?: string, targetNote?: string | null, canonical?: import('./renewal').ManagedPolicy, paymentTarget?: '已缴费' | '未缴费'): Promise<PolicyMarkResult> {
  const appId = resolveSpaceId();
  if (!appId) throw new Error('数据空间尚未就绪，请刷新后重试');
  if (kind === 'renewal') date = date || policy.expiryDate;
  const displayedPayment = policy.payments.find(p => p.date === date);
  const payment = canonical ? canonical.payments?.find(p => p.date === date) : displayedPayment;
  const target = kind === 'non_renewal' ? targetNote ?? null : kind === 'renewal' ? true : (paymentTarget ?? (displayedPayment?.status === '已缴费' ? '未缴费' : '已缴费'));
  // Use the canonical stored JSON when available, not a joined UI projection
  // with synthetic/reconciled fields, for the RPC's expected-state check.
  if ((kind === 'payment' || kind === 'contact') && payment && displayedPayment && payment.status !== displayedPayment.status && (kind !== 'payment' || payment.status !== target)) {
    throw new Error('这期缴费记录已变化，请刷新后重试');
  }
  const seed = kind === 'expiry_contact' || kind === 'renewal' || kind === 'non_renewal' ? undefined : payment || (date ? { ...importNextPayment(policy), ...displayedPayment, date } : undefined);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase.rpc('mark_policy_installment_v1', {
      p_app_id: appId, p_policy_id: policy.id, p_kind: kind, p_date: date || null,
      p_expected: kind === 'non_renewal' ? policy.nonRenewal ?? null : kind === 'renewal' ? expiryRenewalConfirmed(policy) : payment || null,
      p_seed: seed || null,
      p_target: target,
    }).abortSignal(controller.signal);
    if (error) throw new Error(error.message || '保存失败，请重试');
    if (!Array.isArray(data?.payments) || (kind === 'expiry_contact' && data.reminderContacted?.date !== date)) throw new Error('未收到保存确认，请刷新核对。');
    if (kind === 'payment' && !data.payments.some((p: import('./renewal').Payment) => p.date === date && p.status === target)) throw new Error('未收到缴费状态确认，请刷新核对。');
    if (kind === 'renewal' && (data.renewed !== true || data.renewedAtExpiryDate !== date)) throw new Error('未收到本次续保确认，请刷新核对。');
    if (kind === 'non_renewal' && (targetNote == null ? data.nonRenewal !== null : data.nonRenewal?.note !== targetNote || !data.nonRenewal?.at)) throw new Error('未收到保存确认，请刷新核对。');
    return data;
  } catch (e) {
    if (controller.signal.aborted) throw new Error('保存超时，请刷新核对状态后重试。');
    throw e;
  } finally { clearTimeout(timeout); }
}

export async function deleteSelectedPolicies(contactId:string,policyIds:string[],requestId:string):Promise<string[]> {
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
 try {
  const appId = resolveSpaceId();
  if (!appId) throw new Error('数据空间尚未就绪，请刷新后重试');
  const {data,error}=await supabase.rpc('delete_selected_policies_v1',{p_app_id:appId,p_contact_id:contactId,p_policy_ids:policyIds,p_request_id:requestId}).abortSignal(controller.signal);
  if(error)throw new Error(error.message||'删除未保存，请重试。');
  if(!Array.isArray(data?.deletedIds))throw new Error('未收到删除确认，请刷新核对。');
  return data.deletedIds;
 }catch(e){if(controller.signal.aborted)throw new Error('删除超时，请核对或重试本次请求。');throw e;}
 finally{clearTimeout(timer);}
}
