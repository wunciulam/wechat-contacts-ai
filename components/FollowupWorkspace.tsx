import { AgentAgenda } from "./AgentCapture";
import BuddyEmptyState from "./BuddyEmptyState";
import {notify} from '../services/notifications';
import FollowupTaskDelete,{type DeleteTask} from './FollowupTaskDelete';
import FollowupRecordDialog from "./FollowupRecordDialog";
import FollowupTaskCompletion, { completeCustomerTask } from "./FollowupTaskCompletion";
import StandaloneTaskDialog from "./StandaloneTaskDialog";
import { loadStandaloneTasks, mutateStandaloneTasks, type StandaloneTaskMutation } from "../services/standaloneTasks";
import "../v32-tasks.css";
import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock, CalendarClock, MessagesSquare, Phone, FileText, ArrowUpRight, RefreshCw,
  ListTodo,
  Mic,
  Menu,
  MoreHorizontal,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Rows3,
  Settings2,
  Sparkles,
  Trash2,
  UserRoundSearch,
} from "lucide-react";
import type { Contact, ProgressRecord, FollowupRules } from "../types";
import {
  DEFAULT_RULES,
  leadGroups,
  notes,
  tasks,
  revision,
  hasAnalysisInputs,
  addDays,
  lastEffective,
} from "../services/followupDomain";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
import { policyEvidence } from "../services/followupEvidence";
import { analyzeCustomer } from "../services/followupAiClient";
import { loadFromCloud, saveToCloud } from "../services/supabaseService";
import { aiRequestConfig } from "../services/aiProvider";
import Button, { IconButton } from "./ui/Button";
import Input from "./ui/Input";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import { PageHeader } from "./PageHeader";
import {
  FollowupResultDialog,
  FollowupScheduleDialog,
  FollowupRulesDialog,
  type BundleSave,
} from "./FollowupDialogs";
import ExpandableText from "./ExpandableText";
import RenewalReminderPanel, { useWorkbenchRenewals } from "./RenewalReminderPanel";
import {WorkbenchAvatar} from "./WorkbenchAvatar";
import FollowupCustomerPanel, {
  FollowupTaskDate,
} from "./FollowupCustomerPanel";
type TaskEntry = { contactId: string; task: ProgressRecord };
type QueueTask = { contact?: Contact; task: ProgressRecord };
const isMobileLayout = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 767px)").matches;

