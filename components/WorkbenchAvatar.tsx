import React from "react";

// The same display name gets the same swatch in every list, regardless of sorting,
// section, or policy source. The full customer name remains the accessible label.
export function WorkbenchAvatar({
  name, size = 27, className = "",
}: { name: string; size?: number; className?: string }) {
  const label = name?.trim() || "?";
  let hash = 138;
  for (const c of label) hash = Math.imul(33, hash) ^ c.codePointAt(0)!;
  return (
    <span className={`wb-avatar ${className}`} aria-hidden="true"
      data-tone={(hash >>> 0) % 6}
      style={{ "--wb-avatar-size": size + "px" } as React.CSSProperties}>
      {Array.from(label)[0].toLocaleUpperCase()}
    </span>
  );
}
