import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { LogOut, Settings, Sparkles, UserRound, UserPlus } from "lucide-react";
import Button, { IconButton } from "./Button";

export default function SettingsMenu({
  onProfile,
  onInvite,
  onSignOut,
  onAiSettings,
}: {
  onProfile: () => void;
  onInvite: () => void;
  onSignOut: () => void;
  onAiSettings?: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const menu = React.useRef<HTMLDivElement>(null);
  const menuId = React.useId();
  const items = [
    { label: "修改个人信息", icon: UserRound, action: onProfile },
    { label: "邀请朋友", icon: UserPlus, action: onInvite },
    ...(onAiSettings
      ? [{ label: "AI 设置", icon: Sparkles, action: onAiSettings }]
      : []),
    { label: "退出登录", icon: LogOut, action: onSignOut },
  ];

  return (
    <DropdownMenu.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) queueMicrotask(() => trigger.current?.focus());
      }}
      modal={false}
    >
      <DropdownMenu.Trigger asChild>
        <IconButton
          ref={trigger}
          aria-label="账号设置"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <Settings size={18} aria-hidden="true" />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal
        container={
          (trigger.current?.closest("dialog[open]") as HTMLElement | null) ??
          undefined
        }
      >
        <DropdownMenu.Content
          ref={menu}
          id={menuId}
          aria-label="账号设置"
          className="ui-popover ui-settings-menu"
          side="bottom"
          align="end"
          sideOffset={6}
          collisionPadding={12}
          loop
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Home" && event.key !== "End") return;
            event.preventDefault();
            const choices =
              menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
            choices?.[event.key === "Home" ? 0 : choices.length - 1]?.focus();
          }}
        >
          {items.map(({ label, icon: Icon, action }) => (
            <DropdownMenu.Item
              key={label}
              asChild
              onSelect={() => {
                setOpen(false);
                action();
              }}
            >
              <Button variant="plain" className="ui-settings-menu-item">
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </Button>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
