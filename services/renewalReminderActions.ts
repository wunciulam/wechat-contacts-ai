import type { Contact } from "../types";
import {
  mergePolicies,
  migrate,
  nextPayment,
  projectContacts,
  type ManagedPolicy,
  type RenewalData,
} from "./renewal";
import { getRenewalSnapshot, loadRenewalSnapshot } from "./renewalCache";
import { saveImport, savePolicyMark } from "./renewalStorage";

export interface ReminderActionTarget {
  policy: ManagedPolicy;
  type: "payment" | "renewal";
  date: string;
  amount: string;
  estimated?: boolean;
}

export function reminderContacted(policy: ManagedPolicy, item: { date: string; type: "payment" | "renewal" }) {
  if (policy.reminderContacted?.date === item.date) return true;
  if (item.type !== "payment") return false;
  return Boolean(
    policy.payments?.find((payment) => payment.date === item.date)?.contactedAt,
  );
}

async function currentSnapshot(): Promise<RenewalData> {
  const cached = getRenewalSnapshot();
  if (cached) return cached;
  try {
    return await loadRenewalSnapshot(true);
  } catch {
    throw new Error("续费数据未同步，请重试。");
  }
}

// Contact marks are stored in the existing renewal JSON (payment.contactedAt for
// installments, reminderContacted for expiry reminders) so no migration is needed.
export async function markReminderContacted(
  target: ReminderActionTarget,
  allContacts: Contact[],
) {
  const snapshot = await currentSnapshot();
  const at = new Date().toISOString();
  const full = mergePolicies(snapshot.policies, migrate(allContacts));
  const updated = full.map((policy) => {
    if (policy.id !== target.policy.id) return policy;
    const payments = [...(policy.payments || [])];
    if (target.type === "payment") {
      const index = payments.findIndex(
        (payment) => payment.date === target.date,
      );
      if (index >= 0) {
        payments[index] = { ...payments[index], contactedAt: at };
      } else {
        const next = nextPayment(policy);
        payments.push({
          date: target.date,
          amount: target.amount || next?.amount || "",
          status: "未缴费",
          ...(target.estimated ? { estimated: true } : {}),
          ...(next?.amountReference ? { amountReference: true } : {}),
          contactedAt: at,
        });
      }
    }
    return {
      ...policy,
      payments,
      reminderContacted: { date: target.date, at },
    };
  });
  const data: RenewalData = { ...snapshot, policies: updated };
  const contacts = await saveImport(data, projectContacts(allContacts, updated));
  return { data, contacts };
}

export async function markReminderPaid(
  target: ReminderActionTarget,
  allContacts: Contact[],
) {
  const snapshot = await currentSnapshot();
  const result = await savePolicyMark(
    target.policy,
    target.type === "renewal" ? "renewal" : "payment",
    target.type === "payment" ? target.date : undefined,
  );
  const change = (policy: ManagedPolicy): ManagedPolicy =>
    policy.id === target.policy.id
      ? {
          ...policy,
          payments: result.payments,
          ...(target.type === "renewal"
            ? { renewed: Boolean(result.renewed) }
            : {}),
        }
      : policy;
  const full = mergePolicies(snapshot.policies, migrate(allContacts));
  const data: RenewalData = { ...snapshot, policies: full.map(change) };
  const contacts = allContacts.map((contact) =>
    contact.policies?.some((policy) => policy.id === target.policy.id)
      ? { ...contact, policies: contact.policies.map(change) }
      : contact,
  );
  return { data, contacts };
}