import React, { useState } from "react";
import { Copy } from "lucide-react";
import { dueItems, nextPayment, today, type ManagedPolicy } from "../services/renewal";
import { buildRenewalReminder, cardTail } from "../services/renewalReminder";
import { reminderContacted } from "../services/renewalReminderActions";
import { copyText } from "../services/clipboard";
import { notify } from "../services/notifications";
import { excludedPolicyImport } from "../services/policyImportRules";
import { PaymentDate, formatMoney, policyCurrency } from "./PolicyPaymentSummary";
import Button from "./ui/Button";
import { Textarea } from "./ui/Input";

type Item = ReturnType<typeof dueItems>[number];
const itemKey = (item: Item) => JSON.stringify([item.policy.id, item.type, item.date]);
function premium(item: Item) {
  return formatMoney(item.type === "renewal" ? item.policy.premium : item.amount, policyCurrency(item.policy));
}

// The workbench groups by applicant. Never generate a payment message for someone
// who is only the insured; their associated contracts remain in the full list.
export default function CustomerPolicyReminders({
  policies, applicantId, name, disabled, pendingPolicies, onContact, onConfirm,
}: {
  key?: string;
  policies: ManagedPolicy[];
  applicantId: string;
  name: string;
  disabled: boolean;
  pendingPolicies: ReadonlySet<string>;
  onContact: (item: Item) => void;
  onConfirm: (item: Item) => void;
}) {
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState<{ source: string; text: string } | null>(null);
  const now = today();
  const items = dueItems(policies.filter(p => p.applicantId === applicantId && !excludedPolicyImport(p.status)), now);
  const current = items.find(item => itemKey(item) === selected) || items[0];
  if (!current) return null;
  const { policy, type, date, estimated } = current;
  const amount = premium(current);
  const contacted = reminderContacted(policy, current);
  const saving = pendingPolicies.has(policy.id);
  const message = buildRenewalReminder({
    contactName: name, productName: policy.productName, type, date, today: now,
    amountText: amount === "待补充" ? "" : amount, estimated,
    reference: type === "payment" && Boolean(nextPayment(policy)?.amountReference),
    bank: policy.paymentBank, account: policy.paymentAccount,
  });
  const source = itemKey(current) + message;
  const text = draft?.source === source ? draft.text : message;
  return (
    <section className="case-reminders" aria-label="近期缴费及续保">
      <div className="case-policy-options">
        {items.map(item => {
          const p = item.policy;
          const tail = cardTail(p.paymentAccount);
          const channel = [p.paymentBank, tail && "尾号 " + tail].filter(Boolean).join(" ");
          return (
            <Button key={itemKey(item)} variant="plain" className="case-policy-option"
              aria-pressed={current === item} onClick={() => setSelected(itemKey(item))}>
              <span className="case-option-mark" aria-hidden="true" />
              <span className="case-policy-product">
                <strong>{p.productName || p.policyNumber || "保单"}</strong>
                <span className="case-policy-due">
                  {item.type === "renewal" ? "到期日" : "缴费日"}
                  <PaymentDate date={item.date} estimated={item.estimated} kind={item.type} />
                  {channel || "短信链接续期"}
                </span>
              </span>
              <span className="case-policy-amount">
                <small>{item.type === "renewal" ? "上期保费" : nextPayment(p)?.amountReference ? "下期参考金额" : "本期应缴"}</small>
                {premium(item)}
              </span>
            </Button>
          );
        })}
      </div>
      <label className="case-reminder-text">
        提醒文案
        <Textarea value={text} onChange={e => setDraft({ source, text: e.target.value })} />
      </label>
      <div className="case-reminder-actions">
        <Button variant="primary" disabled={!text.trim()} onClick={async () => {
          try { await copyText(text); notify("提醒已复制"); }
          catch { notify("复制失败，请选中文案手动复制。", { tone:"error" }); }
        }}><Copy size={14} />复制提醒</Button>
        {type === "payment" && (
          <Button variant="ghost" disabled={disabled || saving || contacted} onClick={() => onContact(current)}>
            {saving ? "处理中…" : contacted ? "已联系" : "标记已联系"}
          </Button>
        )}
        <Button variant="ghost" disabled={disabled || saving} onClick={() => onConfirm(current)}>
          {type === "payment" ? "确认已缴费" : "确认已续保"}
        </Button>
      </div>
      <h3>完整保单</h3>
    </section>
  );
}
