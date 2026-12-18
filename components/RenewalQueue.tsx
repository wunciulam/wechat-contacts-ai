import React from "react";
import { Copy, Check } from "lucide-react";
import type { Contact } from "../types";
import { nextPayment, remainingInstallments, type ManagedPolicy, type reminderItems } from "../services/renewal";
import { reminderContacted } from "../services/renewalReminderActions";
import { copyText } from "../services/clipboard";
import { notify } from "../services/notifications";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import { PaymentDate, formatMoney, policyCurrency } from "./PolicyPaymentSummary";
import { reminderText } from "./policyReminderText";
import Button, { IconButton } from "./ui/Button";

type Item = ReturnType<typeof reminderItems>[number];

export default function RenewalQueue({
  items, contacts, disabled, pendingPolicies, onOpen, onContact, onConfirm, filtered,
}: {
  items: Item[];
  contacts: Contact[];
  disabled: boolean;
  pendingPolicies: ReadonlySet<string>;
  filtered: boolean;
  onOpen: (policy: ManagedPolicy) => void;
  onContact: (item: Item) => void;
  onConfirm: (item: Item) => void;
}) {
  const [copied, setCopied] = React.useState<string>();
  const timer = React.useRef<ReturnType<typeof setTimeout>>();
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const names = new Map(contacts.map(c => [c.id, c.remarkName || c.nickname]));
  const applicant = (item: Item) =>
    names.get(item.policy.applicantId || "") || item.policy.applicant || "投保人待补充";
  async function copy(item: Item) {
    try {
      await copyText(reminderText(item, names.get(item.policy.applicantId || "")));
      clearTimeout(timer.current);
      setCopied(item.policy.id);
      timer.current = setTimeout(() => setCopied(undefined), 1800);
    } catch { notify("复制失败，请重试。", { tone: "error" }); }
  }
  const identity = (item: Item) => {
    const p = item.policy;
    const name = applicant(item);
    return <Button className="wb-renewal-entry-title" variant="plain" onClick={() => onOpen(p)}>
      <WorkbenchAvatar name={name} size={30} />
      <span>
        <strong>{name}</strong>
        {p.insured && p.insured !== p.applicant && <small>被保人 {p.insured}</small>}
        <span>{p.productName || "未命名保单"}</span>
        <small>{p.policyNumber || "保单号待补充"}</small>
      </span>
    </Button>;
  };
  const actions = (item: Item) => {
    const contacted = reminderContacted(item.policy, item);
    const copiedThis = copied === item.policy.id;
    const saving = pendingPolicies.has(item.policy.id);
    return <div className="wb-renewal-actions">
      <IconButton
        onClick={() => void copy(item)}
        aria-label={`复制 ${applicant(item)} ${item.policy.productName} 的续费提醒`}
        title={copiedThis ? "已复制" : "复制提醒"}
      >
        {copiedThis ? <Check size={15} /> : <Copy size={15} />}
      </IconButton>
      <Button disabled={disabled || saving || contacted} size="sm" onClick={() => onContact(item)}>
        {saving ? "处理中…" : contacted ? "已联系" : "标记已联系"}
      </Button>
      <Button disabled={disabled || saving} size="sm" onClick={() => onConfirm(item)}>
        {item.type === "payment" ? "确认已缴费" : "确认已续保"}
      </Button>
    </div>;
  };
  const fields = (item: Item) => {
    const expiry = item.type === "renewal";
    const reference = !expiry && nextPayment(item.policy)?.amountReference;
    const remaining = expiry ? undefined : remainingInstallments(item.policy);
    return {
      date: <PaymentDate date={item.date} estimated={item.estimated} kind={item.type} showKind />,
      label: expiry ? "上期保费" : reference ? "下期参考金额" : "本期应缴",
      amount: formatMoney(expiry ? item.policy.premium : item.amount, policyCurrency(item.policy)),
      periods: expiry ? "—" : remaining === undefined ? "待补充" : `${remaining} 期`,
    };
  };

  if (!items.length) return <p className="wb-renewal-empty" role="status">
    {filtered ? "暂无符合条件的待续期保单" : "30 天内暂无已知待缴费或到期续保记录。日期不全的保单请到“全部保单”核对。"}
  </p>;
  return <>
    <div className="wb-renewal-mobile space-y-3 md:hidden">
      {items.map(item => {
        const info = fields(item);
        return <article key={item.policy.id} className="wb-renewal-entry" data-kind={item.type}>
          {identity(item)}
          {info.date}
          <dl className="my-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-gray-500">{info.label}</dt>
              <dd className="mt-1 tabular-nums break-all">{info.amount}</dd></div>
            {item.type === "payment" && <div>
              <dt className="text-xs text-gray-500">剩余期数</dt><dd className="mt-1">{info.periods}</dd>
            </div>}
          </dl>
          {actions(item)}
        </article>;
      })}
    </div>
    <div className="wb-renewal-table hidden md:block overflow-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="table-header">
          <tr>{["客户 / 保单", "缴费日 / 到期日", "保费", "剩余期数", "操作"].map(x =>
            <th key={x} scope="col" className="text-left border-b border-gray-100">{x}</th>)}</tr>
        </thead>
        <tbody>
          {items.map(item => {
            const info = fields(item);
            return <tr key={item.policy.id} data-kind={item.type} className="border-b border-gray-100">
              <td>{identity(item)}</td>
              <td>{info.date}</td>
              <td><small>{info.label}</small>{info.amount}</td>
              <td>{info.periods}</td>
              <td>{actions(item)}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </>;
}
