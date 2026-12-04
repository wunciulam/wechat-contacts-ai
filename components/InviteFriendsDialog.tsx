import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Copy, Link2, UserPlus } from "lucide-react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input from "./ui/Input";
import { canInviteFriends, createInviteLink } from "../services/authService";
import { copyText } from "../services/clipboard";

export default function InviteFriendsDialog({ onClose }: { onClose: () => void }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const locked = useRef(false);
  const active = useRef(true);

  const loadPermission = async () => {
    setChecking(true);
    setError("");
    try { const value = await canInviteFriends(); if (active.current) setAllowed(value); }
    catch { if (active.current) setError("邀请功能读取失败，请重试。"); }
    finally { if (active.current) setChecking(false); }
  };
  useEffect(() => {
    active.current = true;
    void loadPermission();
    return () => { active.current = false; };
  }, []);

  const handleCopy = async () => {
    if (locked.current || allowed !== true) return;
    locked.current = true;
    setBusy(true);
    setCopied(false);
    setError("");
    try {
      const nextLink = link || await createInviteLink();
      setLink(nextLink);
      await copyText(nextLink);
      setCopied(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "邀请链接获取失败，请重试。");
    } finally { locked.current = false; setBusy(false); }
  };

  return <WorkspaceDialog title="邀请朋友" compact onClose={onClose} closeDisabled={busy}>
    {allowed === true && <div className="space-y-5">
      <ol aria-label="邀请流程" className="invite-flow">
        {[{ icon: Link2, label: "分享链接" }, { icon: UserPlus, label: "好友注册" }, { icon: CheckCircle2, label: "开始使用" }].map(({ icon: Icon, label }, index) =>
          <li key={label} className="invite-flow-step">
            <div><Icon size={22} strokeWidth={1.5} aria-hidden="true" /><span>{label}</span></div>
            {index < 2 && <ArrowRight size={16} className="invite-flow-arrow" aria-hidden="true" />}
          </li>)}
      </ol>
      <p className="text-sm text-gray-600">好友使用邮箱注册后即可开始使用，每个账号拥有独立数据空间。</p>
      {link && <Field label="邀请链接"><Input value={link} readOnly onFocus={e => e.currentTarget.select()} /></Field>}
    </div>}
    {checking && <p role="status" className="text-sm text-gray-500">正在读取邀请功能…</p>}
    {allowed === false && <p className="text-sm text-gray-600">请联系管理员获取邀请链接。</p>}
    {error && <div className="mt-4 space-y-3">
      <p role="alert" className="text-sm text-red-600">{error}</p>
      {allowed === null && !checking && <Button onClick={() => void loadPermission()}>重试</Button>}
    </div>}
    {allowed === true && <WorkspaceDialogFooter>
      {copied && <span role="status" className="text-xs text-gray-500">已复制</span>}
      <Button variant="primary" disabled={busy} onClick={() => void handleCopy()}>
        <Copy size={16} aria-hidden="true" />{busy ? "复制中…" : "复制邀请链接"}
      </Button>
    </WorkspaceDialogFooter>}
  </WorkspaceDialog>;
}
