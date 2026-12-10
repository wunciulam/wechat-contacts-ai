import React, { useState, useRef } from "react";
import type { Contact, ProgressRecord } from "../types";
import type { FollowupBundle } from "../services/followupMutation";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
import { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button from "./ui/Button";
import Checkbox from "./ui/Checkbox";
import Input, { Textarea } from "./ui/Input";
import Select from "./ui/Select";
import Field from "./ui/Field";

type BundleSave = (id: string, bundle: FollowupBundle) => Promise<Contact>;

/**
 * 写跟进表单：客户详情页与快捷记录共用同一套字段和保存逻辑
 * （实际沟通日期 / 沟通方式 / 沟通结果），不再维护第二套录制样式。
 */
export default function FollowupResultForm({
  contact,
  task,
  onSave,
  onClose,
  onSaved,
  showTaskCompletion = false,
}: {
  contact: Contact;
  task?: ProgressRecord;
  onSave: BundleSave;
  onClose: () => void;
  onSaved: (saved: Contact, taskId?: string) => void;
  showTaskCompletion?: boolean;
}) {
  const [date, setDate] = useState(chinaDate),
    [content, setContent] = useState(""),
    [channel, setChannel] = useState<ProgressRecord["channel"]>("wechat"),
    [complete, setComplete] = useState(Boolean(task)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false);
  const recordId = useRef(crypto.randomUUID()),
    running = useRef(false),
    completionStamp = useRef(new Date().toISOString());

  function close() {
    if (busy) return;
    if (content.trim()) setConfirm(true);
    else onClose();
  }

  async function save() {
    if (running.current) return;
    if (!content.trim() || !isChatDate(date)) {
      setError("请填写实际日期与沟通结果。");
      return;
    }
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const record: ProgressRecord = {
        id: recordId.current,
        kind: "communication",
        date,
        content: content.trim(),
        channel,
        completed: true,
        ...(task && { taskId: task.id }),
      };
      const writes = [{ record, expected: null as ProgressRecord | null }];
      if (task && complete)
        writes.push({
          record: {
            ...task,
            completed: true,
            completedAt: completionStamp.current,
          },
          expected: task,
        });
      const saved = await onSave(contact.id, { writes });
      onSaved(saved, complete ? task?.id : undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <fieldset disabled={busy || confirm} className="space-y-5 min-w-0">
        {task && <p className="text-sm font-semibold">{task.content}</p>}
        <Field label="实际沟通日期">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="沟通方式">
          <Select
            value={channel}
            onValueChange={(v) => {
              setChannel(v as ProgressRecord["channel"]);
              if (v === "attempt") setComplete(false);
            }}
          >
            <option value="wechat">微信</option>
            <option value="phone">电话</option>
            <option value="meeting">线下见面</option>
            <option value="attempt">联系未接通</option>
            <option value="internal">内部准备</option>
          </Select>
        </Field>
        <Field label={channel === "internal" ? "工作结果" : "沟通结果"}>
          <Textarea
            rows={4}
            value={content}
            maxLength={12000}
            onChange={(e) => setContent(e.target.value)}
          />
        </Field>
        {task && showTaskCompletion && (
          <label className="flex gap-2 items-center text-sm">
            <Checkbox
              checked={complete}
              onChange={(e) => setComplete(e.target.checked)}
            />
            同时完成这条待办
          </label>
        )}
      </fieldset>
      <WorkspaceDialogFooter>
        {error && (
          <p role="alert" className="w-full text-sm text-danger-600">
            {error}
          </p>
        )}
        {confirm ? (
          <>
            <p className="mr-auto text-sm">要放弃未保存的结果吗？</p>
            <Button onClick={() => setConfirm(false)}>继续编辑</Button>
            <Button variant="primary" onClick={onClose}>
              放弃
            </Button>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={close}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={busy || !content.trim()}
              onClick={save}
            >
              {busy
                ? "正在保存…"
                : task && complete
                  ? "保存结果并完成"
                  : "保存结果"}
            </Button>
          </>
        )}
      </WorkspaceDialogFooter>
    </>
  );
}
