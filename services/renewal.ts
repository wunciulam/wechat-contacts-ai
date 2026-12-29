import {findPolicyMatch,policyBaseKey,policyTermKey,policyNumberKey,readPolicyNumber} from './policyIdentity.ts';
import {excludedPolicyImport,mingyaStatusLabel} from './policyImportRules.ts';
import { detailNextPayment, reconcileMingyaPayments } from './mingyaPayments.ts';
import * as XLSX from "xlsx";
import type { Contact, Policy } from "../types";
export interface Payment {
  date: string;
  amount: string;
  status: string;
  confirmedAt?: string;
  estimated?: boolean;
  paidAt?: string;
  amountReference?: boolean;
  source?: string;
  sourceCapturedAt?: string;
  contactedAt?: string;
  history?: { at: string; from: string; to: string; source: string }[];
}
export interface ManagedPolicy extends Policy {
  applicantId?: string;
  insuredId?: string;
  phone?: string;
  document?: string;
  payments: Payment[];
  expiryDate?: string;
  renewed?: boolean;
  // Set from the follow-up workbench when the customer has been contacted about
  // this reminder date. Stored in the existing renewal JSON (no migration).
  reminderContacted?: { date: string; at: string };
  source?: string;
  importedAt?: string;
  applicationNumber?: string;
}
export interface RenewalData {
  policies: ManagedPolicy[];
  settings: { email: string; time: string; enabled: boolean };
  imports: { at: string; files: string[]; count: number }[];
}
export const emptyData: RenewalData = {
  policies: [],
  settings: { email: "lamwunciu@qq.com", time: "09:00", enabled: false },
  imports: [],
};
export const inactive = (s: string) => /撤单|退保|拒保|终止|失效/.test(s || "");
export const normalizedPolicyNumber=policyNumberKey;
const legacyKey=(p:Partial<ManagedPolicy>)=>policyBaseKey(p)?`${policyBaseKey(p)}|${policyTermKey(p.effectiveDate)}|${String(p.applicant||'').replace(/\s/g,'').toLowerCase()}|${String(p.insured||'').replace(/\s/g,'').toLowerCase()}`:`manual:${p.id}`;
export const key = (p: Partial<ManagedPolicy>) => p.mingya?.key ? `mingya:${p.mingya.key}` : legacyKey(p);
const text = (v: unknown) => String(v ?? "").trim();
// Imported sources still contain English frequencies ("Annually"); normalise them so
// existing policies can calculate the next instalment without a re-import.
export function normalizedFrequency(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  if (/^(期交-(?:年|半年|季|月)|趸交)$/.test(raw)) return raw;
  const key = raw.toLowerCase().replace(/[\s_\-./]/g, "");
  if (/^(singlepremium|singlepay|lumpsum|oneoff|整付|一次繳|一次缴|一次性|趸交|躉交|趸缴|躉繳)$/.test(key)) return "趸交";
  if (/(semiannual|halfyear|半年)/.test(key)) return "期交-半年";
  if (/(quarter|季)/.test(key)) return "期交-季";
  if (/(monthly|month|月)/.test(key)) return "期交-月";
  if (/(annually|annual|yearly|year|年)/.test(key)) return "期交-年";
  return raw;
}
export function date(v: unknown) {
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    return d
      ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`
      : "";
  }
  const s = text(v).replace(/\//g, "-");
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return "";
  const d = s.slice(0, 10);
  const parsed = new Date(d + "T00:00:00Z");
  return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d
    ? d
    : "";
}
export function parseWorkbook(
  buffer: ArrayBuffer,
  source: string,
): ManagedPolicy[] {
  const w = XLSX.read(buffer, { type: "array" });
  const output: ManagedPolicy[] = [];
  let filtered=0;
  for (const sheet of w.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<any[]>(w.Sheets[sheet], {
      header: 1,
      defval: "",
    });
    const hi = rows.findIndex((r) => r.some((x) => text(x) === "保单号"));
    if (hi < 0) continue;
    const headers = rows[hi].map(text);
    for (const row of rows.slice(hi + 1)) {
      const get = (...names: string[]) => {
        for (const n of names) {
          const indexes = headers.flatMap((h, i) => (h === n ? [i] : []));
          for (const i of indexes.reverse()) if (text(row[i])) return row[i];
        }
        return "";
      };
      const status=text(get("保单状态"))||(text(get("保单状态代码"))?mingyaStatusLabel(get("保单状态代码")):"");
      if(excludedPolicyImport(status)){filtered++;continue;}
      const num = readPolicyNumber(get("保单号"));
      if (!num) {
        if (text(get("保单状态")) === "撤单") continue;
        if (row.some((v) => text(v)))
          throw new Error(`${source}：存在缺少保单号的非撤单记录，请先补齐`);
        continue;
      }
      const due = date(get("应缴费时间"));
      output.push({
        id: crypto.randomUUID(),
        policyNumber: num,
        company: text(get("保险公司")),
        productName: text(get("产品名称")),
        premium: text(get("保费", "应缴保费")),
        effectiveDate: date(get("生效日期", "承保日期")),
        status,
        applicant: text(get("投保人姓名", "投保人")),
        insured: text(get("被保人")),
        phone: text(get("手机号", "投保人手机")),
        document: text(get("投保人证件号码", "投保人证件号")),
        paymentYears: text(get("缴费期间", "缴费年限")),
        paymentFrequency: text(get("缴费方式")),
        paymentBank: text(get("缴费银行", "交费银行")),
        paymentAccount: text(get("缴费账号", "交费账号")),
        coveragePeriod: text(get("保障期间", "保险期间", "保障期限")),
        expiryDate: date(get("保障到期日", "保险止期")),
        payments: due
          ? [
              {
                date: due,
                amount: text(get("应缴保费")),
                status: text(get("缴费状态")),
                confirmedAt: date(get("确认时间")),
              },
            ]
          : [],
        source,
        applicationNumber: text(get("投保单号")),
        importedAt: new Date().toISOString(),
      });
    }
  }
  if (!output.length) throw new Error(filtered?`${source}：没有可导入保单，终止和撤单记录已过滤`:`${source}：未找到含保单号的有效记录`);
  return output;
}
const suffix = (s?: string) => text(s).replace(/\s/g, "").slice(-4);
export function candidates(
  name: string,
  phone: string | undefined,
  document: string | undefined,
  contacts: Contact[],
) {
  return contacts
    .filter((c) => c.remarkName === name || c.nickname === name)
    .map((c) => {
      const ph =
        phone && c.phoneNumber ? suffix(phone) === suffix(c.phoneNumber) : null;
      const id =
        document && c.idCard ? suffix(document) === suffix(c.idCard) : null;
      return {
        contact: c,
        strong: (ph === true || id === true) && ph !== false && id !== false,
        conflict: ph === false || id === false,
      };
    });
}
// Legacy confirmations were a boolean. Anchor them before importing a new expiry;
// a confirmed March expiry must not hide an independently imported April expiry.
export function expiryRenewalConfirmed(policy: Pick<ManagedPolicy, "renewed" | "expiryDate" | "renewedAtExpiryDate">) {
  const expiry = date(policy.expiryDate);
  return Boolean(expiry && policy.renewed && (policy.renewedAtExpiryDate == null || policy.renewedAtExpiryDate === expiry));
}
export function anchorLegacyRenewal<T extends ManagedPolicy>(policy: T): T {
  if (!policy.renewed || policy.renewedAtExpiryDate != null) return policy;
  return { ...policy, renewedAtExpiryDate: date(policy.expiryDate) || "" };
}
function mergedRenewalConfirmation(previous: ManagedPolicy, incoming: ManagedPolicy) {
  // Imported dates are not confirmation events. Only explicit confirmation/undo
  // state can replace an existing scoped decision; stale projections cannot.
  const a = anchorLegacyRenewal(previous), b = anchorLegacyRenewal(incoming);
  const aTime = Date.parse(a.renewalConfirmedAt || "") || 0;
  const bTime = Date.parse(b.renewalConfirmedAt || "") || 0;
  const chosen = bTime > aTime || (!aTime && !bTime && a.renewed === undefined && b.renewed !== undefined) ? b : a;
  const history = [...(a.renewalHistory || []), ...(b.renewalHistory || [])];
  for (const p of [a, b]) if (p.renewed && date(p.renewedAtExpiryDate)) {
    history.push({ date: p.renewedAtExpiryDate!, ...(p.renewalConfirmedAt ? { at: p.renewalConfirmedAt } : {}) });
  }
  return { renewed: chosen.renewed, renewedAtExpiryDate: chosen.renewedAtExpiryDate,
    renewalConfirmedAt: chosen.renewalConfirmedAt,
    renewalHistory: history.length ? [...new Map(history.map(item => [`${item.date}|${item.at || ""}`, item])).values()] : undefined };
}
export function mergePolicies(old: ManagedPolicy[], incoming: ManagedPolicy[]) {
  const map=new Map<string,ManagedPolicy>();
  for(const [index,raw] of [...old,...incoming].entries()) {
    const p = anchorLegacyRenewal(raw);
    const dedupe=index<old.length;
    const prev=findPolicyMatch(p,[...map.values()]);
    const targetKey=prev?.mingya&&!p.mingya?key(prev):key(p);
    if(prev)map.delete(key(prev));
    if (!prev) {
      map.set(key(p), structuredClone(p));
      continue;
    }
    const payments = new Map((prev.payments||[]).map((x) => [x.date, x]));
    for (const x of p.payments||[]) {
      const before=payments.get(x.date);
      const beforeTime=Date.parse(before?.confirmedAt||'')||0,incomingTime=Date.parse(x.confirmedAt||'')||0;
      const manualConfirmed = before?.history?.some(h => /^(人工|手动)标记$/.test(h.source || "") && h.to === before.status);
      // A repeated source projection with no newer confirmed status is not a
      // reversal of a manually confirmed payment, even if capture time changed.
      const keepBefore=before&&(beforeTime>incomingTime || (manualConfirmed && beforeTime>=incomingTime && before.status!==x.status) || (dedupe&&beforeTime===incomingTime&&before.status==='已缴费'&&x.status!=='已缴费'));
      const selected=keepBefore?{...x,...before}:x;
      const histories=[...(before?.history||[]),...(x.history||[])];
      if(before&&before.status!==selected.status&&!histories.some(h=>h.from===before.status&&h.to===selected.status)) {
        histories.push({at:x.sourceCapturedAt||p.mingya?.capturedAt||new Date().toISOString(),from:before.status,to:selected.status,source:x.source||p.source||'导入'});
      }
      const history=[...new Map(histories.map(h=>[`${h.at}|${h.from}|${h.to}|${h.source}`,h])).values()];
      payments.set(x.date,{...before,...selected,contactedAt:before?.contactedAt||x.contactedAt,history});
    }
    const nonempty = Object.fromEntries(
      Object.entries(p).filter(
        ([k, v]) =>
          v !== "" && v !== undefined && !["id", "payments"].includes(k) && !(prev.mingya&&!p.mingya&&prev[k as keyof ManagedPolicy]!==undefined&&prev[k as keyof ManagedPolicy]!==''),
      ),
    );
    map.set(targetKey, {
      ...prev,
      ...nonempty,
      id: prev.id,
      ...mergedRenewalConfirmation(prev, p),
      ...((p.payments||[]).length && !p.mingya
        ? {
            status: prev.status || p.status,
            premium: prev.premium || p.premium,
            effectiveDate: prev.effectiveDate || p.effectiveDate,
          }
        : {}),
      payments: reconcileMingyaPayments([...payments.values()].sort((a,b)=>a.date.localeCompare(b.date)), {...prev,...nonempty} as ManagedPolicy),
    });
  }
  return [...map.values()].map(correctStoredFwdPolicy);
}

// Older FWD imports mapped the API's inforce_date (policy signing date) as the policy
// effective date. The stored raw payload still has the real fields: issue_date is the
// coverage effective date and paid_to_date is the next premium due date. Re-derive the
// dates on load so existing policies are corrected without another import.
export function correctStoredFwdPolicy(policy: ManagedPolicy): ManagedPolicy {
  policy = anchorLegacyRenewal(policy);
  if (!policy.fwd) return policy;
  const coverage = (policy.fwd.rawCoverage || {}) as Record<string, any>;
  const info = ((policy.fwd.rawDetail as any)?.info || {}) as Record<string, any>;
  const effective = date(info.issue_date || info.coverage_issue_date || coverage.coverage_issue_date || coverage.issue_date || policy.effectiveDate || policy.fwd.effectiveDate);
  const next = date(coverage.paid_to_date || info.paid_to_date || policy.nextPayDate || policy.fwd.nextPayDate);
  const expiry = date(coverage.mat_or_exp_date || coverage.coverage_term_date || info.mat_or_exp_date || policy.expiryDate || policy.fwd.expiryDate);
  const years = /^(\d+)年$/.exec(policy.paymentYears || '');
  const end = effective && years ? addMonths(effective, Number(years[1]) * 12) : '';
  const nextPolicy: ManagedPolicy = {...policy};
  let changed = false;
  if (effective && effective !== policy.effectiveDate) { nextPolicy.effectiveDate = effective; changed = true; }
  if (next && next !== policy.nextPayDate) { nextPolicy.nextPayDate = next; changed = true; }
  if (expiry && expiry !== policy.expiryDate) { nextPolicy.expiryDate = expiry; changed = true; }
  if (end && end !== policy.paymentEndDate) { nextPolicy.paymentEndDate = end; changed = true; }
  if (effective) {
    const payments = policy.payments || [];
    const seeded = payments.filter(payment => payment.source === 'FWD 首期');
    if (seeded.length) {
      // A previous correction could leave two auto-seeded first installments (one at the
      // old signing date and one at the corrected effective date). Keep exactly one, at
      // the effective date, unless a real payment already occupies that date.
      const canonical = seeded.find(payment => payment.date === effective) || seeded[0];
      const targetTaken = payments.some(payment => payment.source !== 'FWD 首期' && payment.date === effective);
      const fixed = [
        ...payments.filter(payment => payment.source !== 'FWD 首期'),
        ...(targetTaken ? [] : [{...canonical, date: effective, amount: policy.premium || canonical.amount}]),
      ].sort((a, b) => a.date.localeCompare(b.date));
      if (JSON.stringify(fixed) !== JSON.stringify(payments)) { nextPolicy.payments = fixed; changed = true; }
    }
  }
  if (!changed) return policy;
  nextPolicy.fwd = {
    ...policy.fwd,
    effectiveDate: effective || policy.fwd.effectiveDate,
    nextPayDate: next || policy.fwd.nextPayDate,
    expiryDate: expiry || policy.fwd.expiryDate,
  };
  return nextPolicy;
}

export function latestPayment(p: ManagedPolicy) {
  const latest = [...p.payments].sort((a, b) =>
    b.date.localeCompare(a.date),
  )[0];
  return latest?.status === "未缴费" ? latest : undefined;
}
const shanghaiDateFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
export function today() {
  return shanghaiDateFormatter.format(new Date());
}
export function dueItems(policies: ManagedPolicy[], now = today()) {
  const end = new Date(`${now}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 30);
  const limit = end.toISOString().slice(0, 10);
  return policies
    .map(correctStoredFwdPolicy)
    .filter((p) => !p.nonRenewal && !inactive(p.status) && !p.status.includes('明亚状态'))
    .flatMap((p) => {
      const pay = nextPayment(p,now);
      const items: {
        policy: ManagedPolicy;
        type: "payment" | "renewal";
        date: string;
        amount: string;
        estimated?: boolean;
      }[] = [];
      if (pay && pay.date <= limit)
        items.push({
          policy: p,
          type: "payment",
          date: pay.date,
          amount: pay.amount,
          estimated: pay.estimated,
        });
      if (date(p.expiryDate) && !expiryRenewalConfirmed(p) && p.expiryDate! <= limit)
        items.push({
          policy: p,
          type: "renewal",
          date: p.expiryDate!,
          amount: "",
        });
      return items;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
// One row per policy: the payment date is more actionable than a duplicate
// expiry row when both fall inside the reminder window.
export function reminderItems(policies: ManagedPolicy[], now = today()) {
  const byPolicy = new Map<string, ReturnType<typeof dueItems>[number]>();
  for (const item of dueItems(policies, now)) {
    if (excludedPolicyImport(item.policy.status)) continue;
    const existing = byPolicy.get(item.policy.id);
    if (!existing || (item.type === "payment" && existing.type !== "payment"))
      byPolicy.set(item.policy.id, item);
  }
  return [...byPolicy.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// FWD in-force policies have already paid the first premium; show it in the payment
// history instead of an empty list. If the effective date was corrected on a later
// import, move the auto-seeded first installment to the corrected date as well.
export function seedFirstFwdPayment(policies: ManagedPolicy[]): ManagedPolicy[] {
  return policies.map(policy => {
    if (!policy.fwd || !policy.effectiveDate || !policy.premium) return policy;
    if (!policy.payments?.length) {
      return {...policy, payments: [{date: policy.effectiveDate, amount: policy.premium, status: "已缴费", source: "FWD 首期"}]};
    }
    const seeded = policy.payments.find(payment => payment.source === "FWD 首期");
    if (seeded && (seeded.date !== policy.effectiveDate || String(seeded.amount) !== String(policy.premium))) {
      return {...policy, payments: policy.payments.map(payment => payment === seeded
        ? {...payment, date: policy.effectiveDate, amount: policy.premium}
        : payment)};
    }
    return policy;
  });
}

export function migrate(contacts: Contact[]) {
  const all: ManagedPolicy[] = [];
  for (const c of contacts)
    for (const p of c.policies || [])
      all.push({
        ...p,
        applicantId: (p as ManagedPolicy).applicantId || c.id,
        payments: (p as ManagedPolicy).payments || [],
      });
  return mergePolicies([], all);
}

// Calculate on the original anniversary to avoid month-end/leap-year drift.
export function addMonths(anchor: string, months: number): string {
  const [y, m, d] = anchor.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}
export function paymentTermEnd(p:ManagedPolicy):string {
 const explicit=date(p.paymentEndDate||p.mingya?.paymentEndDate);if(explicit)return explicit;
 const years=/^(\d+)年$/.exec(p.paymentYears||'');return years&&date(p.effectiveDate)?addMonths(p.effectiveDate,Number(years[1])*12):'';
}
export const paymentTermEnded=(p:ManagedPolicy,asOf=today())=>Boolean(paymentTermEnd(p)&&paymentTermEnd(p)<=asOf);
export function nextPayment(raw: ManagedPolicy, asOf=today()): Payment | undefined {
  const p = correctStoredFwdPolicy(raw);
  if (inactive(p.status) || p.status.includes('明亚状态')) return;
  const end = paymentTermEnd(p);
  const payments = reconcileMingyaPayments(p.payments || [], p);
  const eligible = (payment: Payment) => Boolean(date(payment.date) && (!end || payment.date < end));
  // The due date from a capture is a scheduled date, not proof of unpaid status.
  // The exact same installment's persisted paid fact must take precedence even
  // when that source is recaptured and still displays the old due date.
  const forDate = (candidate: Payment | undefined) => {
    if (!candidate || !eligible(candidate)) return;
    const recorded = payments.find(payment => payment.date === candidate.date);
    if (recorded?.status === "已缴费") return;
    return recorded ? { ...candidate, ...recorded, amount: recorded.amount || candidate.amount } : candidate;
  };
  const detail = forDate(detailNextPayment(p, payments));
  if (detail && !(paymentTermEnded(p, asOf) && detail.amountReference)) return detail;
  const explicitDate = date(p.nextPayDate || p.fwd?.nextPayDate);
  const explicit = explicitDate ? forDate({date: explicitDate, amount: p.premium, status: "待确认", estimated: true}) : undefined;
  // If the Mingya detail explicitly lost to a manual unpaid fact, don't let an
  // identical fallback source field undo it.
  const detailDate = p.mingya?.mappingVersion === 2 ? date(p.mingya.nextPayDate) : "";
  if (explicit && (!detailDate || explicit.date !== detailDate)) return explicit;
  const latest = [...payments].filter(payment => date(payment.date)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latest?.status === "未缴费" || latest?.status === "待确认") return eligible(latest) ? latest : undefined;
  if (latest && latest.status !== "已缴费") return;
  if (paymentTermEnded(p, asOf)) return;
  if (!latest && date(p.effectiveDate) && p.effectiveDate < asOf) return;
  const frequency = normalizedFrequency(p.paymentFrequency || p.mingya?.paymentFrequency);
  if (/趸|一次/.test(frequency) || /趸/.test(p.paymentYears || "")) return;
  const months = /半年/.test(frequency) ? 6 : /季/.test(frequency) ? 3 : /月/.test(frequency) ? 1 : /年/.test(frequency) ? 12 : 0;
  const years = /^(\d+)年$/.exec(p.paymentYears || "");
  if (!months || !date(p.effectiveDate) || (!p.paymentEndDate && !years && !end)) return;
  let candidate = p.effectiveDate;
  if (latest) {
    const n = Math.floor(Math.max(0,
      (Number(latest.date.slice(0,4)) - Number(p.effectiveDate.slice(0,4))) * 12 + Number(latest.date.slice(5,7)) - Number(p.effectiveDate.slice(5,7)),
    ) / months);
    // date is the scheduled installment date, not actual confirmation day.
    if (addMonths(p.effectiveDate, n * months) !== latest.date) return;
    candidate = addMonths(p.effectiveDate, (n + 1) * months);
  }
  if (!end || candidate >= end) return;
  return {date: candidate, amount: latest?.amount || p.premium, status: "未缴费", estimated: true};
}
export function projectContacts(
  contacts: Contact[],
  policies: ManagedPolicy[],
  bothRoles = false,
): Contact[] {
  const known = new Set(policies.map(key));
  const knownIds = new Set(policies.map(p => p.id));
  return contacts.map((c) => {
    const associated = policies.filter(
      (p) => p.applicantId === c.id || (bothRoles && p.insuredId === c.id),
    );
    return {
      ...c,
      policies: [
        ...(c.policies || []).filter((p) => !known.has(key(p)) && !knownIds.has(p.id) && !findPolicyMatch(p,policies)),
        ...associated,
      ],
    };
  });
}

// Remaining contractual installments, including the next unpaid installment.
export function remainingInstallments(raw: ManagedPolicy): number | undefined {
  const p = correctStoredFwdPolicy(raw);
  const frequency = normalizedFrequency(p.paymentFrequency || p.mingya?.paymentFrequency);
  const months = /半年/.test(frequency) ? 6 : /季/.test(frequency) ? 3 : /月/.test(frequency) ? 1 : /年/.test(frequency) ? 12 : 0;
  const years = /^(\d+)年$/.exec(p.paymentYears || '');
  if (!months || !date(p.effectiveDate) || (!date(p.paymentEndDate) && !years)) return;
  const end = date(p.paymentEndDate) || addMonths(p.effectiveDate, Number(years![1]) * 12);
  const next = nextPayment(p);
  if (!next) {
    const last = [...p.payments].sort((a,b)=>b.date.localeCompare(a.date))[0];
    return last?.status === '已缴费' && addMonths(last.date, months) >= end ? 0 : undefined;
  }
  let count = 1;
  let index = Math.floor(((Number(next.date.slice(0,4))-Number(p.effectiveDate.slice(0,4)))*12 + Number(next.date.slice(5,7))-Number(p.effectiveDate.slice(5,7))) / months) + 1;
  if (next.date >= end) return undefined;
  for (let i = Math.max(1,index); i < 2400; i++) {
    const candidate = addMonths(p.effectiveDate, i * months);
    if (candidate >= end) return count;
    if (candidate > next.date) count++;
  }
  return undefined;
}
