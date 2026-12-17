import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Bell, ChevronUp, Copy, Check, ChevronDown, ChevronRight } from "lucide-react";
import Button from "./ui/Button";
import {WorkbenchAvatar} from "./WorkbenchAvatar";
import {
  PaymentDate,
  formatMoney,
  policyCurrency,
} from "./PolicyPaymentSummary";
import type { Contact } from "../types";
import {
  dueItems,
  reminderItems,
  mergePolicies,
  migrate,
  nextPayment,
  type ManagedPolicy,
} from "../services/renewal";
import {
  getRenewalSnapshot,
  loadRenewalSnapshot,
  subscribeRenewalSnapshot,
} from "../services/renewalCache";
import { isPreviewDataMode } from "../services/previewData";
import {
  cardTail,
  renewalChannel,
} from "../services/renewalReminder";
import {
  markReminderContacted,
  markReminderPaid,
  reminderContacted,
  type ReminderActionTarget,
  type SavedPolicyPatch,
} from "../services/renewalReminderActions";
import { reminderText } from "./policyReminderText";
import { copyText } from "../services/clipboard";
import { notify } from "../services/notifications";

type DueItem = ReturnType<typeof dueItems>[number];
type ReminderGroup = {
  key: string;
  contact?: Contact;
  name: string;
  items: DueItem[];
};

export { reminderItems } from "../services/renewal";
const PREVIEW_LIMIT = 5;

