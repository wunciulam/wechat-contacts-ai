import React from "react";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
import { contactKey } from "../services/contactIdentity";
import type { Contact, ProgressRecord } from "../types";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Field from "./ui/Field";
import Input, { Textarea } from "./ui/Input";
import Select from "./ui/Select";

export default function StandaloneTaskDialog({
  task, contacts, onSave, onClose,
}: {
  key?: string;
  task?: ProgressRecord;
  contacts: Contact[];
  onSave: (record: ProgressRecord, contactId?: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [content, setContent] = React.useState(task?.content || "");
  const [date, setDate] = React.useState(task?.date || "");
  const [customerId, setCustomerId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [error, setError] = React.useState("");
  const running = React.useRef(false);
  const id = React.useRef(task?.id || crypto.randomUUID());
  function close() {
    if (running.current) return;
    if (content !== (task?.content || "") || date !== (task?.date || "") || customerId) setConfirm(true);
    else onClose();
  }
  async function save() {
    if (running.current || !content.trim()) return;
    if (date && !isChatDate(date)) { setError("请检查计划日期。"); return; }
    if (customerId && !contacts.some(contact => contact.id === customerId)) {
      setError("客户已变化，请重新选择。"); return;
    }
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave({ ...(task || { id: id.current, kind: "task", completed: false }), content: content.trim(), date }, customerId || undefined);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "待办未保存，请重试。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const contactCounts = new Map<string,number>();
  for (const contact of contacts) {
    const key = contactKey(contact);
    contactCounts.set(key, (contactCounts.get(key) || 0) + 1);
  }
  return <WorkspaceDialog title={task ? "编辑待办" : "新建自定义待办"} className="wb-intake wb-task-schedule"
    compact mobileFullscreen mobileBack closeDisabled={busy} onClose={close}>
    <fieldset disabled={busy || confirm} className="wb-schedule-row">
      <Field label="待办内容">
        <Textarea rows={3} value={content} maxLength={500} placeholder="输入待办内容" onChange={e => setContent(e.target.value)} />
      </Field>
      {!task && <Field label="关联客户（可选）">
        <Select searchable value={customerId} onValueChange={setCustomerId}>
          <option value="">不关联客户</option>
          {contacts.map(contact => {
            const name = contact.remarkName || contact.nickname;
            const tail = String(contact.phoneNumber || "").replace(/\D/g, "").slice(-4);
            const ambiguous = (contactCounts.get(contactKey(contact)) || 0) > 1;
            const label = ambiguous ? name + (tail ? "（尾号 " + tail + "）" : "（同名，待核对）") : name;
            return <option value={contact.id} key={contact.id} data-alias={contact.nickname}
              data-person-name={name} disabled={ambiguous && !tail}>{label}</option>;
          })}
        </Select>
      </Field>}
      <div className="wb-schedule-date">
        <Input type="date" aria-label="计划日期（可选）" value={date}
          onChange={e => setDate(e.target.value)} placeholder="不设日期" disabled={busy || confirm} />
        <Button variant="text" onClick={() => setDate(date ? "" : chinaDate())}>
          {date ? "暂不设日期" : "设为今天"}
        </Button>
      </div>
    </fieldset>
    <WorkspaceDialogFooter>
      {confirm ? <>
        <p className="w-full text-sm">放弃未保存的待办？</p>
        <Button onClick={() => setConfirm(false)}>继续编辑</Button>
        <Button variant="danger" onClick={onClose}>放弃</Button>
      </> : <>
        {error && <p role="alert" className="w-full text-sm text-danger-600">{error}</p>}
        <Button disabled={busy} onClick={close}>取消</Button>
        <Button variant="primary" disabled={busy || !content.trim()} onClick={save}>
          {busy ? "正在保存…" : task ? "保存修改" : "保存待办"}
        </Button>
      </>}
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;
}
