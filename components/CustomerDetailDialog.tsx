import {notify} from '../services/notifications';
import {applyProfileDraft} from '../services/customerProfileMutation';
import React, { useEffect, useRef, useState } from "react";
import type { Category, Contact, ProgressRecord } from "../types";
import FollowupCustomerPanel from "./FollowupCustomerPanel";
import FollowupTaskCompletion, { completeCustomerTask } from "./FollowupTaskCompletion";
import {
  FollowupResultDialog,
  FollowupScheduleDialog,
  type BundleSave,
} from "./FollowupDialogs";
import { aiRequestConfig } from "../services/aiProvider";
import { analyzeCustomer } from "../services/followupAiClient";
import { policyEvidence } from "../services/followupEvidence";
import { revision, tasks, hasAnalysisInputs } from "../services/followupDomain";
import { categoryIds } from "../services/contactIdentity";
import ImportModal from "./ImportModal";
import Select from "./ui/Select";
import FollowupRecordDialog from "./FollowupRecordDialog";
export type CustomerTab = "followup" | "profile" | "policies";
export type CustomerRequest = {
  id: string;
  tab: CustomerTab;
  evidenceId?: string;
};
export default function CustomerDetailDialog({
  contact,
  analysisContact = contact,
  analysisContextReady = true,
  autoAnalyze = false,
  initialTab,
  evidenceId,
  categories,
  onClose,
  onEdit,
  onImport,
  onImportAudio,
  onSave,
  onSaveProfile,
  onCreateCategory,
  onOpenAiSettings,
  renderPolicies,
  onMutateHistory,
}: {
  onMutateHistory: (kind: "edit" | "delete", record: ProgressRecord, expected: ProgressRecord) => Promise<Contact>;
  key?: string;
  contact: Contact;
  analysisContact?: Contact;
  analysisContextReady?: boolean;
  autoAnalyze?: boolean;
  initialTab: CustomerTab;
  evidenceId?: string;
  categories: Category[];
  onClose: () => void;
  onEdit: () => void;
  onImport: () => void;
  onImportAudio: () => void;
  onSave: BundleSave;
  onCreateCategory:(name:string)=>Promise<Category>;
  onSaveProfile: (input: Contact, expected: Contact) => Promise<Contact>;
  onOpenAiSettings: () => void;
  renderPolicies: () => React.ReactNode;
}) {
  const [historyAction,setHistoryAction]=useState<{record:ProgressRecord;mode:"edit"|"delete"}|null>(null);
  const [tab, setTab] = useState(initialTab),
    [analyzing, setAnalyzing] = useState(false),
    [result, setResult] = useState<{ task?: ProgressRecord } | null>(null),
    [schedule, setSchedule] = useState<{
      text: string;
      source?: string;
    } | null>(null),
    [completingId, setCompletingId] = useState<string>(),
    [completion, setCompletion] = useState<{ task: ProgressRecord; recorded: boolean } | null>(null),
    [completionError, setCompletionError] = useState("");
  const [profileSnapshot, setProfileSnapshot] = useState(contact),
    [profileVersion, setProfileVersion] = useState(0),
    [profileNotice,setProfileNotice]=useState(""),
    [statusBusy, setStatusBusy] = useState(false),
    [statusError, setStatusError] = useState("");
  const canLeaveProfile = useRef<(() => boolean|Promise<boolean>) | null>(null),
    profileSaved = useRef<Contact | null>(null);
  const registerCanLeave = React.useCallback((fn: (() => boolean|Promise<boolean>) | null) => {
    canLeaveProfile.current = fn;
  }, []);
  const guard = async () =>
    !statusBusy &&
    !completing.current &&
    (tab !== "profile" ||
      !canLeaveProfile.current ||
      await canLeaveProfile.current());
  const switchTab = async (next: CustomerTab) => {
    if (next === tab || !await guard()) return;
    if (next === "profile") {setProfileSnapshot(live.current);profileSaved.current=null;setProfileVersion(v=>v+1);}
    setTab(next);
  };
  useEffect(()=>{if(!profileNotice)return;const timer=setTimeout(()=>setProfileNotice(""),4000);return()=>clearTimeout(timer);},[profileNotice]);
  const resetProfile = () => {
    setProfileNotice(profileSaved.current?"已保存":"");
    if (profileSaved.current) notify("客户资料已保存", { id: "customer-profile-save" });
    setProfileSnapshot(profileSaved.current || live.current);
    profileSaved.current = null;
    setProfileVersion((v) => v + 1);
  };
  async function changeStatus(value: string) {
    if (statusBusy || value === contact.followUpStatus) return;
    setStatusBusy(true);
    setStatusError("");
    try {
      await onSaveProfile(
        { ...live.current, followUpStatus: value as "idle" | "following" },
        live.current,
      );
    } catch (e) {
      setStatusError(e instanceof Error ? e.message : "状态未保存，请重试。");
    } finally {
      setStatusBusy(false);
    }
  }
  const analysisLive = useRef(analysisContact);
  analysisLive.current = analysisContact;
  const readyRef = useRef(analysisContextReady);
  readyRef.current = analysisContextReady;
  const live = useRef(contact),
    analysisRunning = useRef(false),
    completing = useRef(false);
  live.current = contact;
  async function complete(task: ProgressRecord) {
    if (completing.current) return;
    completing.current = true;
    setCompletingId(task.id);
    setCompletionError("");
    try {
      const saved = await completeCustomerTask(onSave, contact.id, task);
      if (!saved) throw Error("未收到完成确认，请刷新核对。");
      setCompletion({ task: saved, recorded: false });
    } catch (e) {
      setCompletionError(e instanceof Error ? e.message : "待办未完成，请重试。");
    } finally {
      completing.current = false;
      setCompletingId(undefined);
    }
  }
  async function analyze(signal?:AbortSignal) {
    if (analysisRunning.current) return;
    if (!readyRef.current) throw Error("关联保单尚未同步，请稍后重试。");
    analysisRunning.current = true;
    setAnalyzing(true);
    try {
      const snapshot = structuredClone(analysisLive.current);
      const analysis = await analyzeCustomer(snapshot, signal);
      if (signal?.aborted) return;
      if (!readyRef.current || revision(analysisLive.current) !== revision(snapshot))
        throw Error("分析期间记录已变化，请重新更新。");
      await onSave(contact.id, {
        writes: [],
        analysis,
        sourceHistory: snapshot.progressHistory || [],
      });
    } finally {
      analysisRunning.current = false;
      setAnalyzing(false);
    }
  }
  // Opening an existing stale analysis directly from Contacts also catches
  // up on new notes/policies. Workbench has its own bounded auto-refresh.
  const autoAttempted = useRef(new Set<string>());
  const currentRevision = revision(analysisContact);
  useEffect(() => {
    if (!autoAnalyze || !analysisContextReady || tab !== "followup" ||
        !contact.followupAnalysis || contact.followupAnalysis.revision === currentRevision ||
        !hasAnalysisInputs(analysisContact) || autoAttempted.current.has(currentRevision)) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        if (analysisRunning.current || ctl.signal.aborted) return;
        try {
          const status = await fetch("/api/followup-ai",{signal:ctl.signal}).then(r=>r.json());
          if ((!status.configured && !aiRequestConfig()?.apiKey) || ctl.signal.aborted || analysisRunning.current) return;
          autoAttempted.current.add(currentRevision);
          await analyze(ctl.signal);
        } catch { /* stale state and explicit update remain visible */ }
      })();
    },1500);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [autoAnalyze, analysisContextReady, tab, currentRevision, contact.followupAnalysis?.revision]);
  function arranged(text: string, source?: string) {
    const old = tasks(live.current).find(t => t.content === text);
    if (old) {
      document
        .getElementById("pending-" + old.id)
        ?.scrollIntoView({ block: "center" });
      return;
    }
    setSchedule({ text, source });
  }
  const profile = (
    <ImportModal
      key={profileVersion}
      embedded
      onCreateCategory={onCreateCategory}
      saveFeedback={profileNotice}
      profileOnly
      isOpen
      initialData={profileSnapshot}
      categories={categories}
      allTags={contact.tags}
      registerCanLeave={registerCanLeave}
      onClose={resetProfile}
      onSave={async (rows) => {
        const saved = await onSaveProfile(
          applyProfileDraft(profileSnapshot, rows[0]),
          profileSnapshot,
        );
        profileSaved.current = saved;
      }}
    />
  );
  return (
    <>
      <FollowupCustomerPanel
        contact={contact}
        analysisRevision={analysisContextReady ? revision(analysisContact) : "pending"}
        hasAnalysisInputs={analysisContextReady && hasAnalysisInputs(analysisContact)}
        analysisPolicyEvidence={analysisContextReady ? policyEvidence(analysisContact) : []}
        onDeleteTask={(_id,task)=>onMutateHistory("delete",task,task)}
        activeTab={tab}
        onTabChange={switchTab}
        profileContent={profile}
        policyContent={tab === "policies" ? renderPolicies() : null}
        onClose={async() => {
          if (await guard()) onClose();
        }}
        onEdit={onEdit}
        onImport={onImport}
        onImportAudio={onImportAudio}
        onHistoryEdit={record=>setHistoryAction({record,mode:"edit"})}
        onHistoryDelete={record=>setHistoryAction({record,mode:"delete"})}
        onWrite={() => setResult({})}
        onComplete={complete}
        completingId={completingId}
        completion={<>
          {completionError && <p className="text-sm text-danger-600" role="alert">{completionError}</p>}
          {completion && <div key={completion.task.id}><FollowupTaskCompletion
            task={completion.task}
            onRecord={completion.recorded ? undefined : () => setResult({ task: completion.task })}
            onUndo={async () => {
              const task = completion.task;
              await onSave(contact.id, { writes: [{ record: { ...task, completed: false, completedAt: undefined }, expected: task }] });
            }}
            onDismiss={() => setCompletion(null)}
          /></div>}
        </>}
        onSchedule={arranged}
        onAnalyze={() => analyze()}
        onSave={onSave}
        analyzing={analyzing}
        evidenceRecordId={evidenceId}
        closeDisabled={statusBusy || Boolean(completingId)}
        onOpenAiSettings={onOpenAiSettings}
        followupStatusControl={
          <div className="customer-followup-status" data-active={contact.followUpStatus === "following"}>
            <Select
              aria-label="跟进状态"
              value={contact.followUpStatus === "following" ? "following" : "idle"}
              disabled={statusBusy}
              onValueChange={changeStatus}
            >
              <option value="following">跟进中</option>
              <option value="idle">暂未跟进</option>
            </Select>
            {statusError && (
              <span role="alert" className="text-xs text-danger-600">
                {statusError}
              </span>
            )}
          </div>
        }
      />
      {historyAction&&<FollowupRecordDialog record={historyAction.record} mode={historyAction.mode} onMutate={onMutateHistory} onClose={()=>setHistoryAction(null)} onSaved={()=>{notify(historyAction.mode==="delete"?"记录已删除":"记录已更新",{id:"customer-result"});setHistoryAction(null);}}/>}
      {result && (
        <FollowupResultDialog
          contact={contact}
          task={result.task}
          onSave={onSave}
          onClose={() => setResult(null)}
          onSaved={() => {
            if (result.task) setCompletion(current => current?.task.id === result.task?.id ? { ...current, recorded: true } : current);
            setResult(null);
            notify("跟进已记录", {id:"customer-result"});
          }}
        />
      )}
      {schedule && (
        <FollowupScheduleDialog
          contact={contact}
          text={schedule.text}
          sourceRecordId={schedule.source}
          onSave={onSave}
          onClose={() => setSchedule(null)}
        />
      )}
    </>
  );
}
