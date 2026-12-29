import { useEffect, useRef, useState } from "react";
import type { Contact, FollowupAnalysis } from "../types";
import { analysisSpace } from "./analysisPolicySnapshot";
import { analyzeCustomer } from "./followupAiClient";
import { aiRequestConfig } from "./aiProvider";
import { revision, hasAnalysisInputs } from "./followupDomain";

type Options = {
  resolve: (id: string) => Promise<Contact>;
  save: (snapshot: Contact, result: FollowupAnalysis) => Promise<unknown>;
};
type State = {busy: boolean; error: string};
type RefreshJob = { promise: Promise<void>; manualRequested: boolean };
const empty:State = {busy:false,error:""};

// Own the entire operation (read evidence -> model -> guarded save), not just
// the POST. Workbench, dialog and save callbacks can all observe the same edit.
export function useCustomerAnalysisRefresh(options:Options) {
  const latest = useRef(options);
  latest.current = options;
  const running=useRef(new Map<string,RefreshJob>()), attempted=useRef(new Set<string>());
  const generation=useRef(new Map<string,number>()), timers=useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const alive=useRef(true);
  const [states,setStates]=useState<Record<string,State>>({});
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false; timers.current.forEach(clearTimeout); timers.current.clear();};
  },[]);
  const scope=analysisSpace(), keyFor=(id:string)=>JSON.stringify([scope,id]);
  const current=()=>alive.current && analysisSpace()===scope;
  async function refresh(id:string, automatic=false) {
    if(!current()) return;
    const k=keyFor(id);
    let g=0;
    const begin=()=>{g=(generation.current.get(k)||0)+1;generation.current.set(k,g);};
    const set=(s:State)=>{ if(current() && generation.current.get(k)===g) setStates(old=>({...old,[k]:s})); };
    if (!automatic) {begin();set({busy:true,error:""});}
    try {
      const c=await latest.current.resolve(id);
      if(!current()) return;
      if(!hasAnalysisInputs(c)) { if(automatic) return; throw Error("先添加跟进记录或关联保单，再生成分析。"); }
      const rev=revision(c), key=JSON.stringify([scope,id,rev]);
      let job=running.current.get(key);
      if(!job) {
        if(automatic && (c.followupAnalysis?.revision===rev || attempted.current.has(key))) return;
        if(automatic) attempted.current.add(key);
        const snapshot=structuredClone(c);
        const flight: RefreshJob = { promise: Promise.resolve(), manualRequested: !automatic };
        flight.promise=(async()=>{
          if(automatic) {
            // The health check contains no customer data. A failed/unconfigured
            // provider never causes periodic POSTs. Manual retry is always available.
            const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),8000);
            try {
              if(!aiRequestConfig()?.apiKey) {
                const res=await fetch("/api/followup-ai",{signal:ctl.signal});
                if(!res.ok) throw Error("分析服务暂不可用，请点更新分析重试。");
                if(!(await res.json()).configured) throw Error("AI 服务尚未配置，请检查 AI 设置后重试。");
              }
            } catch(error) {
              // The explicit retry may have joined while automatic evidence/health
              // was in flight. Its intent is already to attempt the actual request;
              // an advisory health failure must not swallow that retry. Automatic
              // only jobs still stop before sending any customer data.
              if(!flight.manualRequested) throw error;
            } finally {clearTimeout(timer);}
          }
          if(!current()) return;
          const result=await analyzeCustomer(snapshot);
          if(!current()) return;
          await latest.current.save(snapshot,result);
        })().finally(()=>{ if(running.current.get(key)===flight) running.current.delete(key); });
        running.current.set(key,flight); job=flight;
      } else if(!automatic) job.manualRequested=true;
      if(automatic) begin();
      set({busy:true,error:""});
      await job.promise;
      set(empty);
    } catch(e) {
      if(!g) begin();
      const message=e instanceof Error ? e.message : "分析未更新，请稍后重试。";
      set({busy:false,error:message});
      if(!automatic) throw e;
    }
  }
  const schedule=(id:string)=>{
    const k=keyFor(id);
    clearTimeout(timers.current.get(k));
    timers.current.set(k,setTimeout(()=>{ timers.current.delete(k); void refresh(id,true); },1200));
  };
  return {refresh,schedule,state:(id:string)=>states[keyFor(id)]||empty};
}
