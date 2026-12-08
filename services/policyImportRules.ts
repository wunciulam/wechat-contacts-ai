export function excludedPolicyImport(status:unknown):boolean {
  const value=String(status??'').trim();
  return ['17','22'].includes(value)||/终止/.test(value)||/撤单/.test(value)&&!/撤单中|撤单失败/.test(value);
}
// Verified against Mingya's policy-list status choices, not order/risk statuses.
export function mingyaStatusLabel(value:unknown):string {
  const status=String(value??'').trim();
  if(/[\u4e00-\u9fff]/.test(status))return status;
  return ({'16':'正式保单','17':'终止保单','18':'中止保单','21':'撤单中','22':'已撤单'} as Record<string,string>)[status]||`明亚状态（${status||'未知'}）`;
}

// FWD portal in-force policy statuses are returned under policy_status_key=G1 (Inforce).
export function fwdStatusLabel(value: unknown): string {
  const status = String(value ?? "").trim();
  if (/[\u4e00-\u9fff]/.test(status)) return status;
  return ({ "1": "正式保单", "2": "正式保单", "3": "正式保单", "4": "正式保单",
    "V": "正式保单", "X": "正式保单", "Z": "正式保单", "W": "正式保单" } as Record<string, string>)[status] || `FWD 状态（${status || "未知"}）`;
}

