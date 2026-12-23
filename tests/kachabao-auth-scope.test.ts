import test from 'node:test';
import assert from 'node:assert/strict';
import {KachaScopeGuard,maskKachaAccount} from '../services/kachabaoAuthScope.ts';
const a={userId:'advisor-A',appId:'space-A',label:'a***@example.com'},b={userId:'advisor-B',appId:'space-B',label:'b***@example.com'};
test('A preview cannot commit after B changes or logout',async()=>{
 let current=a,writes=0;const guard=new KachaScopeGuard(async()=>current);const scope=await guard.bind();
 current=b;await assert.rejects(()=>guard.commit(scope,async()=>{},async()=>{writes++}));
 current=a;guard.invalidate();await assert.rejects(()=>guard.commit(scope,async()=>{},async()=>{writes++}));assert.equal(writes,0);
});
test('switch during source check fails before commit',async()=>{
 let current=a,writes=0;const guard=new KachaScopeGuard(async()=>current);const scope=await guard.bind();
 await assert.rejects(()=>guard.commit(scope,async()=>{current=b;guard.invalidate()},async()=>{writes++}));assert.equal(writes,0);
});
test('same-account session refresh does not lose valid scope, source check precedes write',async()=>{
 const guard=new KachaScopeGuard(async()=>({...a}));const scope=await guard.bind();let checked=false;
 await guard.commit(scope,async()=>{checked=true},async(s)=>{assert.equal(s.userId,a.userId);assert.ok(checked)});
});
test('stale bind and postwrite callback are invalidated',async()=>{
 let release!:()=>void;let current=a;const pending=new Promise<void>(r=>release=r);
 const guard=new KachaScopeGuard(async()=>{await pending;return current});const result=guard.bind();guard.invalidate();release();
 await assert.rejects(()=>result);const scope=await guard.bind();
 await assert.rejects(()=>guard.commit(scope,async()=>{},async()=>{current=b;guard.invalidate()}));
});
test('display only a masked account label',()=>{assert.equal(maskKachaAccount('advisor@example.com'),'ad***@example.com');});
