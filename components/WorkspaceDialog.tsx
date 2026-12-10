import React, { useEffect, useRef, useState, useId, useContext } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";
import { IconButton } from "./ui/Button";
export const DialogFooterContext = React.createContext<HTMLDivElement | null>(
  null,
);
type Props = {
  title: string;
  subtitle?: string;
  headerContent?: React.ReactNode;
  accessibleTitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  compact?: boolean;
  size?: "import" | "confirm" | "contact" | "chat" | "followup";
  className?: string;
  bodyClassName?: string;
  bodyRef?: React.Ref<HTMLDivElement>;
  closeDisabled?: boolean;
  presentation?: "modal" | "drawer";
  mobileFullscreen?: boolean;
  hideHeader?: boolean;
  closeOnBackdrop?: boolean;
  mobileBack?: boolean;
  manageMobileHistory?: boolean;
  onPaste?: React.ClipboardEventHandler<HTMLDialogElement>;
};

function isMobileLayout() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px)").matches
  );
}

function dialogStack() {
  const state = window.history.state;
  return Array.isArray(state?.__mobileDialogStack)
    ? state.__mobileDialogStack.filter(
        (item: unknown) => typeof item === "string",
      )
    : [];
}

function useMobileDialogHistory(
  onClose: () => void,
  closeDisabled: boolean,
  enabled: boolean,
) {
  const token = useId();
  const key = `dialog:${token}`;
  const closeRef = useRef(onClose);
  const disabledRef = useRef(closeDisabled);
  const closingRef = useRef(false);
  closeRef.current = onClose;
  disabledRef.current = closeDisabled;

  useEffect(() => {
    if (!enabled || !isMobileLayout()) return;
    const before = window.history.state;
    const base =
      before && typeof before === "object" ? before : Object.create(null);
    const stack = dialogStack();
    if (!stack.includes(key)) {
      window.history.pushState(
        { ...base, __mobileDialogStack: [...stack, key] },
        "",
      );
    }

    const onPop = () => {
      const current = dialogStack();
      if (current.includes(key) || closingRef.current) return;
      if (disabledRef.current) {
        const state = window.history.state;
        window.history.pushState(
          {
            ...(state && typeof state === "object"
              ? state
              : Object.create(null)),
            __mobileDialogStack: [...current, key],
          },
          "",
        );
        return;
      }
      closingRef.current = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      const current = dialogStack();
      if (!current.includes(key)) return;
      const state = window.history.state;
      window.history.replaceState(
        {
          ...(state && typeof state === "object"
            ? state
            : Object.create(null)),
          __mobileDialogStack: current.filter(
            (item: string) => item !== key,
          ),
        },
        "",
      );
    };
  }, [enabled, key]);

  return () => {
    if (closeDisabled) return;
    if (enabled && isMobileLayout() && dialogStack().includes(key)) {
      window.history.back();
      return;
    }
    onClose();
  };
}

export default function WorkspaceDialog({
  title,
  subtitle,
  headerContent,
  accessibleTitle,
  onClose,
  children,
  compact = false,
  size,
  className = "",
  bodyClassName,
  bodyRef,
  closeDisabled = false,
  presentation = "modal",
  mobileFullscreen = false,
  hideHeader = false,
  closeOnBackdrop = false,
  mobileBack = false,
  manageMobileHistory = true,
  onPaste,
}: Props) {
  const titleId = useId(),
    ref = useRef<HTMLDialogElement>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const requestClose = useMobileDialogHistory(
    onClose,
    closeDisabled,
    manageMobileHistory,
  );
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      queueMicrotask(() => {
        if (trigger?.isConnected) trigger.focus();
      });
    };
  }, []);
  const width =
    size === "chat"
      ? "max-w-[920px]"
      : size === "followup"
        ? "max-w-[953px]"
        : compact
          ? "max-w-lg"
          : size === "import"
            ? "max-w-3xl"
            : size === "confirm"
              ? "max-w-sm"
              : size === "contact"
                ? "max-w-5xl"
                : "max-w-4xl";
  const drawer = presentation === "drawer";
  const mobileTaskSheet =
    !drawer &&
    (mobileFullscreen ||
      size === "import" ||
      size === "contact" ||
      size === "chat" ||
      size === "followup");
  const mobileDialogBack = mobileBack || mobileTaskSheet;
  return (
    <dialog
      ref={ref}
      aria-labelledby={hideHeader || accessibleTitle ? undefined : titleId}
      aria-label={accessibleTitle || (hideHeader ? title : undefined)}
      className={`workspace-dialog bg-white p-0 text-gray-900 ${drawer ? "ui-navigation-drawer" : `m-auto w-[calc(100%-2rem)] ${width} rounded-2xl border border-gray-200 shadow-2xl`} ${mobileTaskSheet ? "workspace-dialog-mobile-fullscreen" : ""} ${mobileDialogBack ? "workspace-dialog-mobile-back" : ""} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
      }}
      onPaste={onPaste}
      onClick={(event) => {
        if (closeOnBackdrop && !closeDisabled && event.target === ref.current) {
          const r = ref.current!.getBoundingClientRect();
          if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
          )
            requestClose();
        }
      }}
    >
      <div
        className={
          drawer
            ? "flex h-full flex-col"
            : `flex max-h-[90dvh] flex-col ${mobileFullscreen ? "max-sm:h-[100dvh] max-sm:max-h-[100dvh]" : ""}`
        }
      >
        {!hideHeader && (
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
            {mobileDialogBack && (
              <IconButton
                aria-label="返回"
                className="workspace-dialog-mobile-back-button md:hidden"
                disabled={closeDisabled}
                onClick={requestClose}
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </IconButton>
            )}
            {headerContent || (
              <div className="flex min-w-0 items-center gap-2">
                <h2 id={titleId} className="text-base font-semibold">
                  {title}
                </h2>
                {subtitle && (
                  <span className="text-xs text-gray-500">{subtitle}</span>
                )}
              </div>
            )}
            <IconButton
              aria-label="关闭"
              className={`workspace-dialog-close ${headerContent ? "self-start" : ""} ${mobileDialogBack ? "max-md:hidden" : ""}`}
              disabled={closeDisabled}
              onClick={requestClose}
            >
              <X size={20} aria-hidden="true" />
            </IconButton>
          </header>
        )}
        <DialogFooterContext.Provider value={footer}>
          <div
            ref={bodyRef}
            data-dialog-body
            className={bodyClassName || "min-h-0 overflow-y-auto p-5"}
          >
            {children}
          </div>
        </DialogFooterContext.Provider>
        <div
          ref={setFooter}
          className="workspace-dialog-footer shrink-0 empty:hidden"
        />
      </div>
    </dialog>
  );
}
export function WorkspaceDialogFooter({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const host = useContext(DialogFooterContext);
  return host
    ? createPortal(
        <div
          className={`flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 ${className}`}
        >
          {children}
        </div>,
        host,
      )
    : null;
}

/** 把弹窗内容嵌入到页面/另一弹窗内（不新开 dialog），底部操作继续挂到外层弹窗的 footer */
export function DialogBodyHost({
  children,
  className = "",
  bodyClassName = "",
}: {
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div className={`min-h-0 flex-1 ${className}`}>
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}
