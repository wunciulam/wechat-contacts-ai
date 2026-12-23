// An opaque receipt is valid only in the issuing extension, source tab and destination
// document. It is kept in memory; it is not an account ID or a browser credential.
export const isKachaReceipt = (value: unknown): value is string =>
 typeof value==='string' && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value);
const invalid='咔嚓保账号或订单页已变化，旧预览已清除。请重新采集。';
export function verifyKachaSource(sourceReceipt: string, timeoutMs=12000): Promise<void> {
 if (!isKachaReceipt(sourceReceipt)) return Promise.reject(Error(invalid));
 return new Promise((resolve,reject)=>{
  const requestId=crypto.randomUUID();
  function end(error?:string){clearTimeout(timer);window.removeEventListener('message',receive);error?reject(Error(error)):resolve();}
  function receive(event:MessageEvent){
   const d=event.data;
   if(event.source!==window||event.origin!==location.origin||d?.type!=='BAOBAO_KCB_SOURCE_RESULT'||d.requestId!==requestId||d.sourceReceipt!==sourceReceipt)return;
   if(d.ok!==true){end(invalid);return;} end();
  }
  const timer=window.setTimeout(()=>end('未能复核当前咔嚓保账号，旧预览已清除。请重新采集。'),timeoutMs);
  window.addEventListener('message',receive);
  window.postMessage({type:'BAOBAO_KCB_VERIFY_SOURCE',requestId,sourceReceipt},location.origin);
 });
}
