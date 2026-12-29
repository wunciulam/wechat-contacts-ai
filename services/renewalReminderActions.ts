import type { Contact, Policy } from "../types";
import { resolveSpaceId } from "./appSpace";
import { type ManagedPolicy } from "./renewal";
import { getRenewalSnapshot, loadRenewalSnapshot, rememberRenewalSnapshot } from "./renewalCache";
import { savePolicyMark, type PolicyMarkKind, type PolicyMarkResult } from "./renewalStorage";

export interface ReminderActionTarget {
  policy: ManagedPolicy;
  type: "payment" | "renewal";
  date: string;
  amount: string;
  estimated?: boolean;
}
export type SavedPolicyPatch = <T extends Policy>(policy: T) => T;

export function reminderContacted(policy: ManagedPolicy, item: { date: string; type: "payment" | "renewal" }) {
  if (policy.reminderContacted?.date === item.date) return true;
  return item.type === "payment" && Boolean(
    policy.payments?.find((payment) => payment.date === item.date)?.contactedAt,
  );
}

export function patchPolicyContacts(contacts: Contact[], patch: SavedPolicyPatch) {
  let changed = false;
  const next = contacts.map(contact => {
    const policies = contact.policies?.map(patch);
    if (!policies?.some((p, index) => p !== contact.policies![index])) return contact;
    changed = true;
    return { ...contact, policies };
  });
  return changed ? next : contacts;
}

export function confirmedPolicyPatch(policyId: string, kind: PolicyMarkKind, result: PolicyMarkResult): SavedPolicyPatch {
  return policy => {
    if (policy.id !== policyId) return policy;
    if (kind === "expiry_contact") return { ...policy, reminderContacted: result.reminderContacted };
    if (kind === "non_renewal") return { ...policy, nonRenewal: result.nonRenewal ?? null };
    if (kind === "renewal") return { ...policy, renewed: Boolean(result.renewed), renewedAtExpiryDate: result.renewedAtExpiryDate, renewalConfirmedAt: result.renewalConfirmedAt, renewalHistory: result.renewalHistory };
    return { ...policy, payments: result.payments };
  };
}

export async function markOnePolicy(policy: ManagedPolicy, kind: PolicyMarkKind, date?: string, targetNote?: string | null, paymentTarget?: "已缴费" | "未缴费") {
  const account = resolveSpaceId();
  if (!getRenewalSnapshot()) await loadRenewalSnapshot();
  if (!account || resolveSpaceId() !== account) throw new Error("数据空间已变化，请重新加载。");
  const canonical = getRenewalSnapshot()?.policies.find(p => p.id === policy.id);
  const result = await savePolicyMark(policy, kind, date, targetNote, canonical, paymentTarget);
  if (resolveSpaceId() !== account) throw new Error("数据空间已变化，请重新加载。");
  const patch = confirmedPolicyPatch(policy.id, kind, result);
  // Read the snapshot on completion, not on click: another row may have already saved.
  const snapshot = getRenewalSnapshot()!;
  const policies = snapshot.policies.some(p => p.id === policy.id)
    ? snapshot.policies.map(patch) : [...snapshot.policies, patch(policy)];
  const data = { ...snapshot, policies };
  rememberRenewalSnapshot(data);
  return { patch, data };
}

export function markReminderContacted(target: ReminderActionTarget) {
  return markOnePolicy(target.policy, target.type === "payment" ? "contact" : "expiry_contact", target.date);
}

export function markReminderPaid(target: ReminderActionTarget) {
  return markOnePolicy(target.policy, target.type, target.date, undefined, "已缴费");
}
