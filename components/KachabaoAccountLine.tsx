import {useId} from 'react';
export function KachabaoAccountLine({sourceLabel,file,targetLabel,previewOnly,checked,onChange,busy}:{
 sourceLabel:string;file:boolean;targetLabel:string;previewOnly:boolean;checked:boolean;onChange:(yes:boolean)=>void;busy:boolean;
}){
 const id=useId();
 return <section aria-label="导入账号" className="space-y-3 rounded-lg border border-gray-200 p-4 text-sm">
 <dl className="grid gap-3 sm:grid-cols-2"><div><dt className="text-xs text-gray-500">来源 · 咔嚓保</dt><dd className="mt-1 break-words font-medium">{file?'本地 CSV，无法验证来源账号':(sourceLabel||'已核验官网会话，账号名称不可见')}</dd></div>
 <div><dt className="text-xs text-gray-500">目标 · 保宝</dt><dd className="mt-1 break-words font-medium">{targetLabel||(previewOnly?'本地预览（不保存）':'无法确认目标账号')}</dd></div></dl>
 <details><summary className="cursor-pointer text-xs text-gray-600">如何换账号？</summary><p className="mt-2 text-xs leading-relaxed text-gray-500">换咔嚓保：在官网头像菜单退出，再登录目标账号，回保宝重新采集。换保宝：关闭此预览，在保宝账户菜单退出并重新登录。共用电脑建议每人使用独立的 Chrome 个人资料。</p></details>
 {previewOnly?<p role="note" className="text-xs text-gray-500">这是试用预览，不会保存客户或保单。正式导入请先登录自己的保宝账号。</p>:
 <label className="flex items-start gap-2" htmlFor={id}><input type="checkbox" id={id} checked={checked} disabled={busy||!targetLabel} onChange={e=>onChange(e.target.checked)} className="mt-1"/><span>{file?'我已核对文件来源，并确认导入到以上保宝账号':'我已核对来源和目标账号'}</span></label>}
 </section>;
}