export default function FollowupWorkspace({
  contacts,
  analysisContacts,
  analysisContextReady = true,
  onDeleteTask,
  onSave,
  onImport,
  onImportAudio,
  onEdit,
  renderCategories,
  boardOpen,
  onBoardChange,
  onManageCategories,
  onOpenCustomer,
  onOpenAiSettings,
  onOpenMenu,
  mobileTitle,
  allContacts,
  onPolicyPatch,
  onOpenRenewals,
  beforePolicySave,
}: {
  contacts: Contact[];
  analysisContacts?: Contact[];
  analysisContextReady?: boolean;
  allContacts: Contact[];
  onPolicyPatch: (patch: import("../services/renewalReminderActions").SavedPolicyPatch) => void;
  onOpenRenewals: () => void;
  beforePolicySave?: () => Promise<unknown>;
  onDeleteTask:DeleteTask;
  onSave: BundleSave;
  onImport: (id?: string) => void;
  onImportAudio: (id?: string) => void;
  onEdit: (c: Contact) => void;
  onManageCategories: () => void;
  onOpenAiSettings?:()=>void;
  onOpenMenu: () => void;
  mobileTitle: string;
  onOpenCustomer?: (c: Contact, evidenceId?: string) => void;
  boardOpen: boolean;
  onBoardChange: (open: boolean) => void;
  renderCategories: (open: (c: Contact) => void, compact: boolean) => React.ReactNode;
}) {
  const [showAgenda,setShowAgenda]=useState(false);
  const [compactBoard, setCompactBoard] = useState(false);
  const tabId = React.useId();
  const leadsTab = useRef<HTMLButtonElement>(null);
  const boardTab = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState("all"),
    [openNotes, setOpenNotes] = useState<Set<string>>(() => new Set()),
    [rules, setRules] = useState<FollowupRules>(DEFAULT_RULES),
    [showRules, setShowRules] = useState(false);
  const [phone, setPhone] = useState(isMobileLayout);
  const [customerId, setCustomerId] = useState<string | null>(null),
    [evidenceId, setEvidenceId] = useState<string | undefined>(),
    [result, setResult] = useState<TaskEntry | null>(null),
    [manual, setManual] = useState<string | null>(null),
    [schedule, setSchedule] = useState<{
      contactId: string;
      text: string;
      source?: string;
    } | null>(null),
    [evidence, setEvidence] = useState<Contact | null>(null),
    [snooze, setSnooze] = useState<Contact | null>(null),
    [snoozeDate, setSnoozeDate] = useState(() => addDays(chinaDate(), 7)),
    [snoozeBusy, setSnoozeBusy] = useState(false),
    [snoozeError, setSnoozeError] = useState(""),
    [taskMenu, setTaskMenu] = useState<QueueTask | null>(null),
    [taskMenuDate, setTaskMenuDate] = useState(""),
    [taskMenuBusy, setTaskMenuBusy] = useState(false),
    [taskMenuError, setTaskMenuError] = useState(""),
    [taskDelete, setTaskDelete] = useState<QueueTask | null>(null),
    [taskEdit, setTaskEdit] = useState<QueueTask | null>(null);
  const [standalone, setStandalone] = useState<ProgressRecord[]>([]);
  const [standaloneReady, setStandaloneReady] = useState(false);
  const [standaloneError, setStandaloneError] = useState("");
  const [standaloneReload, setStandaloneReload] = useState(0);
  const [createTask, setCreateTask] = useState(false);
  const [completion, setCompletion] = useState<QueueTask | null>(null);
  const [recordedCompletion, setRecordedCompletion] = useState("");
  const personalWrite = useRef(false);
  const [completing, setCompleting] = useState("");
  const completingRef = useRef(false);
  const taskKey = ({contact, task}: QueueTask) => (contact ? contact.id : "personal") + ":" + task.id;
  const [analyzing, setAnalyzing] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessageState] = useState(""),
    [today, setToday] = useState(chinaDate),
    [lastUpdate, setLastUpdate] = useState("");
  const [messageVersion,bumpMessage]=useState(0);
  const setMessage=(text:string)=>{setMessageState(text);if(text)bumpMessage(v=>v+1);};
  const contextContacts = contacts.map(c => analysisContacts?.find(x => x.id === c.id) || c);
  const live = useRef(contextContacts);
  live.current = contextContacts;
  const readyRef = useRef(analysisContextReady);
  readyRef.current = analysisContextReady;
  const autoAttempts = useRef(new Map<string, number>());
  const autoRunRef = useRef<() => Promise<void>>(async()=>{});
  const queuedAutoRefresh = useRef(false);
  // Intentionally exclude generated analyses: saving a result should not
  // cancel the rest of a refresh batch.
  const analysisInputsKey = contextContacts.map(c => c.id + ":" + revision(c)).sort().join("|");
  const busyRef = useRef(false);
  const queue: QueueTask[] = [
    ...contacts.flatMap(contact => tasks(contact).map(task => ({ contact, task }))),
    ...standalone.filter(task => !task.completed).map(task => ({ task })),
  ];
  const dated = queue.filter(({ task }) => isChatDate(task.date)).sort((a, b) =>
      a.task.date.localeCompare(b.task.date) || a.task.id.localeCompare(b.task.id));
  const undated = queue.filter(({ task }) => !isChatDate(task.date));
  const leads = leadGroups(analysisContextReady ? contextContacts : contextContacts.map(c => c.followupAnalysis ? {...c, followupAnalysis:{...c.followupAnalysis, revision:"pending"}} : c), rules, today),
    overdue = dated.filter(({task}) => task.date < today);
  const visibleDated = filter === "overdue" ? overdue : dated;
  const renewals = useWorkbenchRenewals(contacts, today);
  useEffect(() => {
    let live = true;
    setStandaloneReady(false);
    setStandaloneError("");
    void loadStandaloneTasks().then(records => {
      if (live) { setStandalone(records); setStandaloneReady(true); }
    }).catch(e => {
      if (live) setStandaloneError(e instanceof Error ? e.message : "自定义待办未读取，请重试。");
    });
    return () => { live = false; };
  }, [standaloneReload]);
  const selected = contacts.find((c) => c.id === customerId),
    newData = contextContacts.some(
      (c) =>
        hasAnalysisInputs(c) &&
        (!c.followupAnalysis || c.followupAnalysis.revision !== revision(c)),
    );
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)");
    const handleChange = () => setPhone(mobile.matches);
    handleChange();
    mobile.addEventListener("change", handleChange);
    return () => mobile.removeEventListener("change", handleChange);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setToday(chinaDate()), 30000);
    loadFromCloud("followup_rules_v1")
      .then((v) => {
        if (
          v &&
          ["unanswered", "following", "paused"].every(
            (k) => Number.isInteger(v[k]) && v[k] > 0 && v[k] <= 365,
          )
        )
          setRules(v);
      })
      .catch(() => {});
    return () => {
      clearInterval(timer);
    };
  }, []);
  async function refreshOne(c: Contact, signal?: AbortSignal) {
    if (!readyRef.current) throw Error("关联保单尚未同步，请稍后重试。");
    const current = live.current.find(x=>x.id === c.id);
    if (!current) return;
    c = current;
    setAnalyzing(c.id);
    try {
      const snapshot = structuredClone(c);
      const analysis = await analyzeCustomer(snapshot, signal);
      if (signal?.aborted) return;
      if (
        !readyRef.current || !live.current.find((x) => x.id === c.id) ||
        revision(live.current.find((x) => x.id === c.id)!) !==
          revision(snapshot)
      )
        throw Error("分析期间有新记录，请重新更新。");
      await onSave(c.id, {
        writes: [],
        analysis,
        sourceHistory: snapshot.progressHistory || [],
      });
    } finally {
      setAnalyzing(null);
    }
  }
  async function refresh() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const list = live.current.filter(
        (c) =>
          hasAnalysisInputs(c) &&
          (!c.followupAnalysis || c.followupAnalysis.revision !== revision(c)),
      );
      if (!list.length) {
        setMessage("当前线索已是最新。");
        return;
      }
      for (const c of list) await refreshOne(c);
      setLastUpdate(
        new Date().toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "线索未更新，请重试。");
    } finally {
      busyRef.current = false;
      setBusy(false);
      if (queuedAutoRefresh.current) void autoRunRef.current();
    }
  }
  useEffect(() => {
    if (!analysisContextReady) return;
    let cancelled = false;
    const ctl = new AbortController();
    // A revision is attempted once per mounted session. Saving the result
    // itself does not trigger another run. Manual retries remain available.
    const run = async () => {
      if (cancelled) return;
      if (busyRef.current) { queuedAutoRefresh.current = true; return; }
      queuedAutoRefresh.current = false;
      const list = live.current.filter(c => hasAnalysisInputs(c) &&
        c.followupAnalysis?.revision !== revision(c) &&
        !autoAttempts.current.has(c.id + ":" + revision(c)));
      if (!list.length) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const status = await fetch("/api/followup-ai", {signal: ctl.signal}).then((r) => r.json());
        if ((!status.configured && !aiRequestConfig()?.apiKey) || cancelled) return;
        for (const c of list.slice(0, 8)) {
          if (cancelled || !readyRef.current) break;
          const current = live.current.find(x=>x.id===c.id);
          if (!current || current.followupAnalysis?.revision === revision(current)) continue;
          const key = current.id + ":" + revision(current);
          if (autoAttempts.current.has(key)) continue;
          autoAttempts.current.set(key, Date.now());
          try { await refreshOne(current, ctl.signal); }
          catch { /* visibly stale; manual retry available */ }
        }
      } catch { /* explicit manual retry remains available */ }
      finally {
        busyRef.current = false;
        if (!cancelled) {
          setBusy(false);
        }
        if (queuedAutoRefresh.current) setTimeout(() => void autoRunRef.current(), 1500);
      }
    };
    autoRunRef.current = run;
    return () => {
      cancelled = true;
      ctl.abort();
      autoRunRef.current = async()=>{};
      // Let in-flight work unwind; do not start competing writes.
    };
  }, [analysisContextReady, today]);
  useEffect(() => {
    if (!analysisContextReady) return;
    const timer = setTimeout(() => void autoRunRef.current(), 1500);
    return () => clearTimeout(timer);
  }, [today, analysisInputsKey, analysisContextReady]);
  function open(c: Contact, id?: string) {
    if (onOpenCustomer) {
      onOpenCustomer(c, id);
      return;
    }
    setEvidenceId(id);
    setCustomerId(c.id);
  }
  function scheduleFor(c: Contact, text?: string, source?: string, title?: string) {
    const action = text ?? c.followupAnalysis?.nextAction ?? "";
    const old = tasks(c).find(t => t.content === action);
    if (old) {
      open(c);
      return;
    }
    setSchedule({
      contactId: c.id,
      text: action,
      title,
      source: source || c.followupAnalysis?.evidence[0]?.recordId || notes(c)[0]?.id,
    });
  }
  function saved() {
    if (result && completion) setRecordedCompletion(taskKey(completion));
    setResult(null);
    setManual(null);
    setMessage("结果已保存到跟进历史");
  }
  useEffect(() => {
    if (message) notify(message, { id: "workspace-result" });
  }, [message, messageVersion]);

  async function mutatePersonal(mutation: StandaloneTaskMutation) {
    if (personalWrite.current) throw Error("正在保存另一项待办，请稍后重试。");
    personalWrite.current = true;
    try {
      const next = await mutateStandaloneTasks(mutation);
      setStandalone(next);
      return next;
    } finally { personalWrite.current = false; }
  }
  async function changeTask(entry: QueueTask, record: ProgressRecord) {
    if (entry.contact) {
      return (await onSave(entry.contact.id, { writes: [{ record, expected: entry.task }] }))
        .progressHistory?.find(task => task.id === record.id);
    }
    const next = await mutatePersonal({ kind: "write", record, expected: entry.task });
    return next.find(task => task.id === record.id);
  }
  async function completeTask(entry: QueueTask) {
    if (completingRef.current) return;
    completingRef.current = true;
    setCompleting(taskKey(entry));
    try {
      const done = entry.contact
        ? await completeCustomerTask(onSave, entry.contact.id, entry.task)
        : await changeTask(entry, { ...entry.task, completed: true, completedAt: new Date().toISOString() });
      if (!done?.completed) throw Error("未收到待办完成确认，请刷新核对。");
      setRecordedCompletion("");
      setCompletion({ ...entry, task: done });
    } catch (e) {
      notify(e instanceof Error ? e.message : "待办未完成，请重试。", { tone: "error" });
    } finally {
      completingRef.current = false;
      setCompleting("");
    }
  }
  async function deleteTask(entry: QueueTask) {
    if (entry.contact) return onDeleteTask(entry.contact.id, entry.task);
    await mutatePersonal({ kind: "delete", expected: entry.task });
  }
  const completionNotice = completion && <FollowupTaskCompletion key={taskKey(completion)}
    task={completion.task}
    onRecord={completion.contact && recordedCompletion !== taskKey(completion) ? () => setResult({ contactId: completion.contact!.id, task: completion.task }) : undefined}
    onUndo={async () => {
      await changeTask(completion, { ...completion.task, completed: false, completedAt: undefined });
    }} onDismiss={() => setCompletion(null)} />;
  async function saveTaskMenuDate() {
    if (
      !taskMenu ||
      taskMenuBusy ||
      !isChatDate(taskMenuDate) ||
      taskMenuDate === taskMenu.task.date
    )
      return;
    setTaskMenuBusy(true);
    setTaskMenuError("");
    try {
      await changeTask(taskMenu, { ...taskMenu.task, date: taskMenuDate });
      setTaskMenu(null);
      setMessage("待办日期已更新");
    } catch (e) {
      setTaskMenuError(
        e instanceof Error ? e.message : "改期未保存，请重试。",
      );
    } finally {
      setTaskMenuBusy(false);
    }
  }
  const taskRow = (entry: QueueTask) => {
    const { contact, task } = entry;
    const note = contact ? notes(contact)[0] : undefined;
    const id = taskKey(entry);
    const show = openNotes.has(id);
    const Channel = note?.channel === "phone" ? Phone : note?.channel === "wechat" ? MessagesSquare
      : note?.channel === "meeting" ? CalendarDays : FileText;
    return (
    <div key={id} className="followup-task-row" data-personal={!contact}>
      <label className="followup-task-check">
        <input type="checkbox" checked={false}
          aria-label={"完成待办：" + task.content}
          disabled={completing === id} onChange={() => void completeTask(entry)} />
      </label>
      {contact ? (
        <Button variant="plain" className="followup-task-customer" onClick={() => open(contact)}>
          <WorkbenchAvatar name={contact.remarkName || contact.nickname || "?"} />
          <strong>{contact.remarkName || contact.nickname}</strong>
        </Button>
      ) : <div className="followup-task-customer wb-task-personal">
        <span className="wb-task-personal-icon"><ListTodo size={14} aria-hidden /></span>
        <span>个人事项</span>
      </div>}
      <div className="followup-task-copy">
        {contact && <Button variant="plain" className="wb-channel" title={show ? "收起沟通记录" : "看最近一次沟通"}
          aria-label={(show ? "收起沟通记录：" : "查看最近沟通：") + task.content}
          aria-expanded={show} onClick={() => setOpenNotes(before => {
            const next = new Set(before);
            if (show) next.delete(id); else next.add(id);
            return next;
          })}>
          <Channel size={14} aria-hidden="true" />
        </Button>}
        <ExpandableText text={task.content} lines={2} className="followup-task-title" />
        {contact && (phone || show) && <div className="wb-task-note">
          <ExpandableText text={note?.content || "尚无沟通记录"} lines={2} />
        </div>}
      </div>
      {isChatDate(task.date) ? <time className="followup-task-mobile-date" dateTime={task.date}>{task.date}</time>
        : <span className="followup-task-mobile-date">未设日期</span>}
      <div className="followup-task-actions">
        <FollowupTaskDate task={task} onDate={date => changeTask(entry, { ...task, date }).then(() => {})} />
        <IconButton className="followup-task-edit" aria-label={`编辑待办：${task.content}`} title="编辑待办"
          onClick={() => setTaskEdit(entry)}><Pencil size={18} /></IconButton>
        {contact ? <FollowupTaskDelete contactId={contact.id} task={task} onDelete={onDeleteTask} />
          : <IconButton className="followup-task-delete" aria-label={`删除待办：${task.content}`} title="删除待办"
            onClick={() => setTaskDelete(entry)}><Trash2 size={18} /></IconButton>}
      </div>
      <IconButton className="followup-task-more" aria-label={`${task.content}的更多操作`} onClick={() => {
        setTaskMenu(entry);
        setTaskMenuDate(task.date);
        setTaskMenuError("");
      }}><MoreHorizontal size={20} /></IconButton>
    </div>
    );
  };
  const leadCard = (c: Contact, type: "follow" | "reactivate" | "check") => (
    <article key={c.id} className="followup-lead">
      <div className="wb-lead-top">
        <Button variant="plain" className="followup-lead-name" onClick={() => open(c)}>
          <WorkbenchAvatar name={c.remarkName || c.nickname || "?"}/>
          <strong>{c.remarkName || c.nickname}</strong>
        </Button>
        <Button variant="text" className="wb-lead-evidence"
          onClick={() => type === "check" ? open(c) : setEvidence(c)}>
          {type === "check" ? "查看客户" : "查看依据"} <ArrowUpRight size={13} aria-hidden="true"/>
        </Button>
      </div>
      <ExpandableText className="wb-lead-reason" lines={2}
        text={type === "check" ? notes(c)[0]?.content || "尚无有效沟通记录，先核对需求与联系约定。"
          : c.followupAnalysis?.opportunity?.reason || c.followupAnalysis?.explanation || "待核对跟进依据"}/>
      <ExpandableText className="followup-lead-title" lines={2}
        text={type === "check" ? (lastEffective(c, today) ? "上次联系 " + lastEffective(c, today) : "待核对联系约定")
          : c.followupAnalysis?.nextAction || "待确认下一步"}/>
      <div className="followup-lead-action">
        <Button variant="text" onClick={() =>
          type === "check" ? scheduleFor(c, "", notes(c)[0]?.id, "安排跟进") : scheduleFor(c, undefined, undefined, "安排跟进")
        }>安排跟进</Button>
      </div>
    </article>
  );
  const queueStart = useRef<HTMLElement>(null);
  const reminders = useRef<HTMLElement>(null);
  const jumpTo = (section: HTMLElement | null, anchor = section) => {
    if (!section) return;
    section.focus({ preventScroll: true });
    // Move only the workspace scrollport; document-level scrollIntoView can
    // pull fixed phone headers and bottom navigation out of the viewport.
    const viewport = section.closest<HTMLElement>(".followup-home-content");
    if (viewport && anchor) viewport.scrollTo({
      top: viewport.scrollTop + anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  const jumpToRenewal = () => {
    const panel = reminders.current, queue = queueStart.current;
    if (!panel || !queue) return;
    const sticky = panel.getBoundingClientRect().left > queue.getBoundingClientRect().left + 1;
    jumpTo(panel, sticky ? queue : panel);
  };
  const countCards = [
    {
      key: "overdue",
      count: overdue.length,
      unit: "项",
      label: "逾期待办",
      Icon: Clock,
    },
    {
      key: "renewals",
      count: renewals.items.length || (!(renewals.loading || renewals.syncFailed) ? 0 : "—"),
      unit: "份",
      label: "续期提醒",
      Icon: Bell,
    },
    {
      key: "follow",
      count: leads.follow.length,
      unit: "人",
      label: "值得跟进",
      Icon: Sparkles,
    },
    {
      key: "reactivate",
      count: leads.activate.length,
      unit: "人",
      label: "可以激活",
      Icon: RefreshCw,
    },
  ];
  return (
    <div className="followup-workspace">
      <div className="wb-toolbar">
      <div className="followup-workspace-header">
        <PageHeader
          workbench
          compactMobile
          title="跟进工作台"
          mobileLeading={
            <>
              <IconButton className="followup-mobile-menu-button" aria-label="筛选与添加" onClick={onOpenMenu}><Menu size={22}/></IconButton>
              <h2 className="followup-mobile-title">{mobileTitle}</h2>
            </>
          }
          className="followup-page-header"
          actionButton={
            <>
              <div className="followup-desktop-actions hidden md:flex items-center gap-2">
              <Button variant="ghost" className="wb-ai-settings" title="AI 设置" onClick={onOpenAiSettings}><Sparkles size={15}/>AI 设置</Button>
              <Button variant="ghost" title="导入录音" onClick={() => onImportAudio()}><Mic size={15}/>
                导入录音
              </Button>
              <Button variant="ghost" title="导入聊天" onClick={() => onImport()}><MessageSquare size={15}/>
                导入聊天
              </Button>
              <Button
                variant={newData ? "primary" : "secondary"}
                disabled={busy || !!analyzing}
                title={lastUpdate ? lastUpdate + " 更新" : "更新线索"}
                onClick={refresh}
              >
                <RotateCcw size={15}/>{busy ? "更新中…" : "更新线索"}
              </Button>
              </div>
              <div className="followup-mobile-actions flex md:hidden items-center">
                <IconButton className="followup-mobile-action" aria-label="AI 设置" title="AI 设置" onClick={onOpenAiSettings}><Sparkles size={18}/></IconButton>
                <IconButton className="followup-mobile-action" aria-label="导入录音" title="导入录音" onClick={() => onImportAudio()}><Mic size={18}/></IconButton>
                <IconButton className="followup-mobile-action" aria-label="导入聊天" title="导入聊天" onClick={() => onImport()}><MessageSquare size={18}/></IconButton>
                <IconButton className="followup-mobile-action" aria-label={busy ? "更新中" : "更新线索"} title={busy ? "更新中" : "更新线索"} disabled={busy || !!analyzing} onClick={refresh}><RotateCcw size={18}/></IconButton>
              </div>
            </>
          }
        />
      </div>
      <div className="followup-tabs">
        <div role="tablist" aria-label="跟进视图"
          onKeyDown={event => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const open = event.key === "Home" ? false : event.key === "End" ? true : !boardOpen;
            (open ? boardTab : leadsTab).current?.focus();
            onBoardChange(open);
          }}>
          <Button role="tab" variant="plain" ref={leadsTab} id={tabId + "-leads"}
            aria-controls={tabId + "-panel"} aria-selected={!boardOpen} tabIndex={boardOpen ? -1 : 0}
            onClick={() => onBoardChange(false)}>跟进线索</Button>
          <Button role="tab" variant="plain" ref={boardTab} id={tabId + "-board"}
            aria-controls={tabId + "-panel"} aria-selected={boardOpen} tabIndex={boardOpen ? 0 : -1}
            onClick={() => onBoardChange(true)}>跟进看板</Button>
        </div>
        <div className="followup-tabs-tools">
          <Button variant="plain" className="followup-rules-action" onClick={()=>setShowAgenda(true)}><CalendarDays size={16}/>我的日程</Button>
          {showAgenda && <AgentAgenda contacts={allContacts} onClose={()=>setShowAgenda(false)} onPerson={id=>{const c=allContacts.find(x=>x.id===id);if(c)onOpenCustomer?.(c);}}/>}
          {boardOpen && (
            <Button variant="plain" className="followup-rules-action wb-density"
              aria-pressed={compactBoard} onClick={() => setCompactBoard(value => !value)}
              aria-label={compactBoard ? "标准显示" : "紧凑显示"}
              title={compactBoard ? "标准显示" : "紧凑显示"}>
              <Rows3 size={16} aria-hidden />
              <span>{compactBoard ? "标准显示" : "紧凑显示"}</span>
            </Button>
          )}
          <Button
            variant="plain"
            className="followup-rules-action"
            onClick={() =>
              boardOpen ? onManageCategories() : setShowRules(true)
            }
          >
            <Settings2 size={16} />
            {boardOpen ? "管理分类" : "提醒规则"}
          </Button>
        </div>
      </div>
      </div>
      {boardOpen ? (
        <div className="followup-category-view" role="tabpanel" id={tabId + "-panel"} aria-labelledby={tabId + "-board"}>
          {renderCategories((c) => open(c), compactBoard)}
        </div>
      ) : (
        <div className="followup-home-content" data-queue={filter} role="tabpanel" id={tabId + "-panel"} aria-labelledby={tabId + "-leads"}>
          {error && (
            <p role="alert" className="text-sm text-danger-600">
              {error}{onOpenAiSettings&&<Button variant="text" onClick={onOpenAiSettings}>AI 设置</Button>}
            </p>
          )}
          <div className="followup-stats">
            {countCards.map(({ key, count, unit, label, Icon }) => (
              <Button
                key={key}
                variant="plain"
                className="followup-stat"
                aria-pressed={filter === key}
                onClick={() => setFilter(filter === key ? "all" : key)}
              >
                <div>
                  <strong>
                    {count}
                  </strong>
                  <span className="sr-only">{unit}</span>
                  <Icon size={18} aria-hidden />
                </div>
                <small>{label}</small>
              </Button>
            ))}
          </div>
          {filter !== "all" && (
            <div className="flex items-center justify-between text-xs">
              <span>仅看{countCards.find((c) => c.key === filter)?.label}</span>
              <Button variant="plain" onClick={() => setFilter("all")}>
                返回全部
              </Button>
            </div>
          )}
          {["all", "overdue", "renewals"].includes(filter) && (
            <div className="wb-queue-pair">
            {filter !== "renewals" && <section className="followup-panel followup-now" aria-label="最近要做的事情" ref={queueStart} tabIndex={-1}>
              <div className="followup-module-heading wb-task-heading">
                <ListTodo size={16} aria-hidden />
                <h3>最近要做的事情</h3>
                {filter === "all" && (
                  <>
                    <Button variant="text" className="wb-custom-add" disabled={!standaloneReady}
                      onClick={() => setCreateTask(true)}>
                      <Plus size={15} aria-hidden />新建待办
                    </Button>
                    <Button variant="plain" className="queue-jump" onClick={jumpToRenewal}>
                      续费提醒 <ChevronDown size={16} />
                    </Button>
                  </>
                )}
              </div>
              {completionNotice}
              {standaloneError && <div className="wb-task-storage-error">
                <p role="alert">{standaloneError}</p><Button variant="text" onClick={() => setStandaloneReload(n => n + 1)}>重试</Button>
              </div>}
              <section className="wb-task-group" aria-labelledby={tabId + "-dated"}>
                <div className="wb-task-group-heading">
                  <h4 id={tabId + "-dated"}>待办</h4><span className="wb-count">{visibleDated.length}</span>
                </div>
                {visibleDated.map(taskRow)}
                {!visibleDated.length && <p className="followup-empty wb-task-empty">{filter === "overdue" ? "没有逾期待办" : "暂无有日期的待办"}</p>}
              </section>
              {filter === "all" && <section className="wb-task-group" aria-labelledby={tabId + "-undated"}>
                <div className="wb-task-group-heading">
                  <CalendarClock size={15} aria-hidden />
                  <h4 id={tabId + "-undated"}>自定义待办</h4><span className="wb-count">{undated.length}</span>
                </div>
                {undated.map(taskRow)}
                {!undated.length && <p className="followup-empty wb-task-empty">
                  {!standaloneReady && !standaloneError ? "正在读取待办…" : "暂无未设日期的待办"}
                </p>}
              </section>}
            </section>}
          {(filter === "all" || filter === "renewals") && (
            <RenewalReminderPanel
              id={tabId + "-renewals"}
              full={filter === "renewals"}
              renewals={renewals}
              sectionRef={reminders}
              onOpenRenewals={onOpenRenewals}
              onBackToTasks={() => jumpTo(queueStart.current)}
              contacts={contacts}
              allContacts={allContacts}
              onPolicyPatch={onPolicyPatch}
              beforeSave={beforePolicySave}
              onOpenCustomer={(contact) => open(contact)}
            />
          )}
            </div>
          )}
          {["all", "follow", "reactivate"].includes(filter) && (
            <div className="followup-lead-columns">
              {(filter === "all" || filter === "follow") && (
                <section className="followup-panel wb-lead-panel" data-lead="follow">
                  <div className="followup-module-heading">
                    <Sparkles size={16} />
                    <h3>值得跟进</h3>
                    <span className="wb-count">{leads.follow.length}<small className="sr-only"> 人</small></span>
                  </div>
                  <div className="followup-lead-list" tabIndex={leads.follow.length ? 0 : undefined}>
                    {leads.follow.map((c) => leadCard(c, "follow"))}
                    {!leads.follow.length && (
                      <BuddyEmptyState scene="follow" title="暂无跟进线索"
                        description={`满 ${rules.unanswered} 天未见后续 · 到约定日`}
                        details={`有沟通依据、还没安排对应待办的线索会出现在这里。客户提问满 ${rules.unanswered} 天未见后续，或已到约定日期时提醒。`} />
                    )}
                  </div>
                </section>
              )}
              {(filter === "all" || filter === "reactivate") && (
                <section className="followup-panel wb-lead-panel" data-lead="activate">
                  <div className="followup-module-heading">
                    <RefreshCw size={16} />
                    <h3>可以激活</h3>
                    <span className="wb-count">{leads.activate.length}<small className="sr-only"> 人</small></span>
                  </div>
                  <div className="followup-lead-list" tabIndex={leads.activate.length ? 0 : undefined}>
                    {leads.activate.map((c) => leadCard(c, "reactivate"))}
                    {!leads.activate.length && (
                      <BuddyEmptyState scene="activate" title="暂无激活线索" description="有重新沟通意向"
                        details="有原记录可核对的激活意向或回访约定，且还没安排对应待办时，会在这里提醒。" />
                    )}
                  </div>
                </section>
              )}
              {filter === "all" && (
                <section className="followup-panel wb-lead-panel" data-lead="check">
                  <div className="followup-module-heading">
                    <UserRoundSearch size={16} />
                    <h3>长期未联系，待检查</h3>
                    <span className="wb-count">{leads.check.length}<small className="sr-only"> 人</small></span>
                  </div>
                  <div className="followup-lead-list" tabIndex={leads.check.length ? 0 : undefined}>
                    {leads.check.map((c) => leadCard(c, "check"))}
                    {!leads.check.length && (
                      <BuddyEmptyState scene="check" title="暂无待检查客户"
                        description={`一般 ${rules.following} 天 · 暂缓 ${rules.paused} 天`}
                        details={`距上次有效沟通满 ${rules.following} 天可提醒检查；处于暂缓阶段的客户按 ${rules.paused} 天计算。`} />
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
      {selected && (
        <FollowupCustomerPanel
          contact={selected}
          analysisRevision={analysisContextReady ? revision(contextContacts.find(c=>c.id===selected.id) || selected) : "pending"}
          hasAnalysisInputs={analysisContextReady && hasAnalysisInputs(contextContacts.find(c=>c.id===selected.id) || selected)}
          analysisPolicyEvidence={analysisContextReady ? policyEvidence(contextContacts.find(c=>c.id===selected.id) || selected) : []}
          onDeleteTask={onDeleteTask}
          onClose={() => setCustomerId(null)}
          onEdit={() => {
            setCustomerId(null);
            onEdit(selected);
          }}
          onImport={() => onImport(selected.id)}
          onImportAudio={() => onImportAudio(selected.id)}
          onWrite={() => setManual(selected.id)}
          onComplete={(task) => void completeTask({ contact: selected, task })}
          completingId={completing.startsWith(selected.id + ":") ? completing.slice(selected.id.length + 1) : undefined}
          completion={completion?.contact?.id === selected.id ? completionNotice : undefined}
          onSchedule={(text, source) => scheduleFor(selected, text, source)}
          onAnalyze={() => refreshOne(selected)}
          onSave={onSave}
          analyzing={analyzing === selected.id}
          evidenceRecordId={evidenceId}
        />
      )}
      {taskMenu && (
        <WorkspaceDialog
          title="待办操作"
          mobileFullscreen
          mobileBack
          subtitle={taskMenu.contact ? taskMenu.contact.remarkName || taskMenu.contact.nickname : "个人事项"}
          closeDisabled={taskMenuBusy}
          onClose={() => {
            if (!taskMenuBusy) setTaskMenu(null);
          }}
        >
          <div className="mobile-task-actions-summary">
            <strong>{taskMenu.task.content}</strong>
            <span>当前日期 {taskMenu.task.date || "待安排"}</span>
          </div>
          <label className="mobile-task-date-field">
            <span>调整日期</span>
            <Input
              type="date"
              value={taskMenuDate}
              disabled={taskMenuBusy}
              onChange={(event) => setTaskMenuDate(event.target.value)}
            />
          </label>
          {taskMenuError && (
            <p role="alert" className="mobile-task-action-error">
              {taskMenuError}
            </p>
          )}
          <WorkspaceDialogFooter className="mobile-task-action-buttons">
            <Button
              variant="primary"
              disabled={
                taskMenuBusy ||
                !isChatDate(taskMenuDate) ||
                taskMenuDate === taskMenu.task.date
              }
              onClick={() => void saveTaskMenuDate()}
            >
              {taskMenuBusy ? "保存中…" : "保存日期"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setTaskEdit(taskMenu);
                setTaskMenu(null);
              }}
            >
              编辑待办
            </Button>
            <Button
              variant="secondary"
              className="text-danger-600"
              onClick={() => {
                setTaskDelete(taskMenu);
                setTaskMenu(null);
              }}
            >
              删除待办
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialog>
      )}
      {taskDelete && (
        <FollowupRecordDialog
          record={taskDelete.task}
          mode="delete"
          onClose={() => setTaskDelete(null)}
          onSaved={() => setTaskDelete(null)}
          onMutate={() => deleteTask(taskDelete)}
        />
      )}
      {taskEdit?.contact && (
        <FollowupScheduleDialog
          contact={taskEdit.contact}
          text={taskEdit.task.content}
          task={taskEdit.task}
          onSave={onSave}
          onClose={() => setTaskEdit(null)}
        />
      )}
      {(createTask || (taskEdit && !taskEdit.contact)) && <StandaloneTaskDialog
        key={taskEdit?.task.id || "new"}
        task={taskEdit?.task} contacts={allContacts}
        onClose={() => { setTaskEdit(null); setCreateTask(false); }}
        onSave={async (record, contactId) => {
          if (contactId) {
            await onSave(contactId, { writes: [{ record, expected: null }] });
          } else {
            await mutatePersonal({ kind: "write", record, expected: taskEdit?.task || null });
          }
          setMessage(taskEdit ? "待办已更新" : "待办已创建");
        }} />}
      {result && contacts.find((c) => c.id === result.contactId) && (
        <FollowupResultDialog
          contact={contacts.find((c) => c.id === result.contactId)!}
          task={result.task}
          onSave={onSave}
          onClose={() => setResult(null)}
          onSaved={saved}
        />
      )}
      {manual && contacts.find((c) => c.id === manual) && (
        <FollowupResultDialog
          contact={contacts.find((c) => c.id === manual)!}
          onSave={onSave}
          onClose={() => setManual(null)}
          onSaved={saved}
        />
      )}
      {schedule && contacts.find((c) => c.id === schedule.contactId) && (
        <FollowupScheduleDialog
          contact={contacts.find((c) => c.id === schedule.contactId)!}
          text={schedule.text}
          titleOverride={schedule.title}
          sourceRecordId={schedule.source}
          onSave={onSave}
          onClose={() => setSchedule(null)}
        />
      )}
      {showRules && (
        <FollowupRulesDialog
          rules={rules}
          onSave={async (value) => {
            if (!(await saveToCloud("followup_rules_v1", value)))
              throw Error("规则未保存，请重试。");
            setRules(value);
          }}
          onClose={() => setShowRules(false)}
        />
      )}
      {evidence && (
        <WorkspaceDialog
          title={evidence.remarkName || evidence.nickname}
          subtitle="线索依据"
          compact
          onClose={() => setEvidence(null)}
        >
          <div className="space-y-5">
            <h3 className="text-base font-semibold">
              {evidence.followupAnalysis?.opportunity?.reason}
            </h3>
            {evidence.followupAnalysis?.evidence.map((e, i) => (
              <div key={i} className="followup-evidence-quote">
                <small>
                  {notes(evidence).find((r) => r.id === e.recordId)?.date}
                </small>
                <blockquote>
                  <ExpandableText text={e.quote} />
                </blockquote>
                <Button
                  variant="text"
                  onClick={() => {
                    open(evidence, e.recordId);
                    setEvidence(null);
                  }}
                >
                  查看这次跟进记录
                </Button>
              </div>
            ))}
            <div>
              <small className="text-xs text-gray-500">建议行动</small>
              <p className="mt-2 text-sm font-medium">
                {evidence.followupAnalysis?.nextAction}
              </p>
            </div>
          </div>
          <WorkspaceDialogFooter>
            <Button
              onClick={() => {
                setSnooze(evidence);
                setEvidence(null);
              }}
            >
              稍后提醒
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                scheduleFor(evidence);
                setEvidence(null);
              }}
            >
              安排跟进
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialog>
      )}
      {snooze && (
        <WorkspaceDialog
          title={snooze.remarkName || snooze.nickname}
          subtitle="稍后提醒"
          compact
          onClose={() => {
            if (!snoozeBusy) setSnooze(null);
          }}
          closeDisabled={snoozeBusy}
        >
          <label className="block text-xs text-gray-500 mb-2">
            再次提醒日期
          </label>
          <Input
            type="date"
            value={snoozeDate}
            onChange={(e) => setSnoozeDate(e.target.value)}
          />
          <WorkspaceDialogFooter>
            {snoozeError && (
              <p role="alert" className="w-full text-sm text-danger-600">
                {snoozeError}
              </p>
            )}
            <Button disabled={snoozeBusy} onClick={() => setSnooze(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={
                snoozeBusy || !isChatDate(snoozeDate) || snoozeDate <= today
              }
              onClick={async () => {
                setSnoozeBusy(true);
                setSnoozeError("");
                try {
                  await onSave(snooze.id, {
                    writes: [],
                    snoozedUntil: snoozeDate,
                  });
                  setSnooze(null);
                } catch (e) {
                  setSnoozeError(e instanceof Error ? e.message : "未保存");
                } finally {
                  setSnoozeBusy(false);
                }
              }}
            >
              保存提醒
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialog>
      )}
    </div>
  );
}
