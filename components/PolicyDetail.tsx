import {notify} from '../services/notifications';
import Button from './ui/Button';
import PolicyFieldsForm, {policyFields} from './PolicyFieldsForm';
import MingyaPolicyDetailModal from './MingyaPolicyDetailModal';
import { createPortal } from 'react-dom';
import { DialogFooterContext } from './WorkspaceDialog';
import PolicyPaymentSummary, { formatMoney, policyCurrency } from './PolicyPaymentSummary';
import { Edit2, Save } from 'lucide-react';
import type { Contact } from "../types";
import React, { useState } from "react";
import { ManagedPolicy, nextPayment, paymentTermEnd, today } from "../services/renewal";
export default function PolicyDetail({
  policy,
  contacts,
  busy,
  onSave,
  onMark,
  onDirtyChange,
}: {
  policy: ManagedPolicy;
  contacts: Contact[];
  busy: boolean;
  onSave: (p: ManagedPolicy) => Promise<boolean>;
  onMark: (date: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const footer = React.useContext(DialogFooterContext);
  const [sourceOpen,setSourceOpen]=useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(policy),
    [saved, setSaved] = useState(false);
  React.useEffect(() => setDraft(policy), [policy]);
  React.useEffect(() => { onDirtyChange?.(editing && JSON.stringify(draft) !== JSON.stringify(policy)); }, [draft, policy, editing, onDirtyChange]);
  const fields = policyFields;
  const sortedPayments = [...policy.payments].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const next = nextPayment(policy);
  const nextRecorded = !!next && policy.payments.some(payment => payment.date === next.date);
  const showNext = !!next && !nextRecorded;
  const nextDays = next ? Math.round((Date.parse(next.date + 'T00:00:00+08:00') - Date.parse(today() + 'T00:00:00+08:00')) / 86400000) : 0;
  const nextStatus = nextDays < 0 ? `已逾期 ${-nextDays} 天` : next?.estimated ? '预计待缴' : '待缴费';
  const paymentEnd = policy.paymentEndDate || paymentTermEnd(policy);
  return (
    <>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-sm font-semibold">{policy.productName || '保单信息'}</h3><p className="mt-1 text-xs text-gray-500">{policy.policyNumber}</p></div>
        {!editing && <Button className="" onClick={() => setEditing(true)} variant="secondary"><Edit2 size={16}/>编辑资料</Button>}
      </div>
      {policy.mingya && <Button className="mb-4" onClick={() => setSourceOpen(true)} variant="secondary">明亚采集详情</Button>}
      <MingyaPolicyDetailModal policy={sourceOpen ? policy : null} onClose={() => setSourceOpen(false)} />
      <section className="mb-5 rounded-lg border border-gray-200 bg-gray-50 p-4">
        <h4 className="mb-2 text-xs font-medium text-gray-500">下一次缴费</h4>
        <PolicyPaymentSummary policy={policy}/>
      </section>
      {!editing && <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {fields.filter(([key]) => !['productName','policyNumber'].includes(key)).map(([key,label]) => <div key={key}>
          <dt className="text-xs text-gray-500">{label}</dt>
          <dd className="mt-1 break-words text-sm">{['premium','insuranceLevy','coverage'].includes(key) ? formatMoney(policy[key], policyCurrency(policy)) : key==='paymentEndDate' ? (paymentEnd || '待补充') : String(policy[key] ?? '') || '待补充'}</dd>
        </div>)}
      </dl>}
      {editing && <>
      <PolicyFieldsForm value={{...draft, paymentEndDate: draft.paymentEndDate || paymentTermEnd(draft)}} onChange={p=>{setSaved(false);setDraft(p);}} contacts={contacts} identityReadonly disabled={busy}/>
      {footer && createPortal(<div className="flex justify-end gap-3 border-t border-gray-100 bg-white px-5 py-4 items-center">
        <span className="text-xs text-gray-500">{saved ? "已保存" : ""}</span>
        <Button className="" disabled={busy} onClick={() => { setDraft(policy); setEditing(false); onDirtyChange?.(false); }} variant="secondary">取消</Button>
        <Button
          disabled={busy}
          className=""
          onClick={async () => {
            if (await onSave(draft)) { setSaved(true); setEditing(false); onDirtyChange?.(false); notify("保单资料已保存"); }
          }} variant="primary" validate
        >
          <Save size={16}/> {busy ? "正在保存…" : "保存保单信息"}
        </Button>
      </div>, footer)}
      </>}

      <details className="mt-6 border-t border-gray-100 pt-4" open>
        <summary className="font-medium cursor-pointer">
          缴费历史（{policy.payments.length}期{showNext?`，另有 1 期待缴`:''}）
        </summary>
        <div className="policy-payment-mobile-list md:hidden">
          {showNext && next && <article className="policy-payment-mobile-card">
            <header><strong>{next.date}</strong><span className={nextDays < 0 ? 'text-danger-600' : ''}>{nextStatus}</span></header>
            <dl>
              <div><dt>应缴金额</dt><dd>{formatMoney(next.amount, policyCurrency(policy))}</dd></div>
            </dl>
            <Button disabled={busy} className="self-start" onClick={() => onMark(next.date)} variant="secondary" size="sm">标记已缴费</Button>
          </article>}
          {sortedPayments.map((q) => (
            <article key={q.date} className="policy-payment-mobile-card">
              <header>
                <strong>{q.date}</strong>
                <span>{q.status}</span>
              </header>
              <dl>
                <div>
                  <dt>实缴日期</dt>
                  <dd>{q.paidAt || "—"}</dd>
                </div>
                <div>
                  <dt>应缴金额</dt>
                  <dd>
                    {formatMoney(q.amount, policyCurrency(policy))}
                  </dd>
                </div>
              </dl>
              {!!q.history?.length && (
                <details className="policy-payment-mobile-history">
                  <summary>查看状态变更</summary>
                  {q.history.map((h, i) => (
                    <p key={i}>
                      {new Date(h.at).toLocaleString()} · {h.source} · {h.from} →{" "}
                      {h.to}
                    </p>
                  ))}
                </details>
              )}
              <Button
                disabled={busy}
                className="self-start"
                onClick={() => onMark(q.date)}
                variant="secondary"
                size="sm"
              >
                {q.status === "已缴费" ? "改为未缴费" : "标记已缴费"}
              </Button>
            </article>
          ))}
          {!policy.payments.length && !showNext && (
            <p className="policy-payment-mobile-empty">尚未导入应缴明细</p>
          )}
        </div>
        <div className="policy-payment-table-wrap hidden md:block overflow-auto mt-3">
          <table className="policy-payment-table w-full min-w-[520px] text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="p-3 text-left">应缴日期</th>
                <th className="p-3 text-left">实缴日期</th>
                <th className="p-3 text-right">金额</th>
                <th className="p-3 text-left">缴费状态</th>
                <th className="p-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {showNext && next && <tr className="policy-payment-row border-b border-gray-100">
                <td data-label="应缴日期" className="p-3 whitespace-nowrap">{next.date}</td>
                <td data-label="实缴日期" className="p-3 whitespace-nowrap">—</td>
                <td data-label="金额" className="p-3 whitespace-nowrap text-right tabular-nums">{formatMoney(next.amount, policyCurrency(policy))}</td>
                <td data-label="缴费状态" className={`p-3 ${nextDays < 0 ? 'text-danger-600' : ''}`}>{nextStatus}</td>
                <td className="policy-payment-actions p-3 text-right"><Button disabled={busy} className="" onClick={() => onMark(next.date)} variant="secondary" size="sm">标记已缴费</Button></td>
              </tr>}
              {sortedPayments
                .map((q) => (
                  <React.Fragment key={q.date}>
                    <tr className="policy-payment-row border-b border-gray-100">
                      <td data-label="应缴日期" className="p-3 whitespace-nowrap">{q.date}</td>
                      <td data-label="实缴日期" className="p-3 whitespace-nowrap">{q.paidAt || '—'}</td>
                      <td data-label="金额" className="p-3 whitespace-nowrap text-right tabular-nums">{formatMoney(q.amount, policyCurrency(policy))}</td>
                      <td data-label="缴费状态" className="p-3">{q.status}</td>
                      <td className="policy-payment-actions p-3 text-right">
                        <Button
                          disabled={busy}
                          className=""
                          onClick={() => onMark(q.date)} variant="secondary" size="sm"
                        >
                          {q.status === "已缴费" ? "改为未缴费" : "标记已缴费"}
                        </Button>
                      </td>
                    </tr>
                    {!!q.history?.length && (
                      <tr className="policy-payment-history-row">
                        <td colSpan={5}>
                          <details className="p-3 text-xs text-gray-500">
                            <summary>查看状态变更</summary>
                            {q.history.map((h, i) => (
                              <p key={i}>
                                {new Date(h.at).toLocaleString()} · {h.source} ·{" "}
                                {h.from} → {h.to}
                              </p>
                            ))}
                          </details>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
            </tbody>
          </table>
          {!policy.payments.length && !showNext && (
            <p className="text-gray-400 py-4">尚未导入应缴明细</p>
          )}
        </div>
      </details>
    </>
  );
}
