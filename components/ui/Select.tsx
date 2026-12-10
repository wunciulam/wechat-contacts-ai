import { SearchInput } from "./Input";
import React from "react";
import { Check, ChevronDown } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";

type Props = Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "onChange" | "multiple" | "size"
> & {
  onValueChange?: (value: string) => void;
  searchable?: boolean;
  placeholder?: string;
  onCreate?: (name: string) => void;
  openRequest?: number;
};
type Option = { value: string; label: React.ReactNode; disabled: boolean };
function optionsFrom(children: React.ReactNode): Option[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (
      !React.isValidElement<{
        value?: unknown;
        disabled?: boolean;
        children?: React.ReactNode;
      }>(child)
    )
      return [];
    if (child.type === React.Fragment) return optionsFrom(child.props.children);
    if (child.type !== "option") return [];
    return [
      {
        value: String(child.props.value ?? child.props.children ?? ""),
        label: child.props.children,
        disabled: Boolean(child.props.disabled),
      },
    ];
  });
}
export default function Select({
  value,
  defaultValue,
  children,
  onValueChange,
  disabled,
  className = "",
  id,
  name,
  required,
  searchable = false,
  placeholder,
  onCreate,
  openRequest = 0,
  ...props
}: Props) {
  const allOptions = optionsFrom(children);
const [popoverInline, setPopoverInline] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const options = allOptions.filter(
    (x) =>
      !searchable ||
      String(x.label).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [local, setLocal] = React.useState(
    String(defaultValue ?? options[0]?.value ?? ""),
  );
  const selected = String(value ?? local),
    [open, setOpen] = React.useState(false),
    [active, setActive] = React.useState(0);
  const trigger = React.useRef<HTMLButtonElement>(null),
    listId = React.useId();
  const current = allOptions.find((x) => x.value === selected);
  const label =
    props["aria-label"] ||
    trigger.current?.labels?.[0]?.textContent?.replace(/\*/g, "").trim() ||
    name ||
    "选项";
  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const target = searchable
        ? document
            .getElementById(`${listId}-panel`)
            ?.querySelector<HTMLInputElement>(".ui-select-search input")
        : document.getElementById(`${listId}-${active}`);
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, listId, open, searchable]);
  React.useEffect(() => {
    if (openRequest && !disabled) {
      setQuery("");
      setOpen(true);
    }
  }, [openRequest]);
  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    setLocal(option.value);
    onValueChange?.(option.value);
    setOpen(false);
    trigger.current?.focus();
  };
  const move = (step: number) => {
    let n = active;
    for (let i = 0; i < options.length; i++) {
      n = (n + step + options.length) % options.length;
      if (!options[n].disabled) {
        setActive(n);
        if (!searchable)
          requestAnimationFrame(() =>
            document.getElementById(`${listId}-${n}`)?.focus(),
          );
        return;
      }
    }
  };
  const keydown = (e: React.KeyboardEvent) => {
    if (
      (e.target as HTMLElement).tagName === "INPUT" &&
      ["Home", "End"].includes(e.key)
    )
      return;
    if (e.key === " " && (e.target as HTMLElement).tagName === "INPUT") return;
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (!open) {
        setQuery("");
        setActive(
          Math.max(
            0,
            allOptions.findIndex((x) => x.value === selected),
          ),
        );
        setOpen(true);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp")
        move(e.key === "ArrowDown" ? 1 : -1);
      else if (e.key === "Home")
        {
          const index = Math.max(
            0,
            options.findIndex((x) => !x.disabled),
          );
          setActive(index);
          if (!searchable)
            requestAnimationFrame(() =>
              document.getElementById(`${listId}-${index}`)?.focus(),
            );
        }
      else if (e.key === "End") {
        const index = options.map((x) => !x.disabled).lastIndexOf(true);
        setActive(index);
        if (!searchable)
          requestAnimationFrame(() =>
            document.getElementById(`${listId}-${index}`)?.focus(),
          );
      }
      else if (options.length) choose(active);
      else if (onCreate && query.trim()) {
        onCreate(query.trim());
        setOpen(false);
      }
    } else if (e.key.length === 1) {
      const index = options.findIndex(
        (x) =>
          !x.disabled &&
          String(x.label).toLowerCase().startsWith(e.key.toLowerCase()),
      );
      if (index >= 0) setActive(index);
    }
  };
  return (
    <div className={`ui-select ${className}`}>
      <input type="hidden" name={name} value={selected} />
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setQuery("");
            setActive(
              Math.max(
                0,
                allOptions.findIndex((x) => x.value === selected),
              ),
            );
          } else {
            queueMicrotask(() => {
              if (trigger.current?.isConnected) trigger.current.focus();
            });
          }
        }}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            id={id}
            ref={trigger}
            onPointerDown={() =>
              setPopoverInline(Boolean(trigger.current?.closest("dialog[open]")))
            }
            role="combobox"
            aria-label={props["aria-label"]}
            aria-labelledby={props["aria-labelledby"]}
            aria-describedby={props["aria-describedby"]}
            aria-invalid={props["aria-invalid"]}
            aria-required={required}
            aria-haspopup="listbox"
            aria-controls={listId}
            aria-expanded={open}
            aria-activedescendant={
              open && options.length ? `${listId}-${active}` : undefined
            }
            disabled={disabled}
            className="input ui-select-trigger"
            onKeyDown={keydown}
          >
            <span>{current?.label ?? (selected || placeholder || "")}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </Popover.Trigger>
        <Popover.Portal
          container={
            (trigger.current?.closest("dialog[open]") as HTMLElement | null) ??
            undefined
          }
        >
          <Popover.Content
            data-ui-popover
            id={searchable ? `${listId}-panel` : listId}
            className={'ui-popover ui-select-options' + (popoverInline ? ' ui-popover-inline' : '')}
            side="bottom"
            align="start"
            sideOffset={6}
            collisionPadding={16}
            style={{
              width: Math.max(
                180,
                trigger.current?.getBoundingClientRect().width ?? 0,
              ),
            }}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              trigger.current?.focus();
            }}
            onKeyDown={keydown}
          >
            {searchable && (
              <div className="ui-select-search">
                <SearchInput
                  placeholder="搜索联系人…"
                  aria-label="搜索选项"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  aria-controls={listId}
                  aria-activedescendant={
                    options.length ? `${listId}-${active}` : undefined
                  }
                />
              </div>
            )}
            <div
              id={listId}
              role="listbox"
              aria-label={`${label}选项`}
              className="ui-select-list"
            >
              {options.map((option, i) => (
                <button
                  type="button"
                  key={`${option.value}-${i}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={selected === option.value}
                  disabled={option.disabled}
                  data-active={i === active}
                  tabIndex={-1}
                  onPointerMove={() => setActive(i)}
                  onClick={() => choose(i)}
                  className="ui-select-option"
                >
                  <span>{option.label}</span>
                  {selected === option.value && (
                    <Check size={16} aria-hidden="true" />
                  )}
                </button>
              ))}
              {!options.length && (
                <p className="px-3 py-2 text-xs text-gray-500">
                  没有匹配的联系人
                </p>
              )}
            </div>
            {onCreate &&
              query.trim() &&
              !allOptions.some(
                (x) =>
                  String(x.label).replace(/\s/g, "") ===
                  query.replace(/\s/g, ""),
              ) && (
                <button
                  type="button"
                  className="ui-select-create"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") e.stopPropagation();
                  }}
                  onClick={() => {
                    onCreate(query.trim());
                    setOpen(false);
                  }}
                >
                  添加“{query.trim()}”
                </button>
              )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
