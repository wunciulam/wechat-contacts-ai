import {notify} from '../services/notifications';
import Button from './ui/Button';
import PolicyFieldsForm, {policyFields} from './PolicyFieldsForm';
import MingyaPolicyDetailModal from './MingyaPolicyDetailModal';
import { WorkspaceDialogFooter } from './WorkspaceDialog';
import { WorkbenchAvatar } from './WorkbenchAvatar';
import PolicyStatus from './PolicyStatus';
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
  const [sourceOpen,setSourceOpen]=useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(policy),
    [saved, setSaved] = useState(false);
  React.useEffect(() => setDraft(policy), [policy]);
  React.useEffect(() => { onDirtyChange?.(editing && JSON.stringify(draft) !== JSON.stringify(policy)); }, [draft, policy, editing, onDirtyChange]);
  const labels = new Map(policyFields.map(([key, label])=>[key, label]));
  const groups = [
    ["applicant","insured","applicationNumber","effectiveDate"],
    ["premium","paymentFrequency","paymentYears","paymentEndDate","insuranceLevy","paymentBank","paymentAccount"],
    ["insuranceType","coverage","coveragePeriod","expiryDate"],
  ] as const;
  const sortedPayments = [...policy.payments].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const next = nextPayment(policy);
  const nextRecorded = !!next && policy.payments.some(payment => payment.date === next.date);
  const showNext = !!next && !nextRecorded;
  const nextDays = next ? Math.round((Date.parse(next.date + 'T00:00:00+08:00') - Date.parse(today() + 'T00:00:00+08:00')) / 86400000) : 0;
  const nextStatus = nextDays < 0 ? (next?.estimated ? `已过 ${-nextDays} 天 · 待确认` : `已逾期 ${-nextDays} 天`) : next?.estimated ? '预计待确认' : '待缴费';
  const paymentEnd = policy.paymentEndDate || paymentTermEnd(policy);
  return (
    <div className="wb-policy-detail">
      {policy.nonRenewal && <div className="wb-policy-nonrenewal">
        <strong>客户不续期</strong>
        {policy.nonRenewal.note && <span>{policy.nonRenewal.note}</span>}
      </div>}
      <div className="wb-policy-heading">
        <div className="min-w-0">
          <div className="wb-policy-heading-title">
            <h3>{policy.productName || '保单信息'}</h3>
            {!editing && <PolicyStatus status={policy.status}/>}
          </div>
          <p>
            <span>{policy.company || '保险公司待补充'}</span>
            <span>{policy.policyNumber || '保单号待补充'}</span>
          </p>
        </div>
        <div className="wb-policy-heading-actions">
          {policy.mingya && <Button onClick={() => setSourceOpen(true)} variant="secondary">明亚采集详情</Button>}
          {!editing && <Button onClick={() => setEditing(true)} variant="secondary"><Edit2 size={15}/>编辑资料</Button>}
        </div>
      </div>
      <MingyaPolicyDetailModal policy={sourceOpen ? policy : null} onClose={() => setSourceOpen(false)} />
      <section className="wb-policy-payment-strip">
        <h4>下一次缴费</h4>
        <PolicyPaymentSummary policy={policy}/>
      </section>
      {!editing && policy.kachabao && <dl className="wb-policy-facts"><div><dt>保单来源</dt><dd>咔嚓保</dd></div><div><dt>来源订单号</dt><dd>{policy.kachabao.orderId}</dd></div></dl>}
      {!editing && groups.map(group=><dl className="wb-policy-facts" key={group[0]}>
        {group.map(key=>{
          const raw=key==='paymentEndDate'?paymentEnd:policy[key];
          const value=['premium','insuranceLevy','coverage'].includes(key)
            ? formatMoney(raw, policyCurrency(policy))
            : String(raw ?? '') || '待补充';
          return <div key={key}>
            <dt>{labels.get(key)}</dt>
            <dd data-empty={value==='待补充'}>
              {(key==='applicant'||key==='insured') && raw && <WorkbenchAvatar name={value} size={24}/>}
              {value}
            </dd>
          </div>
        })}
      </dl>)}
      {editing && <>
      <PolicyFieldsForm value={{...draft, paymentEndDate: draft.paymentEndDate || paymentTermEnd(draft)}} onChange={p=>{setSaved(false);setDraft(p);}} contacts={contacts} identityReadonly disabled={busy}/>
      <WorkspaceDialogFooter className="wb-policy-save">
        {saved && <span className="text-xs text-gray-500">已保存</span>}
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
      </WorkspaceDialogFooter>
      </>}

      <details className="wb-policy-history" open>
        <summary className="font-medium cursor-pointer">
          缴费历史（{policy.payments.length}期{showNext?`，另有 1 期待缴`:''}）
        </summary>
        <div className="policy-payment-mobile-list md:hidden">
          {showNext && next && <article className="policy-payment-mobile-card">
            <header><strong>{next.date}</strong><span className={nextDays < 0 ? 'text-danger-600' : ''}>{nextStatus}</span></header>
            <dl>
              <div><dt>应缴金额</dt><dd>{formatMoney(next.amount, policyCurrency(policy))}</dd></div>
            </dl>
            <Button disabled={busy} className="self-start" onClick={() => onMark(next.date)} variant="primary" size="sm">标记已缴费</Button>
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
                variant={q.status === "已缴费" ? "secondary" : "primary"}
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
                <td className="policy-payment-actions p-3 text-right"><Button disabled={busy} className="" onClick={() => onMark(next.date)} variant="primary" size="sm">标记已缴费</Button></td>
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
                          onClick={() => onMark(q.date)} variant={q.status === "已缴费" ? "secondary" : "primary"} size="sm"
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
    </div>
  );
}
