import BuddyEmptyState from "./BuddyEmptyState";
import { resolveSpaceId } from "../services/appSpace";
import {notify} from '../services/notifications';
import FollowupTaskDelete,{type DeleteTask} from './FollowupTaskDelete';
import FollowupRecordDialog from "./FollowupRecordDialog";
import React, { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Clock, CalendarCheck2, CalendarClock, MessagesSquare, Phone, FileText, ArrowUpRight, RefreshCw,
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
  UserRoundSearch,
} from "lucide-react";
import type { Contact, ProgressRecord, FollowupRules } from "../types";
import {
  DEFAULT_RULES,
  taskBuckets,
  leadGroups,
  notes,
  tasks,
  revision,
  addDays,
  lastEffective,
} from "../services/followupDomain";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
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
import RenewalReminderPanel from "./RenewalReminderPanel";
import {WorkbenchAvatar} from "./WorkbenchAvatar";
import FollowupCustomerPanel, {
  FollowupTaskDate,
} from "./FollowupCustomerPanel";
type TaskEntry = { contactId: string; task: ProgressRecord };
const isMobileLayout = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 767px)").matches;

export default function FollowupWorkspace({
  contacts,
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
  const [compactBoard, setCompactBoard] = useState(false);
  const tabId = React.useId();
  const leadsTab = useRef<HTMLButtonElement>(null);
  const boardTab = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState("all"),
    [future, setFuture] = useState(isMobileLayout),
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
    [taskMenu, setTaskMenu] = useState<TaskEntry | null>(null),
    [taskMenuDate, setTaskMenuDate] = useState(""),
    [taskMenuBusy, setTaskMenuBusy] = useState(false),
    [taskMenuError, setTaskMenuError] = useState(""),
    [taskDelete, setTaskDelete] = useState<TaskEntry | null>(null),
    [taskEdit, setTaskEdit] = useState<TaskEntry | null>(null);
  const [analyzing, setAnalyzing] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessageState] = useState(""),
    [undo, setUndo] = useState<{ contactId: string; taskId: string } | null>(
      null,
    ),
    [today, setToday] = useState(chinaDate),
    [lastUpdate, setLastUpdate] = useState("");
  const [messageVersion,bumpMessage]=useState(0);
  const setMessage=(text:string)=>{setMessageState(text);if(text)bumpMessage(v=>v+1);};
  const live = useRef(contacts);
  live.current = contacts;
  const busyRef = useRef(false),
    noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buckets = taskBuckets(contacts, today),
    leads = leadGroups(contacts, rules, today),
    overdue = buckets.now.filter((x) => x.task.date < today),
    todayTasks = buckets.now.filter((x) => x.task.date === today),
    futureSoon = buckets.future.filter((x) => x.task.date <= addDays(today, 7)),
    futureLater = buckets.future.filter((x) => x.task.date > addDays(today, 7));
  const selected = contacts.find((c) => c.id === customerId),
    newData = contacts.some(
      (c) =>
        notes(c).length &&
        (!c.followupAnalysis || c.followupAnalysis.revision !== revision(c)),
    );
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)");
    const handleChange = () => {
      setPhone(mobile.matches);
      setFuture(mobile.matches);
    };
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
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);
  async function refreshOne(c: Contact, signal?: AbortSignal) {
    setAnalyzing(c.id);
    try {
      const snapshot = structuredClone(c);
      const analysis = await analyzeCustomer(snapshot, signal);
      if (signal?.aborted) return;
      if (
        !live.current.find((x) => x.id === c.id) ||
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
          notes(c).length &&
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
    }
  }
  useEffect(() => {
    let cancelled = false,
      owns = false;
    const ctl = new AbortController();
    const key = "followup-daily:" + (resolveSpaceId() || "default");
    void (async () => {
      try {
        if (localStorage.getItem(key) === today) return;
        const status = await fetch("/api/followup-ai").then((r) => r.json());
        if (
          (!status.configured && !aiRequestConfig().apiKey) ||
          cancelled ||
          busyRef.current
        )
          return;
        busyRef.current = true;
        owns = true;
        setBusy(true);
        let failed = false;
        for (const c of live.current) {
          if (cancelled) break;
          if (!notes(c).length || c.followupAnalysis?.revision === revision(c))
            continue;
          try {
            await refreshOne(c, ctl.signal);
          } catch {
            failed = true;
            break;
          }
        }
        if (!cancelled && !failed) localStorage.setItem(key, today);
      } catch {
      } finally {
        if (owns) {
          busyRef.current = false;
          if (!cancelled) setBusy(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      ctl.abort();
    };
  }, [today]);
  function open(c: Contact, id?: string) {
    if (onOpenCustomer) {
      onOpenCustomer(c, id);
      return;
    }
    setEvidenceId(id);
    setCustomerId(c.id);
  }
  function scheduleFor(c: Contact, text?: string, source?: string) {
    const action = text ?? c.followupAnalysis?.nextAction ?? "";
    const old = tasks(c).find(t => t.content === action);
    if (old) {
      open(c);
      return;
    }
    setSchedule({
      contactId: c.id,
      text: action,
      source: source || c.followupAnalysis?.evidence[0]?.recordId || notes(c)[0]?.id,
    });
  }
  function saved(c: Contact, taskId?: string) {
    setResult(null);
    setManual(null);
    setMessage(taskId ? "结果已保存，待办已完成" : "结果已保存到跟进历史");
    setUndo(taskId ? { contactId: c.id, taskId } : null);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => {
      setMessage("");
      setUndo(null);
    }, 12000);
  }
  async function undoTask() {
    if (!undo) return;
    const c = live.current.find((c) => c.id === undo.contactId),
      task = c?.progressHistory?.find((r) => r.id === undo.taskId);
    if (!c || !task) return;
    try {
      await onSave(c.id, {
        writes: [
          {
            record: { ...task, completed: false, completedAt: undefined },
            expected: task,
          },
        ],
      });
      setUndo(null);
      setMessage("已恢复待办，沟通历史保留。");
    } catch (e) {
      throw e;
    }
  }
  const undoRef=useRef(undoTask);undoRef.current=undoTask;
  useEffect(()=>{if(message)notify(message,{id:"workspace-result",action:undo?{label:"撤销完成",run:()=>undoRef.current()}:undefined});},[message,undo,messageVersion]);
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
      await onSave(taskMenu.contact.id, {
        writes: [
          {
            record: { ...taskMenu.task, date: taskMenuDate },
            expected: taskMenu.task,
          },
        ],
      });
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
  const taskRow = ({
    contact,
    task,
  }: {
    contact: Contact;
    task: ProgressRecord;
  }) => {
    const note = notes(contact)[0];
    const id = contact.id + ":" + task.id;
    const show = openNotes.has(id);
    const Channel = note?.channel === "phone" ? Phone : note?.channel === "wechat" ? MessagesSquare
      : note?.channel === "meeting" ? CalendarDays : FileText;
    return (
    <div key={id} className="followup-task-row">
      <label className="followup-task-check">
        <input
          type="checkbox"
          checked={false}
          aria-label={"完成待办：" + task.content}
          onChange={() => setResult({ contactId: contact.id, task })}
        />
      </label>
      <Button
        variant="plain"
        className="followup-task-customer"
        onClick={() => open(contact)}
      >
        <WorkbenchAvatar name={contact.remarkName || contact.nickname || "?"} />
        <strong>{contact.remarkName || contact.nickname}</strong>
      </Button>
      <div className="followup-task-copy">
        <Button variant="plain" className="wb-channel" title={show ? "收起沟通记录" : "看最近一次沟通"}
          aria-label={(show ? "收起沟通记录：" : "查看最近沟通：") + task.content}
          aria-expanded={show} onClick={() => setOpenNotes(before => {
            const next = new Set(before);
            if (show) next.delete(id); else next.add(id);
            return next;
          })}>
          <Channel size={14} aria-hidden="true" />
        </Button>
        <ExpandableText
          text={task.content}
          lines={2}
          className="followup-task-title"
        />
        {(phone || show) && <div className="wb-task-note">
          <ExpandableText text={note?.content || "尚无沟通记录"} lines={2} />
        </div>}
      </div>
      <time className="followup-task-mobile-date" dateTime={task.date}>
        {task.date || "待安排日期"}
      </time>
      <div className="followup-task-actions"><FollowupTaskDate
        task={task}
        onDate={(date) =>
          onSave(contact.id, {
            writes: [{ record: { ...task, date }, expected: task }],
          }).then(() => {})
        }
      /><IconButton
        className="followup-task-edit"
        aria-label={`编辑待办：${task.content}`}
        title="编辑待办"
        onClick={() => setTaskEdit({ contact, task })}
      >
        <Pencil size={18} />
      </IconButton><FollowupTaskDelete contactId={contact.id} task={task} onDelete={onDeleteTask}/></div>
      <IconButton
        className="followup-task-more"
        aria-label={`${task.content}的更多操作`}
        onClick={() => {
          setTaskMenu({ contact, task });
          setTaskMenuDate(task.date);
          setTaskMenuError("");
        }}
      >
        <MoreHorizontal size={20} />
      </IconButton>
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
        <Button variant="text" className="inline-flex items-center gap-1"
          onClick={() => scheduleFor(c, "", type === "check" ? notes(c)[0]?.id : c.followupAnalysis?.evidence[0]?.recordId)}>
          <Plus size={14} />自定义待办
        </Button>
        {type !== "check" && c.followupAnalysis?.nextAction && (
          <Button variant="text" onClick={() => scheduleFor(c)}>安排跟进</Button>
        )}
      </div>
    </article>
  );
  const queueStart = useRef<HTMLElement>(null);
  const reminders = useRef<HTMLElement>(null);
  const jumpTo = (section: HTMLElement | null) => {
    if (!section) return;
    section.focus({ preventScroll: true });
    // Move only the workspace scrollport; document-level scrollIntoView can
    // pull fixed phone headers and bottom navigation out of the viewport.
    const viewport = section.closest<HTMLElement>(".followup-home-content");
    if (viewport) viewport.scrollTo({
      top: viewport.scrollTop + section.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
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
      key: "today",
      count: todayTasks.length,
      unit: "项",
      label: "今日待办",
      Icon: CalendarCheck2,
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
                  <Icon size={18} />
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
          {["all", "today", "overdue"].includes(filter) && (
            <div className="wb-queue-pair">
            <section className="followup-panel followup-now" ref={queueStart} tabIndex={-1}>
              <div className="followup-module-heading">
                <ListTodo size={16} />
                <h3>现在要处理</h3>
                <time className="wb-today" dateTime={today}>
                  {new Intl.DateTimeFormat("zh-CN", { month:"numeric", day:"numeric", weekday:"short", timeZone:"Asia/Shanghai" })
                    .format(new Date(today + "T12:00:00+08:00")).replace("/", " 月 ").replace("周", " 日　周")}
                </time>
                {filter === "all" && (
                  <Button variant="plain" className="queue-jump" onClick={() => jumpTo(reminders.current)}>
                    续费提醒 <ChevronDown size={16} />
                  </Button>
                )}
              </div>
              {(filter === "overdue"
                ? overdue
                : filter === "today"
                  ? todayTasks
                  : buckets.now
              ).map(taskRow)}
              {!(
                filter === "overdue"
                  ? overdue
                  : filter === "today"
                    ? todayTasks
                    : buckets.now
              ).length && <div className="followup-empty-block">
                <p className="followup-empty">暂无需要处理的任务</p>
                <Button className="followup-empty-mobile-action md:hidden" onClick={onOpenMenu}>添加或导入客户</Button>
              </div>}
          {filter === "all" && buckets.future.length > 0 && (
            <section className="followup-future">
              <Button
                variant="plain"
                className="followup-future-toggle"
                aria-expanded={future}
                onClick={() => setFuture(!future)}
              >
                <CalendarRange size={16} />
                <span>之后有安排</span><b className="wb-count wb-fold-count">{buckets.future.length}</b>
                <small>
                  <span className="wb-phone-count">{buckets.future.length} 项，</span>{"最近 "}
                  {buckets.future[0].task.date === addDays(today, 1)
                    ? "明天"
                    : buckets.future[0].task.date}
                </small>
                <ChevronDown size={16} />
              </Button>
              {future && (
                <div>
                  <h4 className="text-xs text-gray-500 py-3">未来7天</h4>
                  {futureSoon.map(taskRow)}
                  {!futureSoon.length && (
                    <p className="followup-empty">未来7天暂无安排</p>
                  )}
                  {futureLater.length > 0 && (
                    <details open>
                      <summary className="text-xs text-gray-500 py-3 cursor-pointer">
                        更晚 {futureLater.length} 项
                      </summary>
                      {futureLater.map(taskRow)}
                    </details>
                  )}
                </div>
              )}
            </section>
          )}
          {filter === "all" && buckets.undated.length > 0 && (
            <details className="wb-undated">
              <summary>
                <CalendarClock size={15}/>待安排日期 <b className="wb-count">{buckets.undated.length}</b>
                <ChevronDown size={15}/>
              </summary>
              {buckets.undated.map(taskRow)}
            </details>
          )}
            </section>
          {filter === "all" && (
            <RenewalReminderPanel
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
          onDeleteTask={onDeleteTask}
          onClose={() => setCustomerId(null)}
          onEdit={() => {
            setCustomerId(null);
            onEdit(selected);
          }}
          onImport={() => onImport(selected.id)}
          onImportAudio={() => onImportAudio(selected.id)}
          onWrite={() => setManual(selected.id)}
          onResult={(task) => setResult({ contactId: selected.id, task })}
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
          subtitle={taskMenu.contact.remarkName || taskMenu.contact.nickname}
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
          onMutate={() => onDeleteTask(taskDelete.contact.id, taskDelete.task)}
        />
      )}
      {taskEdit && (
        <FollowupScheduleDialog
          contact={taskEdit.contact}
          text={taskEdit.task.content}
          task={taskEdit.task}
          onSave={onSave}
          onClose={() => setTaskEdit(null)}
        />
      )}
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
