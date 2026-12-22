import type {ReactNode} from 'react';
import {Check} from 'lucide-react';

/** Shared, provider-neutral visuals. No data matching or save behavior belongs here. */
export function PolicyImportTotals({items,compact=false}:{items:ReadonlyArray<readonly [string,number]>;compact?:boolean}) {
  return <dl className="wb-policy-import-totals grid grid-cols-2 sm:grid-cols-4">
    {items.map(([label,value])=><div key={label}><dt className="text-xs text-gray-500">{label}</dt><dd className={compact?'mt-1.5 text-sm font-semibold tabular-nums':'text-lg font-semibold'}>{value}</dd></div>)}
  </dl>;
}
export function PolicyImportSuccess({title,children}:{title:string;children:ReactNode}) {
  return <div className="space-y-2" role="status"><h3 className="flex items-center gap-2 font-semibold"><Check size={18}/>{title}</h3><p className="text-gray-600">{children}</p></div>;
}
export function PolicyImportReviewRow({children}:{children:ReactNode;key?:string}) {
  return <div className="grid items-start gap-x-6 gap-y-3 border-b border-gray-100 pb-4 sm:grid-cols-2">{children}</div>;
}
