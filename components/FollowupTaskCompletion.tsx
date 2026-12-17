import React from "react";
import { Check, X } from "lucide-react";
import Button, { IconButton } from "./ui/Button";
import type { ProgressRecord } from "../types";
import type { BundleSave } from "./FollowupDialogs";

export async function completeCustomerTask(save: BundleSave, contactId: string, task: ProgressRecord) {
  const saved = await save(contactId, { writes: [{
    record: { ...task, completed: true, completedAt: new Date().toISOString() },
    expected: task,
  }] });
  return saved.progressHistory?.find(record => record.id === task.id && record.completed);
}

export default function FollowupTaskCompletion({
  task, onRecord, onUndo, onDismiss,
}: {
  key?: string;
  task: ProgressRecord;
  onRecord?: () => void;
  onUndo: () => Promise<void>;
  onDismiss: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const running = React.useRef(false);
  return <div className="wb-task-complete">
    <div className="wb-task-complete-copy" role="status">
      <Check size={16} aria-hidden />
      <span>待办已完成</span>
      <span className="wb-task-complete-title" title={task.content}>{task.content}</span>
    </div>
    <div className="wb-task-complete-actions">
      {onRecord && <Button variant="text" disabled={busy} onClick={onRecord}>记录跟进</Button>}
      <Button variant="text" disabled={busy} onClick={async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError("");
        try { await onUndo(); onDismiss(); }
        catch (e) { setError(e instanceof Error ? e.message : "撤销未保存，请重试。"); }
        finally { running.current = false; setBusy(false); }
      }}>撤销完成</Button>
      <IconButton aria-label="收起完成提示" disabled={busy} onClick={onDismiss}><X size={15} aria-hidden /></IconButton>
    </div>
    {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
  </div>;
}
