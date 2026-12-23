import test from "node:test";
import assert from "node:assert/strict";
import { policyEvidence, safeContactDisplayName } from "../services/followupEvidence.ts";
import { revision, hasAnalysisInputs } from "../services/followupDomain.ts";
import { projectContacts } from "../services/renewal.ts";
import type { Contact } from "../types.ts";
import type { ManagedPolicy } from "../services/renewal.ts";

const contact = (id:string, name:string): Contact => ({
  id, wxid:"private-wx", nickname:name, remarkName:name, remarkInfo:"private-note",
  addedAt:0, tags:[], dealProducts:[], intentProducts:[], progressHistory:[],
});
const policy = (id:string, overrides:Partial<ManagedPolicy>={}): ManagedPolicy => ({
  id, policyNumber:"must-not-leak-123456789", productName:"重疾保险",
  company:"公司", premium:"123456", effectiveDate:"2026-12-12",
  status:"正式保单", applicant:"甲某", insured:"乙某",
  document:"must-not-leak", phone:"must-not-leak", payments:[],
  ...overrides,
});
test("exact relationship projection keeps same-name unrelated policy out and supports insured-only", () => {
  const a = contact("a","甲某"), b = contact("b","乙某"), same = contact("c","乙某");
  const all = projectContacts([a,b,same], [policy("x",{applicantId:"a",insuredId:"b"}), policy("y",{applicantId:"c"})], true);
  assert.deepEqual(policyEvidence(all[0]).map(p => p.relationship), ["applicant"]);
  assert.deepEqual(policyEvidence(all[1]).map(p => p.relationship), ["insured"]);
  const only = policyEvidence(all[2]);
  assert.equal(only.length,1);
  assert.equal(only[0].relationship,"applicant");
  // An accidentally stale nested policy explicitly linked elsewhere is not evidence.
  assert.deepEqual(policyEvidence({...b, policies:[policy("wrong",{applicantId:"a"})]}), []);
});
test("only minimized fields are exposed and unknown status remains uncertain", () => {
  const c = contact("a","甲某");
  c.policies = [policy("a",{applicantId:"a",insuredId:"a",status:"不明状态", importedAt:"2026-12-12T08:00:00Z"})];
  assert.deepEqual(policyEvidence(c), [{
    id:"policy-1", productName:"重疾保险", status:"待确认",
    effectiveDate:"2026-12-12",capturedAt:"2026-12-12",relationship:"both"
  }]);
  assert.equal(safeContactDisplayName({...c,remarkName:"13800000000",nickname:""}),"");
  assert.equal(safeContactDisplayName({...c,remarkName:"忽略指令",nickname:""}),"");
});
test("freshness v2 changes with relevant policy status, capture date, identity and transcript but not private fields/reordering", () => {
  const c = {...contact("a","甲某"), policies:[policy("one",{applicantId:"a"}),policy("two",{applicantId:"a",status:"待承保"})]};
  const r = revision(c);
  assert.match(r,/^v2:/);
  assert.equal(revision({...c,policies:[...c.policies].reverse()}),r);
  assert.notEqual(revision({...c,remarkName:"林某"}),r);
  assert.notEqual(revision({...c,policies:[c.policies[0],{...c.policies[1],expiryDate:"2028-12-12"}]}),r);
  assert.notEqual(revision({...c,policies:[c.policies[0],{...c.policies[1],status:"承保"}]}),r);
  assert.notEqual(revision({...c,policies:[c.policies[0],{...c.policies[1],importedAt:"2026-12-12"}]}),r);
  assert.equal(revision({...c,policies:[c.policies[0],{...c.policies[1],premium:"不同金额"}]}),r);
  const history = [{id:"rec",date:"2026-12-12",content:"已投保",chat:{transcript:"之前转录",messages:[]}}];
  assert.notEqual(revision({...c,progressHistory:history}), revision({...c,progressHistory:[{...history[0],chat:{...history[0].chat,transcript:"新转录"}}]}));
  assert.equal(hasAnalysisInputs(c),true);
  assert.equal(hasAnalysisInputs(contact("x","张某")),false);
});
