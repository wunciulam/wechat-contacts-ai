import React from "react";
import Tag from "./Tag";

export type StatusTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent";

const toneMap = {
  neutral: "neutral",
  info: "blue",
  success: "green",
  warning: "amber",
  danger: "rose",
  accent: "violet",
} as const;

export default function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
}) {
  return (
    <Tag tone={toneMap[tone]} className="ui-status-badge">
      {children}
    </Tag>
  );
}
