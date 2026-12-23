// Keep preview identity separate from the mutable app-space and auth session.
export type KachaIdentity={userId:string;appId:string;label:string};
export type KachaAuthority=KachaIdentity;
export type KachaScope=KachaIdentity&{generation:number};
const changed=()=>new Error('当前保宝登录账号或数据空间已变化，请重新打开咔嚓保导入。');
export class KachaScopeGuard {
 private generation=0;
 private readAuthority:()=>Promise<KachaAuthority>;
 constructor(readAuthority:()=>Promise<KachaAuthority>){this.readAuthority=readAuthority;}
 invalidate(){this.generation++;}
 async bind():Promise<KachaScope>{
   const generation=this.generation, {userId,appId,label}=await this.readAuthority();
   if(generation!==this.generation||!userId||!appId)throw changed();
   return {generation,userId,appId,label};
 }
 async verify(scope:KachaScope):Promise<KachaAuthority>{
   if(scope.generation!==this.generation)throw changed();
   const a=await this.readAuthority();
   if(scope.generation!==this.generation||a.userId!==scope.userId||a.appId!==scope.appId)throw changed();
   return a;
 }
 async commit(scope:KachaScope,sourceCheck:()=>Promise<void>,send:(authority:KachaAuthority)=>Promise<void>){
   await this.verify(scope);
   await sourceCheck();
   const authority=await this.verify(scope);
   // No await between this identity verification and the pinned request dispatch.
   await send(authority);
   await this.verify(scope);
 }
}
export function maskKachaAccount(email:string){
 const at=email.indexOf('@');
 return at>0?email.slice(0,Math.min(2,at))+'***'+email.slice(at):'已验证的保宝账号';
}
