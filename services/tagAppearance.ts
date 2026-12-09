import type {TagTone} from '../components/ui/Tag';
const named:Record<string,TagTone>={成交客户:'green',潜在客户:'amber',医疗险:'blue',医疗保障:'blue',储蓄险:'violet',养老金:'amber',重疾险:'rose'};
const palette:TagTone[]=['blue','green','amber','violet','rose'];
export function customerTagTone(label:string):TagTone{
 if(named[label])return named[label];let hash=0;for(const char of label)hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0;return label?palette[hash%palette.length]:'neutral';
}
/** 分类颜色的七色循环表：sky/emerald/amber/violet/blue/pink/indigo。颜色写入分类数据，排序不再改变取色。 */
const categoryAccentPalette:{tone:TagTone;color:string}[]=[
 {tone:'blue',color:'#38bdf8'},
 {tone:'green',color:'#10b981'},
 {tone:'amber',color:'#f59e0b'},
 {tone:'violet',color:'#a855f7'},
 {tone:'blue',color:'#3b82f6'},
 {tone:'rose',color:'#ec4899'},
 {tone:'violet',color:'#6366f1'},
];
export const categoryColors:string[]=categoryAccentPalette.map(item=>item.color);

/** 按循环顺序取第一个未使用的分类主色；七色都用过时按已用数量取模。 */
export function nextCategoryColor(usedColors:string[]):string{
 const used=new Set(usedColors.map(color=>color.trim().toLowerCase()));
 const free=categoryColors.find(color=>!used.has(color));
 return free??categoryColors[usedColors.length%categoryColors.length];
}

/**
 * 把颜色写入分类数据：按顺序保留合法且未重复的颜色，
 * 缺失、不在七色表内或与前面重复的分类重新分配一个未使用主色。
 */
export function normalizeCategoryColors<T extends {color?:string}>(categories:T[]):{categories:(T&{color:string})[];changed:boolean}{
 const used:string[]=[];let changed=false;
 const next=categories.map(category=>{
  const current=typeof category.color==='string'?category.color.trim():'';
  const canonical=categoryColors.find(color=>color===current.toLowerCase());
  if(canonical&&!used.includes(canonical)){
   used.push(canonical);
   if(current===canonical)return category;
   changed=true;
   return {...category,color:canonical};
  }
  const assigned=nextCategoryColor(used);used.push(assigned);changed=true;
  return {...category,color:assigned};
 });
 return {categories:next as (T&{color:string})[],changed};
}

export function categoryTagTone(color?:string):TagTone{
 const colors:Record<string,TagTone>={'#38bdf8':'blue','#10b981':'green','#f59e0b':'amber','#a855f7':'violet','#3b82f6':'blue','#ec4899':'rose','#6366f1':'violet','#ef4444':'rose','#f97316':'amber','#84cc16':'green','#06b6d4':'blue','#8b5cf6':'violet','#6b7280':'neutral'};return colors[color?.trim().toLowerCase()||'']||'neutral';
}
