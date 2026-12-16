import React from "react";
import { AudioLines, ImagePlus, ChevronDown, ChevronUp } from "lucide-react";
import type { Contact } from "../types";
import { MAX_CHAT_IMAGES } from "../services/chatImageBatch";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Select from "./ui/Select";
import "../v28-intake.css";

// The customer appears once: in the title for a locked record, or in the
// searchable field when a workbench import can be assigned to anyone.
export function FollowupHeading({ title, contact }: { title: string; contact?: Contact }) {
  const name = contact?.remarkName || contact?.nickname;
  return (
    <div className="intake-title">
      {name && <WorkbenchAvatar name={name} />}
      {name && <h2 title={name}>{name}</h2>}
      {name ? <span>{title}</span> : <h2>{title}</h2>}
    </div>
  );
}

export function IntakeCustomer({
  contacts, value, onChange,
}: { contacts: Contact[]; value: string; onChange: (id: string) => void }) {
  const customer = contacts.find(item => item.id === value);
  const name = customer?.remarkName || customer?.nickname;
  return (
    <div className="intake-customer">
      <Field label="客户">
        {name && <WorkbenchAvatar name={name} />}
        <Select searchable placeholder="选择客户" value={value} onValueChange={onChange}>
          {contacts.map(item => (
            <option key={item.id} value={item.id}>{item.remarkName || item.nickname}</option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export function IntakeSource({
  type, count, onPick,
}: { type: "chat" | "audio"; count: number; onPick: () => void }) {
  const chat = type === "chat";
  const Icon = chat ? ImagePlus : AudioLines;
  const action = chat ? "添加截图" : count ? "更换录音或录屏" : "选择录音或录屏";
  return (
    <div className={count ? "intake-source-heading" : "intake-source-start"}>
      {count ? (
        <div>
          <strong>{chat ? "原始截图" : "录音或录屏"}</strong>
          <span>{chat ? count + " / " + MAX_CHAT_IMAGES + " 张" : count + " 个"}</span>
        </div>
      ) : (
        <>
          <span className="intake-source-icon" data-kind={type}><Icon size={20} aria-hidden="true" /></span>
          <div>
            <strong>{chat ? "聊天截图" : "录音或录屏"}</strong>
            <p>{chat ? `可直接粘贴，最多 ${MAX_CHAT_IMAGES} 张，按天整理梗概。` : "支持 MP3、M4A、WAV 等录音和 MOV、MP4 录屏。"}</p>
          </div>
        </>
      )}
      <Button variant={count ? "secondary" : "primary"} onClick={onPick}>{action}</Button>
    </div>
  );
}

// Wide screens read the source next to each draft. A phone should expose the
// draft first, even when the source includes twenty long screenshots.
export function IntakeRail({
  type, summary, children,
}: { type: "chat" | "audio"; summary: boolean; children: React.ReactNode }) {
  const [expanded, setExpanded] = React.useState(false);
  React.useEffect(() => { if (!summary) setExpanded(false); }, [summary]);
  const source = type === "chat" ? "所选原话" : "录音原文";
  return (
    <aside
      className={"chat-sources intake-rail" + (type === "audio" ? " audio-sources" : "")}
      data-folded={summary && !expanded}
    >
      {summary && (
        <Button
          variant="plain"
          aria-expanded={expanded}
          className="intake-reference-toggle"
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? "收起" : "查看"}{source}
          {expanded ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </Button>
      )}
      {children}
    </aside>
  );
}
