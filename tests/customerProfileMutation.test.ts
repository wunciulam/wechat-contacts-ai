import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCustomerProfile,applyProfileDraft,profileWritePayload} from '../services/customerProfileMutation.ts';
const base:any={id:'customer',remarkName:'示例客户',tags:['家庭'],policies:[],progressHistory:[{id:'old',content:'原记录'}],followupAnalysis:{stage:'需求确认'}};
test('inline profile save preserves concurrently added history, policies and analysis',()=>{
 const live={...structuredClone(base),policies:[{id:'new-policy'}],progressHistory:[...base.progressHistory,{id:'new'}],followupAnalysis:{stage:'方案确认'}};
 const saved=mergeCustomerProfile(live,{...base,address:'修改地址'},base);assert.equal(saved.address,'修改地址');assert.deepEqual(saved.policies,live.policies);assert.deepEqual(saved.progressHistory,live.progressHistory);assert.deepEqual(saved.followupAnalysis,live.followupAnalysis);
});
test('concurrent profile changes conflict, safe retries remain idempotent',()=>{
 assert.throws(()=>mergeCustomerProfile({...base,address:'另一页面'}, {...base,address:'新地址'},base),/另一页面修改/);
 const same=mergeCustomerProfile({...base,address:'新地址'},{...base,address:'新地址'},base);assert.equal(same.address,'新地址');assert.throws(()=>mergeCustomerProfile(undefined,base,base),/已删除/);
});

test('editing an older draft only applies the editable profile fields',()=>{
 const latest:any={...base,address:'first',policies:[{id:'new-policy'}],progressHistory:[{id:'latest'}],followupAnalysis:{stage:'方案比较'},followUpStatus:'idle'};
 const stale:any={...base,address:'second',phoneNumber:'13800000000'};
 const next=applyProfileDraft(latest,stale);assert.equal(next.address,'second');assert.deepEqual(next.policies,latest.policies);assert.deepEqual(next.progressHistory,latest.progressHistory);assert.deepEqual(next.followupAnalysis,latest.followupAnalysis);assert.equal(next.followUpStatus,'idle');
});

test('profile edits send a field patch and preserve concurrent history and policies',()=>{
 const base={id:'c2',remarkName:'测试',nickname:'昵称',address:'旧地址',policies:[{id:'old'}],progressHistory:[{id:'r0'}]} as unknown as import('../types.ts').Contact;
 const input={...base,address:'新地址'};
 const live={...base,policies:[...base.policies,{id:'new'}],progressHistory:[...base.progressHistory,{id:'r1'}]} as typeof base;
 const patch=profileWritePayload(input,base);
 assert.deepEqual(patch.contact,{id:'c2',remarkName:'测试',nickname:'昵称',address:'新地址'});
 assert.deepEqual(patch.expected,{id:'c2',remarkName:'测试',nickname:'昵称',address:'旧地址'});
 const merged=mergeCustomerProfile(live,patch.contact as typeof base,patch.expected as typeof base);
 assert.equal(merged.address,'新地址');
 assert.deepEqual(merged.policies,live.policies);
 assert.deepEqual(merged.progressHistory,live.progressHistory);
 assert.equal(profileWritePayload(base).contact,base);
});
