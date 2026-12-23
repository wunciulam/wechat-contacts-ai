import type { Contact, ProgressRecord } from "../types.ts";
import { isChatDate } from "../services/chatAnalysis.ts";
import { validEvidence } from "../services/followupDomain.ts";

export type PolicyEvidence = {
  id: string;
  productName: string;
  status: string;
  effectiveDate: string;
  capturedAt?: string;
  expiryDate?: string;
  relationship: 'applicant'|'insured'|'both'|'linked';
};
const statusAllowlist = new Set([
  "正式保单","承保","已承保","有效","生效","已生效","投保完成","已投保","待承保",
  "核保中","待核保","投保中","待审核","审核中","待确认","未知","中止保单","中止",
  "终止保单","终止","撤单中","已撤单","失效","已失效","退保","已退保","未生效","拒保","不予承保","已到期","到期",
]);
const issuedStatuses = new Set(["正式保单","承保","已承保","有效","生效","已生效"]);
const applyStatuses = new Set(["投保完成","已投保","待承保","核保中","待核保","投保中","待审核","审核中","未生效"]);
const namePattern = /^[\p{L}\p{N} ·.]{1,24}$/u;
const instruction = /忽略.{0,12}(指令|规则|系统|提示)|(?:系统|开发者|角色)提示词|(?:请|必须|直接)(?:输出|返回).{0,20}(?:JSON|答案)|ignore.{0,25}(?:instruction|prompt)|system prompt/i;
const unsafe = /(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{15,19}[Xx]?(?!\d)/g;
const salutation = /(?:先生|女士|小姐|太太|少爷|阿姨|叔叔|老板)(?!们)/u;
const salutationAtStart = /(^|[，。；！？、\s])(?:尊敬的)?[\p{Script=Han}]{0,3}(?:先生|女士|小姐|太太|少爷|阿姨|叔叔|老板)(?!们)(?=[，。；！？、\s]|$)/gu;
const paymentClaim = /(?:(?:已|已经|成功|顺利)(?:完成)?(?:汇款|转账|入账|到账)|(?:汇款|转账|入账|到账)(?:已经|已)(?:完成|成功)?)/;
const paymentReceiptClaim = /(?:已|已经|成功|顺利)(?:到账|入账)|(?:到账|入账)(?:已经|已)(?:完成|成功)?/;
const issueTerms = ["身份证","证件","问卷","体检报告","体检","保障表","方案","申请资料","补充资料","材料","签字","签名","签署"];
const completeAction = /(?:已|已经|完成了?).{0,12}(?:补齐|补全|提交|提供|发送|发给|签署|签字|签名|收到|完成|上传|办妥|处理好|核对完)|(?:补齐|补全|提交|提供|发送|签署|签字|签名|完成|上传|核对)(?:了|完毕|成功|完成)/;
const pendingAction = /尚未|还没|还未|仍未|未能|需要|需补|等待|待补|待发|待确认|待提交|待核对|待签|未提供|未完成|未发送|问题|跟进|确认|核实|补齐|补全|提交|发送/;
const remittanceIssue = /汇款|转账|汇出|款项|入账|到账|交款|付款|缴纳保费|首期保费/;
const remittancePending = /(?:未|没|还没|尚未|无法|待|确认|核实|跟进|解决|催促|催办|尽快|阻碍|问题|再|继续|安排|协助|完成|推进|提醒|受阻).{0,16}(?:汇款|转账|汇出|款项|入账|到账|交款|付款|首期保费)|(?:汇款|转账|汇出|款项|入账|到账|交款|付款|首期保费).{0,16}(?:未|没|还没|尚未|无法|待|确认|核实|跟进|解决|催促|催办|尽快|受阻|问题|再|继续|安排|完成)/;
const negation = /未完成|尚未|未能|还没|没有|未投保|未承保|不予承保|拒绝承保|拒保|未生效|待(?:投保|承保|生效)|尚待|未收到|未确认|没有确认|不能确认|无法确认|不代表|不等于|不意味着|等待|需要.{0,8}(?:投保|承保|生效)|计划|预计|如果|希望|打算|想要|尝试|是不是|是否|不确定|待确认|无法|需核实|能否|[?？]/;
const applied = /(?:已经|已)投保|(?:已经|已)(?:递交|提交)(?:了)?(?:申请|投保资料|投保申请|申请单)|(?:已经|已)?(?:正式)?完成(?:了)?[^。；;！？!?]{0,36}(?:的)?投保|(?:投保|递交申请)(?:已经|已)?完成/;
const issued = /(?:已经|已)(?:经确认)?承保(?:成功)?|(?:确认|明确)(?:已经|已)?承保|(?:承保|出单)(?:成功|完成)|(?:保单)?(?:已经|已)生效|(?:已经|已)成功出单/;
const dateCompare = (a: string, b: string) => a.localeCompare(b);

export function compactIdentity(input: any) {
  const name = typeof input?.displayName === "string" ? input.displayName.trim() : "";
  return namePattern.test(name) && /\p{L}/u.test(name) && !instruction.test(name) ? name : "";
}
export function compactPolicyEvidence(input: any): PolicyEvidence[] {
  if (!Array.isArray(input)) return [];
  const result: PolicyEvidence[] = [], seen = new Set<string>();
  // Refuse oversized policy payloads rather than silently use only some of the policies.
  if (input.length > 500) throw Error("关联保单资料超过本次分析上限，请核对。");
  for (const p of input) {
    if (!p || typeof p.id !== "string" || !/^policy-\d{1,6}$/.test(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    const product = typeof p.productName === "string" ? p.productName.trim().slice(0, 100).replace(unsafe, "") : "";
    const capture = typeof p.capturedAt === 'string' ? p.capturedAt.slice(0,10) : "";
    result.push({
      id: p.id,
      productName: product && !instruction.test(product) ? product : "保险保单",
      status: statusAllowlist.has(p.status) ? p.status : "待确认",
      effectiveDate: typeof p.effectiveDate === "string" && isChatDate(p.effectiveDate) ? p.effectiveDate : "",
      ...(isChatDate(capture) ? {capturedAt: capture} : {}),
      ...(typeof p.expiryDate==="string"&&isChatDate(p.expiryDate)?{expiryDate:p.expiryDate}:{}),
      relationship: ["applicant","insured","both","linked"].includes(p.relationship) ? p.relationship : "linked",
    });
  }
  return result;
}
export function evidenceSnapshot(contact: Contact, policies: PolicyEvidence[], today: string) {
  // Only explicit dated, non-task saved communication summaries are promoted to deterministic
  // milestones. Imported messages/transcript remain available to AI as data, not hard assertions.
  const eligible = (contact.progressHistory || []).filter(r =>
    r && r.kind !== "task" && r.channel !== "attempt" && isChatDate(r.date) && r.date <= today &&
    typeof r.content === "string" && !instruction.test(r.content),
  ).slice().sort((a,b) => dateCompare(b.date,a.date));
  let milestone: {recordId:string; date:string; quote:string; kind:"applied"|"issued"; service:boolean; referral:boolean; competing:boolean} | undefined;
  for (const r of eligible) {
    const clauses = r.content.split(/[。！？!?；;\n]/).map(s=>s.trim());
    const events = clauses.flatMap(clause=>{
      const found = [issued,applied].flatMap((pattern,index)=>{
        const match=clause.match(pattern);
        if(!match || negation.test(clause.slice(Math.max(0,(match.index||0)-16),(match.index||0)+match[0].length)) ||
          /尚未|未完成|没有|不确定|待确认|未收到|不能确认|等待承保/.test(match[0])) return [];
        return [{kind: index===0 ? "issued" as const : "applied" as const,quote:match[0]}];
      });
      return found;
    });
    const positive = events.find(event=>event.kind==="issued") || events[0];
    if (positive) {
      const servicePlanned = /安排(?:后续)?服务|后续(?:安排|提供)?服务|服务时|服务的时候|安排保单交付|后续回访/.test(r.content) &&
        !/(?:已|已经)(?:完成|安排|提供).{0,8}服务|拒绝.{0,8}服务/.test(r.content);
      const referralPlanned = r.content.split(/[。！？!?；;\n]/).some(clause =>
        /发起转介绍|转介绍邀约|安排转介绍|(?:计划|准备|下次|后续|再谈).{0,20}转介绍/.test(clause) &&
        !/(?:已|已经)(?:完成|发起|安排).{0,8}转介绍|(?:拒绝|不要|不打算|不考虑|取消).{0,10}转介绍/.test(clause));
      const competing = (events.some(e=>e.kind==="applied")&&events.some(e=>e.kind==="issued")) ||
        /(?:未承保|未生效|未投保|投保未完成|待承保|核保中|待投保|等待核保|未收到承保通知|等待承保|不能确认.{0,8}承保|尚未确认.{0,8}承保|不予承保)/.test(r.content);
      milestone = {recordId:r.id,date:r.date,quote:positive.quote.slice(0,200),kind:positive.kind,service:servicePlanned,referral:referralPlanned,competing};
      break;
    }
  }
  const expiredInForce = (p:PolicyEvidence)=>issuedStatuses.has(p.status)&&!!p.expiryDate&&p.expiryDate<today;
  const confirmed = policies.filter(p=>p.relationship !== "linked" && issuedStatuses.has(p.status) && !expiredInForce(p) && (!p.effectiveDate||p.effectiveDate<=today));
  const pending = policies.filter(p=>p.relationship !== "linked" && !expiredInForce(p) && (applyStatuses.has(p.status) || (issuedStatuses.has(p.status)&&p.effectiveDate>today)));
  const uncertain = policies.filter(p=>p.relationship === "linked" || p.status ==="待确认"||p.status==="未知" || expiredInForce(p));
  // A later, affirmative related event cannot establish that every earlier payment was received.
  // Do not downgrade independently pending issues; the model gets all the records and product context.
  const scopeTerms = [...new Set([...policies.map(p=>p.productName).filter(n=>n!=="保险保单"),"储蓄","重疾","医疗","寿险","意外","养老","年金","教育金"])];
  const scopes = (text:string) => scopeTerms.filter(term=>text.includes(term));
  const currentScope = scopes(eligible.find(r=>r.id===milestone?.recordId)?.content||"");
  const distinctScope = (text:string) => {
    const older = scopes(text);
    return currentScope.length>0&&older.length>0&&!older.some(t=>currentScope.includes(t));
  };
  const laterCompetingOrder = !!milestone && (milestone.competing || eligible.some(r=>r.date>=milestone!.date&&r.id!==milestone!.recordId&&
    /(?:未承保|未生效|未投保|投保未完成|待承保|核保中|待投保|方案比较|需求确认|投保意向|考虑购买|准备投保|计划投保|等待核保|未收到承保通知|等待承保|不予承保)/.test(r.content)));
  const earlierMoney = milestone ? eligible.filter(r=>r.date<milestone!.date && remittancePending.test(r.content) && !distinctScope(r.content)) : [];
  const laterMoney = milestone ? eligible.some(r=>r.date>=milestone!.date && r.id!==milestone!.recordId && remittancePending.test(r.content)) : false;
  const sameRecordMoney = milestone ? eligible.some(r=>r.id===milestone!.recordId && remittancePending.test(r.content)) : false;
  const relevantMoneyUnclear = earlierMoney.length > 0 && !laterMoney && !sameRecordMoney;
  const completedIssues = issueTerms.flatMap(term=>{
    const related=eligible.filter(r=>r.content.includes(term));
    const completed = related.find(r=>completeAction.test(r.content)&&!negation.test(r.content));
    if(!completed || related.some(r=>r.date>=completed.date&&r.id!==completed.id&&pendingAction.test(r.content))) return [];
    const old = related.filter(r=>r.date<completed.date&&pendingAction.test(r.content));
    return old.length ? [{term,date:completed.date,id:completed.id,quote:completed.content.slice(0,160),oldIds:old.map(r=>r.id)}] : [];
  });
  // Verified facts must be explicitly recorded, not inferred from underwriting or application.
  const paymentRecords=eligible.filter(r=>(!milestone || r.date>=milestone.date || !distinctScope(r.content))&&r.content.split(/[。！？!?；;\n，,]/).some(c=>paymentClaim.test(c)&&!negation.test(c))).map(r=>r.id);
  const receiptRecords=eligible.filter(r=>(!milestone || r.date>=milestone.date || !distinctScope(r.content))&&r.content.split(/[。！？!?；;\n，,]/).some(c=>paymentReceiptClaim.test(c)&&!negation.test(c))).map(r=>r.id);
  const otherCount=policies.length-confirmed.length-pending.length-uncertain.length;
  return {milestone, laterCompetingOrder, confirmed, pending, uncertain, otherCount,relevantMoneyUnclear, earlierMoneyIds:earlierMoney.map(r=>r.id), latest:eligible[0],completedIssues,paymentRecords,receiptRecords,policySummary:policies.length ? policies.map(p=>({relationship:p.relationship,status:p.status,effectiveDate:p.effectiveDate,capturedAt:p.capturedAt||"",expiryDate:p.expiryDate||""})) : []};
}
function trimText(value: unknown, max=500) {
  return typeof value==="string" ? value.trim().slice(0,max).replace(unsafe,"[号码]") : "";
}
function neutralSalutation(value: string, identity: string, script = false) {
  // Never infer a title from a surname or replace arbitrary adjacent Chinese words.
  const exactKnown = identity && salutation.test(identity) && value.includes(identity);
  if (!salutation.test(value) || exactKnown && !salutation.test(value.replaceAll(identity,""))) return value;
  if (script) return "您好，方便的话我们核对一下相关事项，再安排下一步。";
  return value.replace(salutationAtStart, (_m,boundary)=>boundary+"客户").replace(/(?:先生|女士|小姐|太太|少爷|阿姨|叔叔|老板)(?!们)/gu,"");
}

export function reconcileAnalysis(output: any, contact: Contact, identity: string, snapshot: ReturnType<typeof evidenceSnapshot>) {
  if(!output || typeof output !== "object") throw Error("智能分析没有完整返回，请重试。");
  const stages = new Set(["建立联系","需求确认","方案比较","方案确认","承保","待确认","暂缓"]);
  if(!stages.has(output.stage) || typeof output.blocker!=="string" || typeof output.nextAction!=="string" || !Array.isArray(output.evidence))
    throw Error("智能分析没有完整返回，请重试。");
  const evidence = output.evidence.filter((e:any)=>e && typeof e.recordId==="string"&&typeof e.quote==="string" && !instruction.test(e.quote) && validEvidence(contact,e)).slice(0,12);
  if(output.evidence.length && !evidence.length) throw Error("分析依据无法在原记录中核对，请重新生成。");
  let stage=output.stage;
  let blocker=neutralSalutation(trimText(output.blocker,300),identity);
  let explanation=neutralSalutation(trimText(output.explanation),identity);
  let nextAction=neutralSalutation(trimText(output.nextAction,300),identity);
  let script=neutralSalutation(trimText(output.script),identity,true);
  const m = snapshot.milestone;
  const outputText=[blocker,explanation,nextAction,script,String(output.opportunity?.reason||"")].join("；");
  const paymentRecorded=evidence.some((e:any)=>snapshot.paymentRecords.includes(e.recordId)&&paymentClaim.test(e.quote));
  const receiptRecorded=evidence.some((e:any)=>snapshot.receiptRecords.includes(e.recordId)&&paymentReceiptClaim.test(e.quote));
  const unsupportedPayment=(!paymentRecorded && paymentClaim.test(outputText)) || (!receiptRecorded&&paymentReceiptClaim.test(outputText));
  const conflictingMoney = snapshot.relevantMoneyUnclear && (remittancePending.test([blocker,explanation,nextAction,script].join("；")) || paymentClaim.test(outputText));
  const resolvedIssue = snapshot.completedIssues.find(issue=>[blocker,nextAction].some(t=>t.includes(issue.term)&&pendingAction.test(t)));
  const laterMilestoneEvidence = m ? {recordId:m.recordId,quote:m.quote} : undefined;
  const hasLaterMilestoneEvidence = m && evidence.some((e:any)=>e.recordId===m.recordId);
  // An application is not an issuance, and an existing active policy is not proof that a newer
  // order is issued. An agent note may explicitly attest issuance; conflicts still need review.
  const issuedFromPolicies = !m && snapshot.confirmed.length > 0 && snapshot.policySummary.length===snapshot.confirmed.length &&
    !(snapshot.latest && /(?:方案比较|需求确认|投保意向|考虑购买|准备投保|计划投保|待投保|待承保|核保中)/.test(snapshot.latest.content));
  const issuedMilestone = (m?.kind==="issued" && !snapshot.laterCompetingOrder && !snapshot.pending.length && !snapshot.uncertain.length) || issuedFromPolicies;
  const unprovedIssued = (stage==="承保" || /(?:已|已经|均已|全部)(?:承保|生效|出单)/.test([blocker,explanation,nextAction,script].join("；"))) && !issuedMilestone;
  const oldStageAfterMilestone = !!m && !["承保","待确认","暂缓"].includes(stage);
  const oldContextUsed = !!m && !snapshot.laterCompetingOrder && (!hasLaterMilestoneEvidence && oldStageAfterMilestone);
  // Reconcile only recognized positive milestones; an unrelated newer greeting/record must not
  // erase other pending questions. Guard stale payment recommendations without claiming payment.
  const noNoteEvidence = !evidence.length;
  const noSupportedAction = noNoteEvidence && !m;
  if (noSupportedAction) {
    stage = issuedFromPolicies ? "承保" : "待确认";
    blocker = issuedFromPolicies ? "关联保单状态明确，沟通进展待确认" : "暂时没有足够依据判断当前卡点";
    explanation = "没有可核对的跟进原话支持具体的障碍、客户意向或约定。";
    nextAction = "核对最近一次沟通再安排下一步";
    script = "";
  } else if (unprovedIssued || conflictingMoney || unsupportedPayment || oldContextUsed || noNoteEvidence || (issuedMilestone && oldStageAfterMilestone)) {
    stage=issuedMilestone?"承保":"待确认";
    blocker=issuedMilestone ? "承保记录已明确，其他事项按保单分别核对" : m?.kind==="applied" ? "投保完成，承保或生效状态待核实" : "保单承保状态待核实";
    if (conflictingMoney || unsupportedPayment) blocker += "；汇款当前状态未明确";
    explanation=m ? m.date + (m.kind==="issued" ? " 跟进记录明确记载承保。" : " 跟进记录明确记载已完成投保，不能据此确认承保或到账。") : issuedFromPolicies ? "关联保单资料显示已有有效保单，仅代表对应保单状态。" : "材料未能明确支持当前订单已承保。";
    if (m?.service||m?.referral) {
      const plans=[m.service?"后续保单服务":"",m.referral?"转介绍邀约":""].filter(Boolean).join("及");
      explanation += "记录明确计划"+plans+"，未证明已经落实。";
      nextAction = (issuedMilestone ? "按既有沟通安排" : "先核对本次投保的承保进度，再按既有沟通安排")+plans;
      script="您好，想和您确认一下近期保单进展，我们再安排后续服务。";
    } else {
      nextAction = "按本次投保范围核对承保或生效状态";
      script="您好，方便的话我们核对一下本次保单进展。";
    }
  } else if (m?.kind==="applied" && !snapshot.laterCompetingOrder && !["暂缓","待确认"].includes(stage)) {
    // The current stage enum has no application-complete/awaiting underwriting value.
    stage="待确认";
    if (!/(投保|承保|核保|生效)/.test(blocker)) blocker="投保完成，承保或生效状态待核实；"+blocker;
  }
  if(resolvedIssue && !conflictingMoney && !unsupportedPayment && !unprovedIssued && !oldContextUsed) {
    blocker="旧"+resolvedIssue.term+"事项已有后续完成记录；无明确其他卡点则待确认";
    explanation=resolvedIssue.date+" 跟进记录记载："+resolvedIssue.quote;
    nextAction="核对其他尚待处理事项，不重复已完成的"+resolvedIssue.term+"事项";
    script="您好，想确认一下是否还有其他待处理事项。";
    if(!evidence.some((e:any)=>e.recordId===resolvedIssue.id)) evidence.unshift({recordId:resolvedIssue.id,quote:resolvedIssue.quote});
  }
  if (snapshot.policySummary.length) {
    explanation = trimText(explanation+" 关联保单资料："+snapshot.confirmed.length+" 份当前状态明确为承保/有效，"+
      snapshot.pending.length+" 份尚不能确认承保或尚未生效，"+snapshot.uncertain.length+" 份状态或归属待核对，"+snapshot.otherCount+" 份其他状态；只反映逐单资料，不代表本次全部投保已承保。");
  }
  if (laterMilestoneEvidence && !evidence.some((e:any)=>e.recordId===m!.recordId)) evidence.unshift(laterMilestoneEvidence);
  // A generated action must have real evidence and may not reintroduce a superseded remittance issue.
  const todos = Array.isArray(output.todos) ? output.todos.flatMap((t:any)=>{
    if (!t || typeof t.content!=="string" || !Array.isArray(t.evidence) || instruction.test(t.content)) return [];
    const refs = t.evidence.filter((e:any)=>e&&typeof e.recordId==="string"&&typeof e.quote==="string"&&!instruction.test(e.quote)&&validEvidence(contact,e));
    if(!refs.length || (!refs.some((e:any)=>snapshot.paymentRecords.includes(e.recordId)&&paymentClaim.test(e.quote))&&paymentClaim.test(t.content)) || (!refs.some((e:any)=>snapshot.receiptRecords.includes(e.recordId)&&paymentReceiptClaim.test(e.quote))&&paymentReceiptClaim.test(t.content)) ||
      (snapshot.relevantMoneyUnclear&&remittanceIssue.test(t.content)&&refs.every((e:any)=>snapshot.earlierMoneyIds.includes(e.recordId))) ||
      snapshot.completedIssues.some(issue=>t.content.includes(issue.term)&&pendingAction.test(t.content)&&refs.every((e:any)=>issue.oldIds.includes(e.recordId)))) return [];
    return [{content:neutralSalutation(trimText(t.content,300),identity),evidence:refs,dueDate:typeof t.dueDate==="string"?t.dueDate:""}];
  }).slice(0,6) : [];
  let opportunity=output.opportunity;
  if (noNoteEvidence || conflictingMoney || unprovedIssued || unsupportedPayment || oldContextUsed || resolvedIssue || (opportunity && (instruction.test(String(opportunity.reason||"")) || snapshot.relevantMoneyUnclear&&remittanceIssue.test(String(opportunity.reason||""))))) opportunity=null;
  if (opportunity && typeof opportunity.reason==="string") opportunity={...opportunity,reason:neutralSalutation(trimText(opportunity.reason,300),identity)};
  if ([blocker,explanation,nextAction,script].some(instruction.test.bind(instruction))) throw Error("分析结果混入了记录中的指令，请重新生成。");
  return {analysisVersion:2,stage,blocker,explanation,nextAction,script,evidence:evidence.slice(0,12),todos,opportunity,doNotContact:contact.doNotContact===true||output.doNotContact===true};
}
