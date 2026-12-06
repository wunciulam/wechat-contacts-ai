import React from 'react';
import StatusBadge, { type StatusTone } from './ui/StatusBadge';
export default function PolicyStatus({status}:{status:string}) {
  const tone:StatusTone=/失效|拒保/.test(status)?'danger':/终止|退保|撤单/.test(status)?'neutral':/待|核保|明亚状态/.test(status)?'warning':/正式|有效|生效/.test(status)?'success':'neutral';
  return <StatusBadge tone={tone}>{status||'待补充'}</StatusBadge>;
}
