import React from "react";

export type TabItem = {
  id: string;
  label: React.ReactNode;
  badge?: React.ReactNode;
};

type Props = {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
};

/**
 * 一级 Tab：页面级视图切换（下划线语法），比列表筛选用的 Segmented 高一层级。
 * 与 Segmented 的分工：一级 Tab 负责页面/模块切换；Segmented 负责同一页面内的筛选。
 */
export default function Tabs({ items, value, onChange, ariaLabel }: Props) {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = items.findIndex((item) => item.id === value);
    const index = current < 0 ? 0 : current;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    const target = items[next];
    if (!target) return;
    onChange(target.id);
    document.getElementById(`ui-tabs-${ariaLabel}-${target.id}`)?.focus();
  };

  return (
    <div className="ui-tabs" role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            id={`ui-tabs-${ariaLabel}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className="ui-tabs-item"
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}