// Group reminders by customer so one person's several policies stay together.
export function reminderGroups(items: DueItem[], contacts: Contact[]): ReminderGroup[] {
  const groups = new Map<string, ReminderGroup>();
  const byId = new Map(contacts.map(c => [c.id, c]));
  for (const item of items) {
    const contact =
      byId.get(item.policy.applicantId || "") ||
      byId.get(item.policy.insuredId || "");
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

// One projection drives the overview and the panel, including after payment,
// retry and customer filtering.
export function useWorkbenchRenewals(contacts: Contact[], asOf: string) {
  const [snapshotPolicies, setSnapshotPolicies] = useState<ManagedPolicy[] | null>(
    () => isPreviewDataMode() ? null : getRenewalSnapshot()?.policies ?? null
  );
  const [loading, setLoading] = useState(() => !snapshotPolicies && !isPreviewDataMode());
  const [syncFailed, setSyncFailed] = useState(false);
  const [retry, setRetry] = useState(0);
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
    setLoading(!getRenewalSnapshot() || retry > 0);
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

  const policies = useMemo(() => {
    const visible = new Set(contacts.map((contact) => contact.id));
    const fromSnapshot = (snapshotPolicies || []).filter(
      (policy) =>
        visible.has(policy.applicantId || "") ||
        visible.has(policy.insuredId || ""),
    );
    return mergePolicies(fromSnapshot, migrate(contacts));
  }, [snapshotPolicies, contacts]);

  const items = useMemo(() => reminderItems(policies, asOf), [policies, asOf]);
  return { items, loading, syncFailed, retrySync: () => setRetry(value => value + 1) };
}

export default function RenewalReminderPanel({
  id,
  full,
  renewals,
  contacts,
  allContacts,
  onPolicyPatch,
  beforeSave,
  onOpenCustomer,
  sectionRef,
  onBackToTasks,
  onOpenRenewals,
}: {
  id: string;
  full: boolean;
  renewals: ReturnType<typeof useWorkbenchRenewals>;
  contacts: Contact[];
  allContacts: Contact[];
  onPolicyPatch: (patch: SavedPolicyPatch) => void;
  beforeSave?: () => Promise<unknown>;
  sectionRef: React.Ref<HTMLElement>;
  onBackToTasks: () => void;
  onOpenRenewals: () => void;
  onOpenCustomer?: (contact: Contact) => void;
}) {
  const headingId = useId();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width:767px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width:767px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const { items, loading, syncFailed, retrySync } = renewals;
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const saving = useRef(new Map<string, "contact" | "paid">());
  const [pending, setPending] = useState(saving.current);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const groups = useMemo(() => {
    const preview = full ? null : new Set(items.slice(0, PREVIEW_LIMIT));
    return reminderGroups(items, contacts)
      .map(group => ({
        ...group,
        total: group.items.length,
        items: preview ? group.items.filter(item => preview.has(item)) : group.items,
      }))
      .filter(group => group.items.length);
  }, [items, contacts, full]);
  async function copyReminder(item: DueItem) {
    const policy = item.policy;
    const applicant = allContacts.find(c => c.id === policy.applicantId);
    try {
      await copyText(reminderText(item, applicant?.remarkName || applicant?.nickname));
      setCopiedId(policy.id);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopiedId(null), 1800);
    } catch {
      notify("复制失败，请重试。", { tone: "error" });
    }
  }

  async function saveItem(item: DueItem, action: "contact" | "paid") {
    const id = item.policy.id;
    if (saving.current.has(id)) return;
    saving.current = new Map(saving.current).set(id, action);
    setPending(saving.current);
    try {
      await beforeSave?.();
      const { patch } = await (action === "contact" ? markReminderContacted : markReminderPaid)(targetOf(item));
      onPolicyPatch(patch);
      notify(action === "contact" ? "已记录联系" : "已记录续费");
    } catch (e) {
      notify(e instanceof Error ? e.message : (action === "contact" ? "联系记录未保存，请重试。" : "续费未保存，请重试。"), {
        tone: "error",
      });
    } finally {
      const next = new Map(saving.current);
      next.delete(id);
      saving.current = next;
      setPending(next);
    }
  }

  return (
    <section
      id={id}
      className="followup-panel followup-renewal"
      data-renewal-scope={full ? "all" : "preview"}
      aria-labelledby={headingId}
      ref={sectionRef}
      tabIndex={-1}
    >
      <div className="followup-module-heading">
        <Bell size={16} aria-hidden="true" />
        <h3 id={headingId}>续费提醒</h3>
        {items.length ? <span className="wb-count">{items.length}<small className="sr-only"> 份待处理</small></span> : null}
        <small className="wb-horizon">30 天内，含逾期</small>
        {!full && <>
          <Button variant="plain" className="wb-renewal-link" onClick={onOpenRenewals}
            aria-label={`查看全部待续期保单，共 ${items.length} 份`}>
            查看全部 <ChevronRight size={14} aria-hidden />
          </Button>
          <Button variant="plain" className="queue-jump" onClick={onBackToTasks}>
            回到待办 <ChevronUp size={16} />
          </Button>
        </>}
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
                    <WorkbenchAvatar name={group.name}/><strong>{group.name}</strong>
                  </Button>
                ) : (
                  <strong className="followup-renewal-name">
                    <WorkbenchAvatar name={group.name}/>{group.name}
                  </strong>
                )}
                {group.total > 1 && <span>
                  {group.items.length < group.total ? `${group.items.length} / ` : ""}{group.total} 份保单
                </span>}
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
                const action = pending.get(id);
                const busy = Boolean(action);
                const contacted = reminderContacted(policy, item);
                const name = group.name;
                const product = policy.productName || "保单";
                const show = mobile || expanded.has(id);
                const toggle = () => {
                  setExpanded(previous => {
                    const next = new Set(previous);
                    if (next.has(id)) next.delete(id); else next.add(id);
                    return next;
                  });
                };
                return (
                  <article
                    key={id}
                    className="followup-renewal-row"
                    data-renewal-type={item.type}
                    data-renewal-channel={channel}
                  >
                    {mobile ? <div className="followup-renewal-product">{product}</div> :
                      <Button variant="plain" className="followup-renewal-product" aria-expanded={show}
                        title="查看日期、保费、缴费渠道和记录操作" onClick={toggle}
                        aria-label={(show ? "收起" : "展开") + " " + name + " " + product + " 续费信息"}>
                        <span>{product}</span><ChevronDown size={12} aria-hidden="true"/>
                      </Button>}
                    <div className="followup-renewal-due" data-expanded={show}>
                      {contacted && !mobile && <small className="wb-contacted">已联系</small>}
                      <small className="wb-deadline-type">
                        {item.type === "renewal" ? "到期日" : "缴费日"}
                      </small>
                      <PaymentDate date={item.date} estimated={item.estimated} kind={item.type}/>
                    </div>
                    {!mobile && <Button variant="plain" className="wb-copy" size="sm"
                      title={copiedId === id ? "已复制" : "复制提醒"}
                      aria-label={`复制 ${name} ${product} 的续费提醒`}
                      onClick={() => void copyReminder(item)}>
                      {copiedId === id ? <Check size={14}/> : <Copy size={14}/>}
                      <span aria-live="polite" className="sr-only">{copiedId === id ? "已复制" : "复制提醒"}</span>
                    </Button>}
                    {show && <>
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
                      {mobile && <Button
                        size="sm"
                        aria-label={`复制 ${name} ${product} 的续费提醒`}
                        onClick={() => void copyReminder(item)}
                      >
                        {copiedId === id ? "已复制" : "复制提醒"}
                      </Button>}
                      <Button
                        size="sm"
                        disabled={busy || contacted}
                        aria-label={
                          contacted
                            ? `${name} ${product} 已记录联系`
                            : `标记 ${name} ${product} 已联系`
                        }
                        onClick={() => void saveItem(item, "contact")}
                      >
                        {action === "contact"
                          ? "处理中…"
                          : contacted
                            ? "已联系"
                            : "标记已联系"}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        aria-label={`标记 ${name} ${product} 已续费`}
                        onClick={() => void saveItem(item, "paid")}
                      >
                        {action === "paid"
                          ? "处理中…"
                          : "标记已续费"}
                      </Button>
                    </div>
                    </>}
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
          <Button variant="text" onClick={retrySync}>
            重试
          </Button>
        </div>
      ) : (
        <p className="followup-empty">近30天没有需要处理的续费</p>
      )}
    </section>
  );
}
