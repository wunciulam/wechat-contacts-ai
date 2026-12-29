import test from "node:test";
import assert from "node:assert/strict";
import { fetchAiJson, checkAbort } from "../services/aiTransport.ts";

test("AI requests work without newer mobile AbortSignal methods", async () => {
  const original = globalThis.fetch;
  const descriptors = [Object.getOwnPropertyDescriptor(AbortSignal,"any")!, Object.getOwnPropertyDescriptor(AbortSignal,"timeout")!, Object.getOwnPropertyDescriptor(AbortSignal.prototype,"throwIfAborted")!];
  try {
    Object.defineProperty(AbortSignal,"any",{value:undefined});
    Object.defineProperty(AbortSignal,"timeout",{value:undefined});
    Object.defineProperty(AbortSignal.prototype,"throwIfAborted",{value:undefined});
    globalThis.fetch = async () => new Response('{"tested":true}');
    const parent = new AbortController();
    assert.deepEqual((await fetchAiJson("/api/ai-settings",{},1000,parent.signal)).data,{tested:true});
    parent.abort();
    assert.throws(()=>checkAbort(parent.signal),{name:"AbortError"});
    await assert.rejects(fetchAiJson("/api/ai-settings",{},1000,parent.signal),{name:"AbortError"});
    globalThis.fetch = (_input,init) => new Promise((_resolve,reject) => init?.signal?.addEventListener("abort",()=>reject(new DOMException("Aborted","AbortError")),{once:true}));
    await assert.rejects(fetchAiJson("/api/test",{},10),{name:"AbortError"});
    const manual = new AbortController();
    const pending=fetchAiJson("/api/test",{},1000,manual.signal);
    manual.abort();
    await assert.rejects(pending,{name:"AbortError"});
  } finally {
    Object.defineProperty(AbortSignal,"any",descriptors[0]);
    Object.defineProperty(AbortSignal,"timeout",descriptors[1]);
    Object.defineProperty(AbortSignal.prototype,"throwIfAborted",descriptors[2]);
    globalThis.fetch=original;
  }
});
