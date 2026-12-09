import React from "react";
import { X } from "lucide-react";
const tones = {
  neutral: "ui-tag-neutral",
  blue: "ui-tag-blue",
  green: "ui-tag-green",
  amber: "ui-tag-amber",
  violet: "ui-tag-violet",
  rose: "ui-tag-rose",
  inverse: "ui-tag-inverse",
};
export type TagTone = keyof typeof tones;
export default function Tag({
  tone = "neutral",
  children,
  className = "",
  onRemove,
  removeLabel,
}: {
  tone?: TagTone;
  children: React.ReactNode;
  className?: string;
  key?: React.Key;
  onRemove?:()=>void;
  removeLabel?:string;
}) {
  return (
    <span
      className={`ui-tag ${tones[tone]} ${className}`}
      data-tone={tone}
    >
      <span className="ui-tag-label">{children}</span>
      {onRemove&&<button type="button" className="ui-tag-remove" aria-label={removeLabel||`移除${String(children)}`} onClick={e=>{e.stopPropagation();onRemove();}}><X size={12}/></button>}
    </span>
  );
}
