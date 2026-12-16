import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Bell, ChevronUp } from "lucide-react";
import Button from "./ui/Button";
import {
  PaymentDate,
  formatMoney,
  policyCurrency,
} from "./PolicyPaymentSummary";
import type { Contact } from "../types";
import {
  dueItems,
  mergePolicies,
  migrate,
  nextPayment,
  today,
  type ManagedPolicy,
} from "../services/renewal";
import {
  getRenewalSnapshot,
  loadRenewalSnapshot,
  rememberRenewalSnapshot,
  subscribeRenewalSnapshot,
} from "../services/renewalCache";
import { isPreviewDataMode } from "../services/previewData";
import {
  buildRenewalReminder,
  cardTail,
  renewalChannel,
} from "../services/renewalReminder";
import {
  markReminderContacted,
  markReminderPaid,
  reminderContacted,
  type ReminderActionTarget,
} from "../services/renewalReminderActions";
import { copyText } from "../services/clipboard";
import { notify } from "../services/notifications";

type DueItem = ReturnType<typeof dueItems>[number];
type ReminderGroup = {
  key: string;
  contact?: Contact;
  name: string;
  items: DueItem[];
};

// One row per policy: the payment date is more actionable than a duplicate
// expiry row when both fall inside the reminder window.
function reminderItems(policies: ManagedPolicy[]) {
  const byPolicy = new Map<string, DueItem>();
  for (const item of dueItems(policies)) {
    const existing = byPolicy.get(item.policy.id);
    if (!existing || (item.type === "payment" && existing.type !== "payment"))
      byPolicy.set(item.policy.id, item);
  }
  return [...byPolicy.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Group reminders by customer so one person's several policies stay together.
function reminderGroups(items: DueItem[], contacts: Contact[]): ReminderGroup[] {
  const groups = new Map<string, ReminderGroup>();
  for (const item of items) {
    const contact =
      contacts.find((c) => c.id === item.policy.applicantId) ||
      contacts.find((c) => c.id === item.policy.insuredId);
    const name =
      contact?.remarkName ||
      contact?.nickname ||
      item.policy.applicant ||
      item.policy.insured ||
      "客户待补充";
    const key =
      contact?.id ||
      `name:${item.policy.applicant || item.policy.insured || item.policy.id}`;
    const group = groups.get(key) || { key, contact, name, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.items[0].date.localeCompare(b.items[0].date),
  );
}

function channelLabel(policy: ManagedPolicy) {
  const bank = policy.paymentBank?.trim() || "";
  const tail = cardTail(policy.paymentAccount);
  if (bank && tail) return `${bank} 尾号 ${tail}`;
  if (bank) return bank;
  if (tail) return `尾号 ${tail}`;
  return "短信链接续期";
}

function targetOf(item: DueItem): ReminderActionTarget {
  return {
    policy: item.policy,
    type: item.type,
    date: item.date,
    amount: item.amount,
    estimated: item.estimated,
  };
}

export default function RenewalReminderPanel({
  contacts,
  allContacts,
  onContacts,
  beforeSave,
  onOpenCustomer,
  sectionRef,
  onBackToTasks,
}: {
  contacts: Contact[];
  allContacts: Contact[];
  onContacts: (contacts: Contact[]) => void;
  beforeSave?: () => Promise<unknown>;
  sectionRef: React.Ref<HTMLElement>;
  onBackToTasks: () => void;
  onOpenCustomer?: (contact: Contact) => void;
}) {
  const headingId = useId();
  const cached = getRenewalSnapshot();
  const [snapshotPolicies, setSnapshotPolicies] = useState<
    ManagedPolicy[] | null
  >(cached?.policies ?? null);
  const [loading, setLoading] = useState(!cached && !isPreviewDataMode());
  const [syncFailed, setSyncFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState<{
    id: string;
    action: "contact" | "paid";
  } | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isPreviewDataMode()) {
      setLoading(false);
      return;
    }
    let active = true;
    const apply = (policies: ManagedPolicy[]) => {
      if (!active) return;
      setSnapshotPolicies(policies);
      setSyncFailed(false);
      setLoading(false);
    };
    const unsubscribe = subscribeRenewalSnapshot((data) =>
      apply(data.policies),
    );
    setLoading(!cached || retry > 0);
    setSyncFailed(false);
    loadRenewalSnapshot(retry > 0)
      .then((data) => apply(data.policies))
      .catch(() => {
        if (!active) return;
        setSyncFailed(true);
        setLoading(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [retry]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const policies = useMemo(() => {
    const visible = new Set(contacts.map((contact) => contact.id));
    const fromSnapshot = (snapshotPolicies || []).filter(
      (policy) =>
        visible.has(policy.applicantId || "") ||
        visible.has(policy.insuredId || ""),
    );
    return mergePolicies(fromSnapshot, migrate(contacts));
  }, [snapshotPolicies, contacts]);

  const items = useMemo(() => reminderItems(policies), [policies]);
  const groups = useMemo(
    () => reminderGroups(items, contacts),
    [items, contacts],
  );
  const now = today();
  const pending = Boolean(saving);
  const contactFor = (policy: ManagedPolicy) =>
    contacts.find((c) => c.id === policy.applicantId) ||
    contacts.find((c) => c.id === policy.insuredId);

  async function copyReminder(item: DueItem) {
    const policy = item.policy;
    const contact = contactFor(policy);
    const rawAmount = item.type === "renewal" ? policy.premium : item.amount;
    const formatted = rawAmount
      ? formatMoney(rawAmount, policyCurrency(policy))
      : "";
    try {
      await copyText(
        buildRenewalReminder({
          contactName:
            contact?.remarkName || policy.applicant || policy.insured || "",
          productName: policy.productName,
          type: item.type,
          date: item.date,
          today: now,
          amountText: formatted === "待补充" ? "" : formatted,
          estimated: item.estimated,
          reference:
            item.type === "payment" &&
            Boolean(nextPayment(policy)?.amountReference),
          bank: policy.paymentBank,
          account: policy.paymentAccount,
        }),
      );
      setCopiedId(policy.id);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopiedId(null), 1800);
    } catch {
      notify("复制失败，请重试。", { tone: "error" });
    }
  }

  async function saveContacted(item: DueItem) {
    if (saving) return;
    setSaving({ id: item.policy.id, action: "contact" });
    try {
      await beforeSave?.();
      const { data, contacts: saved } = await markReminderContacted(
        targetOf(item),
        allContacts,
      );
      rememberRenewalSnapshot(data);
      onContacts(saved);
      notify("已记录联系");
    } catch (e) {
      notify(e instanceof Error ? e.message : "联系记录未保存，请重试。", {
        tone: "error",
      });
    } finally {
      setSaving(null);
    }
  }

  async function savePaid(item: DueItem) {
    if (saving) return;
    setSaving({ id: item.policy.id, action: "paid" });
    try {
      await beforeSave?.();
      const { data, contacts: saved } = await markReminderPaid(
        targetOf(item),
        allContacts,
      );
      rememberRenewalSnapshot(data);
      onContacts(saved);
      notify("已记录续费");
    } catch (e) {
      notify(e instanceof Error ? e.message : "续费未保存，请重试。", {
        tone: "error",
      });
    } finally {
      setSaving(null);
    }
  }

  return (
    <section
      className="followup-panel followup-renewal"
      aria-labelledby={headingId}
      ref={sectionRef}
      tabIndex={-1}
    >
      <div className="followup-module-heading">
        <Bell size={16} aria-hidden="true" />
        <h3 id={headingId}>续费提醒</h3>
        {items.length ? <span>{items.length} 份待处理</span> : null}
        <Button variant="plain" className="queue-jump" onClick={onBackToTasks}>
          回到待办 <ChevronUp size={16} />
        </Button>
      </div>
      {items.length ? (
        <div className="followup-renewal-list">
          {groups.map((group) => (
            <section className="followup-renewal-group" key={group.key}>
              <div className="followup-renewal-group-head">
                {group.contact && onOpenCustomer ? (
                  <Button
                    variant="plain"
                    className="followup-renewal-name"
                    onClick={() => onOpenCustomer(group.contact!)}
                  >
                    <strong>{group.name}</strong>
                  </Button>
                ) : (
                  <strong className="followup-renewal-name">
                    {group.name}
                  </strong>
                )}
                <span>{group.items.length} 份保单</span>
              </div>
              {group.items.map((item) => {
                const policy = item.policy;
                const channel = renewalChannel(
                  policy.paymentBank,
                  policy.paymentAccount,
                );
                const reference =
                  item.type === "payment" &&
                  Boolean(nextPayment(policy)?.amountReference);
                const rawAmount =
                  item.type === "renewal" ? policy.premium : item.amount;
                const formatted = rawAmount
                  ? formatMoney(rawAmount, policyCurrency(policy))
                  : "";
                const amountText = formatted === "待补充" ? "" : formatted;
                const id = policy.id;
                const busy = saving?.id === id;
                const contacted = reminderContacted(policy, item);
                const name = group.name;
                const product = policy.productName || "保单";
                return (
                  <article
                    key={id}
                    className="followup-renewal-row"
                    data-renewal-type={item.type}
                    data-renewal-channel={channel}
                  >
                    <div className="followup-renewal-product">
                      {policy.productName || "保单信息待补充"}
                    </div>
                    <div className="followup-renewal-due">
                      <small>
                        {item.type === "renewal" ? "到期日" : "缴费日"}
                      </small>
                      <PaymentDate
                        date={item.date}
                        estimated={item.estimated}
                        kind={item.type}
                      />
                    </div>
                    <div className="followup-renewal-pay">
                      <small>
                        {item.type === "renewal"
                          ? "上期保费"
                          : reference
                            ? "参考保费"
                            : "下期保费"}
                      </small>
                      <strong>{amountText || "待补充"}</strong>
                      <span
                        className={
                          channel === "sms"
                            ? "followup-renewal-channel followup-renewal-sms"
                            : "followup-renewal-channel"
                        }
                      >
                        {channelLabel(policy)}
                      </span>
                    </div>
                    <div className="followup-renewal-action">
                      <Button
                        size="sm"
                        aria-label={`复制 ${name} ${product} 的续费提醒`}
                        onClick={() => void copyReminder(item)}
                      >
                        {copiedId === id ? "已复制" : "复制提醒"}
                      </Button>
                      <Button
                        size="sm"
                        disabled={pending || contacted}
                        aria-label={
                          contacted
                            ? `${name} ${product} 已记录联系`
                            : `标记 ${name} ${product} 已联系`
                        }
                        onClick={() => void saveContacted(item)}
                      >
                        {busy && saving?.action === "contact"
                          ? "处理中…"
                          : contacted
                            ? "已联系"
                            : "标记已联系"}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={pending}
                        aria-label={`标记 ${name} ${product} 已续费`}
                        onClick={() => void savePaid(item)}
                      >
                        {busy && saving?.action === "paid"
                          ? "处理中…"
                          : "标记已续费"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </section>
          ))}
        </div>
      ) : loading ? (
        <p className="followup-empty">正在同步续费数据…</p>
      ) : syncFailed ? (
        <div className="followup-renewal-error">
          <p className="followup-empty">续费数据未同步</p>
          <Button variant="text" onClick={() => setRetry((value) => value + 1)}>
            重试
          </Button>
        </div>
      ) : (
        <p className="followup-empty">近30天没有需要处理的续费</p>
      )}
    </section>
  );
}
