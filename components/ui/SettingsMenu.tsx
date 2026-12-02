import React, { useEffect, useId, useRef, useState } from "react";
import { LogOut, Settings, UserRound, UserPlus } from "lucide-react";
import Button, { IconButton } from "./Button";
import { useControlPopover } from "./useControlPopover";

export default function SettingsMenu({ onProfile, onInvite, onSignOut }: {
  onProfile: () => void;
  onInvite: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const initialIndex = useRef(0);
  useControlPopover(open, () => setOpen(false), trigger, panel, 208);
  useEffect(() => {
    if (open) panel.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[initialIndex.current]?.focus();
  }, [open]);
  const items = [
    { label: "修改个人信息", icon: UserRound, action: onProfile },
    { label: "邀请朋友", icon: UserPlus, action: onInvite },
    { label: "退出登录", icon: LogOut, action: onSignOut },
  ];
  return <>
    <IconButton ref={trigger} aria-label="账号设置" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      className="h-11 w-11 shrink-0 flex items-center justify-center"
      onClick={() => { initialIndex.current = 0; setOpen(!open); }}
      onKeyDown={e => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault(); initialIndex.current = e.key === "ArrowUp" ? 2 : 0; setOpen(true);
        }
      }}><Settings size={18} aria-hidden="true" /></IconButton>
    {open && <div ref={panel} id={id} popover="auto" role="menu" aria-label="账号设置" className="ui-popover"
      onKeyDown={e => {
        const buttons: HTMLButtonElement[] = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
        if (e.key === "Tab") {
          setOpen(false); trigger.current?.focus();
        }
      }}>
      {items.map(({ label, icon: Icon, action }) => <Button key={label} role="menuitem" variant="plain" tabIndex={-1}
        className="ui-settings-menu-item"
        onClick={() => { setOpen(false); trigger.current?.focus(); action(); }}>
        <Icon size={16} aria-hidden="true" /><span>{label}</span>
      </Button>)}
    </div>}
  </>;
}
