import type { Contact, Policy } from "../types.ts";
import type { ManagedPolicy } from "./renewal.ts";
import { isChatDate } from "./chatAnalysis.ts";
import { contactNameKey } from "./contactIdentity.ts";

/** Follow-up analysis gets only these fields from a linked contract. Never
 * forward the policy object (it contains identity documents, accounts, etc.). */
export type PolicyEvidence = {
  id: string;
  productName: string;
  status: string;
  effectiveDate: string;
  capturedAt?: string;
  expiryDate?: string;
  relationship: "applicant" | "insured" | "both" | "linked";
};
export function safeContactDisplayName(c: Pick<Contact, "remarkName" | "nickname">): string {
  for (const candidate of [c.remarkName, c.nickname]) {
    const name = String(candidate || "").trim();
    if (name.length <= 24 && /\p{L}/u.test(name) && /^[\p{L}\p{M}·. -]+$/u.test(name) && !/(忽略|提示词|指令|输出|返回|system prompt)/i.test(name)) return name;
  }
  return "";
}
function evidenceDate(value: unknown): string {
  const d = String(value || "").slice(0, 10);
  return isChatDate(d) ? d : "";
}
const policyStatusLabels: Record<string, string> = {
  "正式保单": "正式保单", "有效": "有效",
  "保单有效": "有效", "生效": "有效", "承保": "承保", "已承保": "承保",
  "已生效": "有效", "投保完成": "投保完成", "已投保": "投保完成",
  "申请中": "投保中", "投保中": "投保中", "待承保": "待承保",
  "核保中": "核保中", "待核保": "核保中", "审核中": "核保中", "待审核": "核保中",
  "未生效": "未生效", "待生效": "未生效", "待签发": "未生效",
  "中止保单": "中止保单", "中止": "中止保单",
  "终止保单": "终止保单", "终止": "终止保单",
  "已撤单": "已撤单", "撤单": "已撤单", "撤单中": "撤单中",
  "退保": "退保", "已退保": "退保", "拒保": "拒保", "不予承保": "拒保", "已拒保": "拒保",
  "失效": "失效", "已失效": "失效", "已到期": "已到期", "到期": "已到期",
  "inforce": "有效", "in force": "有效", "active": "有效",
  "issued": "承保", "pending": "待确认",
  "terminated": "终止保单", "lapsed": "失效",
};
function safeStatus(value: unknown): string {
  const label = String(value || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(policyStatusLabels, label) ? policyStatusLabels[label] : "待确认";
}
function safeProductName(p: Policy): string {
  const label = String(p.productName || "").trim().replace(/\s+/g, " ");
  // Avoid allowing account-like identifiers, arbitrary long notes or controls.
  // A contract label is optional; use a safer category for malformed names.
  if (label && label.length <= 48 && !/\d{5,}/.test(label) && /^[\p{L}\p{M}\p{N} .·()（）+\-]+$/u.test(label)) return label;
  const candidate = String(p.insuranceType || "").trim();
  return /^(医疗险|重疾险|寿险|年金险|储蓄险|意外险|财产险|养老险)$/.test(candidate) ? candidate : "保险保单";
}
function relation(c: Contact, p: ManagedPolicy): PolicyEvidence["relationship"] | undefined {
  const hasExplicitLink = Boolean(p.applicantId || p.insuredId);
  if (hasExplicitLink) {
    const a = p.applicantId === c.id, b = p.insuredId === c.id;
    return a && b ? "both" : a ? "applicant" : b ? "insured" : undefined;
  }
  // Legacy attached policies are already part of this customer's explicit
  // saved record. A name match only describes a role; it never finds a new link.
  const names = new Set([c.remarkName, c.nickname].map(contactNameKey).filter(Boolean));
  const a = names.has(contactNameKey(p.applicant)),
    b = names.has(contactNameKey(p.insured));
  return a && b ? "both" : a ? "applicant" : b ? "insured" : "linked";
}
export function policyEvidence(c: Contact): PolicyEvidence[] {
  return (c.policies || []).slice()
    .sort((a,b) => String(a.id).localeCompare(String(b.id)))
    .flatMap((p) => {
      if (!p?.id) return [];
      const relationship = relation(c, p as ManagedPolicy);
      if (!relationship) return [];
      return [{
        productName: safeProductName(p),
        status: safeStatus(p.status),
        effectiveDate: evidenceDate(p.effectiveDate),
        capturedAt: evidenceDate(p.mingya?.capturedAt || p.fwd?.capturedAt || (p as ManagedPolicy).importedAt) || undefined,
        ...(evidenceDate(p.expiryDate || p.mingya?.expiryDate || p.fwd?.expiryDate) ? {expiryDate:evidenceDate(p.expiryDate || p.mingya?.expiryDate || p.fwd?.expiryDate)} : {}),
        relationship,
      }];
    })
    .map((p,i) => ({id: "policy-" + (i+1), ...p}));
}
