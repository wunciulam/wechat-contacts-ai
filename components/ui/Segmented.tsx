import React from "react";

export type SegmentedOption = {
  id: string;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
};

type Props = {
  options: SegmentedOption[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  kind?: "tab" | "toggle";
  className?: string;
  idPrefix?: string;
  panelId?: string;
  /** 撑满容器：等分每个选项（登录页分段、全宽筛选） */
  fill?: boolean;
};

/**
 * 分段切换：统一内容 Tab 与列表筛选的控件语法。
 * 视觉基准：灰槽 + 白底选中 + 1px 投影，槽内距 4、圆角 6；sm 用于筛选，md 用于页面级切换。
 * 语义按用途区分：kind="tab" 输出 role=tab、aria-selected 与方向键切换；kind="toggle" 输出 aria-pressed。
 */
export default function Segmented({
  options,
  value,
  onChange,
  ariaLabel,
  size = "sm",
  kind = "toggle",
  className = "",
  idPrefix,
  panelId,
  fill,
}: Props) {
  const isTab = kind === "tab";
  const enabled = options.filter((option) => !option.disabled);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isTab) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = enabled.findIndex((option) => option.id === value);
    const index = current < 0 ? 0 : current;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? enabled.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length;
    const target = enabled[next];
    if (!target) return;
    onChange(target.id);
    if (idPrefix) {
      const element = document.getElementById(`${idPrefix}-${target.id}`);
      element?.focus();
    }
  };

  return (
    <div
      className={`ui-segmented ui-segmented-${size}${fill ? " ui-segmented-fill" : ""} ${className}`}
      role={isTab ? "tablist" : "group"}
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            id={idPrefix ? `${idPrefix}-${option.id}` : undefined}
            type="button"
            role={isTab ? "tab" : undefined}
            aria-selected={isTab ? active : undefined}
            aria-pressed={isTab ? undefined : active}
            aria-label={option.ariaLabel}
            aria-controls={isTab ? panelId : undefined}
            tabIndex={isTab ? (active ? 0 : -1) : undefined}
            disabled={option.disabled}
            className="ui-segmented-item"
            onClick={() => onChange(option.id)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
