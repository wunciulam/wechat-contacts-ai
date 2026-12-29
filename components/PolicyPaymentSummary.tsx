import React from 'react';
import { inactive, nextPayment, remainingInstallments, paymentTermEnded, today, type ManagedPolicy } from '../services/renewal';
import type { Policy } from '../types';
import StatusBadge from './ui/StatusBadge';

// Mingya and FWD both carry their own currency; manual policies are entered in CNY.
export const policyCurrency = (policy: Pick<Policy, 'mingya' | 'fwd'>) =>
  policy.mingya?.currency || policy.fwd?.currency || 'CNY';

const CURRENCY_SYMBOLS: Record<string, string> = { USD: 'US$', HKD: 'HK$', CNY: '¥', RMB: '¥', MOP: 'MOP$' };

export function formatMoney(value: unknown, currency = 'CNY') {
  if (value === null || value === undefined || String(value).trim() === '') return '待补充';
  const amount = Number(String(value).replace(/[,，]/g, ''));
  if (!Number.isFinite(amount)) return '待补充';
  const code = String(currency || '').trim().toUpperCase();
  const prefix = CURRENCY_SYMBOLS[code] || code;
  return `${prefix ? `${prefix} ` : ''}${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function paymentStatus(policy: ManagedPolicy) {
  if (policy.status.includes('明亚状态')) return '保单状态待确认，暂不提醒';
  if (inactive(policy.status)) return '已退出续期提醒';
  if (remainingInstallments(policy) === 0) return '缴费期已完成';
  if (paymentTermEnded(policy)) return '缴费期已结束，历史缴费待核对';
  if (/趸|一次/.test(policy.paymentFrequency || '') || /趸/.test(policy.paymentYears || '')) return '一次性缴费';
  return '下次缴费待确认';
}

export function PaymentDate({ date, estimated, kind = 'payment', showKind = false }: { date: string; estimated?: boolean; kind?: 'payment' | 'renewal'; showKind?: boolean }) {
  const days = Math.round((Date.parse(date + 'T00:00:00+08:00') - Date.parse(today() + 'T00:00:00+08:00')) / 86400000);
  const label = days < 0
    ? (kind === 'renewal' ? `已到期 ${-days} 天` : estimated ? `已过 ${-days} 天 · 待确认` : `逾期 ${-days} 天`)
    : days === 0
      ? (kind === 'renewal' ? '今天到期' : '今天缴费')
      : `剩余 ${days} 天`;
  return <div className="wb-policy-when flex flex-wrap items-center gap-2 text-sm">
    <span className="whitespace-nowrap tabular-nums">{date}</span>
    {(estimated || showKind) && <span className="text-xs text-gray-500">{estimated?"预计":""}{showKind?(kind==="renewal"?"到期":"缴费"):""}</span>}
    {Number.isFinite(days) && <StatusBadge tone={days <= 7 ? 'danger' : 'neutral'}>{label}</StatusBadge>}
  </div>;
}

export default function PolicyPaymentSummary({ policy, amount = true }: { policy: ManagedPolicy; amount?: boolean }) {
  const next = nextPayment(policy);
  if (!next) return <span className="text-sm text-gray-500">{paymentStatus(policy)}</span>;
  return <div className="wb-policy-next space-y-2">
    <PaymentDate date={next.date} estimated={next.estimated} />
    {next.amountReference&&<span className="text-xs text-gray-500">应缴金额尚未生成</span>}
    {amount && <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm tabular-nums"><span className="shrink-0 whitespace-nowrap text-xs text-gray-500">{next.amountReference?'下期参考金额':'本期应缴'}</span><span className="whitespace-nowrap">{formatMoney(next.amount, policyCurrency(policy))}</span></div>}
  </div>;
}
