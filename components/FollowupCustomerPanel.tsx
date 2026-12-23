import FollowupOriginalDialog from './FollowupOriginalDialog';
import FollowupTaskDelete,{type DeleteTask} from './FollowupTaskDelete';
import React, { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  ChevronDown,
  ChevronRight,
  MessagesSquare,
  Mic,
  Copy,
  Plus,
  Check,
  CalendarDays,
  Pencil,
  Trash2,
} from "lucide-react";
import type { Contact, ProgressRecord } from "../types";
import type { PolicyEvidence } from "../services/followupEvidence";
import {
  STAGES,
  notes,
  tasks,
  revision,
  lastEffective,
} from "../services/followupDomain";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import { copyText } from "../services/clipboard";
import { notify } from "../services/notifications";
import Button, { IconButton } from "./ui/Button";
import Input from "./ui/Input";
import Tag from "./ui/Tag";
import {isTaskOverdue,groupHistoryYears,channelLabel} from "../services/followupPresentation";
import type { BundleSave } from "./FollowupDialogs";
import { FollowupScheduleDialog } from "./FollowupDialogs";
import {
  readIgnoredTodos,
  ignoreTodo as ignoreTodoFor,
  isIgnoredTodo,
} from "../services/ignoredTodos";
import ExpandableText from "./ExpandableText";
export function FollowupAvatar({ contact }: { contact: Contact }) {
  return <WorkbenchAvatar name={contact.remarkName || contact.nickname || "?"} />;
}
export function FollowupTaskDate({
  task,
  onDate,
  showOverdue=false,
}: {
  task: ProgressRecord;
  showOverdue?:boolean;
  onDate: (date: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const running = useRef(false);
  const [today,setToday]=useState(chinaDate);
  useEffect(()=>{const update=()=>setToday(chinaDate());const timer=setInterval(update,30000);window.addEventListener('focus',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update);};},[]);
  const overdue = isTaskOverdue(task,today);
  async function changeDate(date: string) {
    if (running.current || !isChatDate(date) || date === task.date) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await onDate(date);
    } catch (e) {
      setError(e instanceof Error ? e.message : "改期未保存，请重试。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="followup-task-date" aria-busy={busy}>
      <div className="flex items-center justify-end gap-1">
        <time
          className={overdue ? "text-danger-600" : "text-gray-500"}
          dateTime={task.date}
        >
          {task.date || "待安排日期"}
        </time>
        <Input
          type="date"
          appearance="date-icon"
          aria-label={"改期：" + task.content}
          className="followup-date-icon"
          value={task.date}
          disabled={busy}
          onChange={(e) => {
            void changeDate(e.target.value);
          }}
        />
      </div>
      {overdue && showOverdue && (
        <span className="text-danger-600">
          逾期{" "}
          {Math.floor(
            (Date.parse(chinaDate()) - Date.parse(task.date)) / 86400000,
          )}{" "}
          天
        </span>
      )}
      {error && (
        <span role="alert" className="text-danger-600">
          {error}
        </span>
      )}
    </div>
  );
}

export default function FollowupCustomerPanel({
  onDeleteTask,
  contact,
  onClose,
  onEdit,
  onImport,
  onImportAudio,
  onWrite,
  onComplete,
  completingId,
  completion,
  onSchedule,
  onAnalyze,
  onSave,
  analyzing,
  evidenceRecordId,
  activeTab = "followup",
  onTabChange,
  profileContent,
  policyContent,
  feedback,
  followupStatusControl,
  closeDisabled,
  onOpenAiSettings,
  onHistoryEdit,
  onHistoryDelete,
  analysisRevision,
  analysisPolicyEvidence = [],
  hasAnalysisInputs,
}: {
  analysisRevision?: string;
  analysisPolicyEvidence?: PolicyEvidence[];
  hasAnalysisInputs?: boolean;
  onOpenAiSettings?:()=>void;
  onHistoryEdit?:(record:ProgressRecord)=>void;
  onHistoryDelete?:(record:ProgressRecord)=>void;
  followupStatusControl?:React.ReactNode;
  closeDisabled?:boolean;
  contact: Contact;
  onDeleteTask?:DeleteTask;
  onClose: () => void;
  onEdit: () => void;
  onImport: () => void;
  onImportAudio?: () => void;
  onWrite: () => void;
  onComplete: (task: ProgressRecord) => void;
  completingId?: string;
  completion?: React.ReactNode;
  onSchedule: (text: string, source?: string) => void;
  onAnalyze: () => Promise<void>;
  onSave: BundleSave;
  analyzing: boolean;
  evidenceRecordId?: string;
  activeTab?: "followup" | "profile" | "policies";
  onTabChange?: (tab: "followup" | "profile" | "policies") => void;
  profileContent?: React.ReactNode;
  policyContent?: React.ReactNode;
  feedback?: React.ReactNode;
}) {
  const [original,setOriginal]=useState<ProgressRecord|null>(null);
  const [editingTask,setEditingTask]=useState<ProgressRecord|null>(null);
  const [info, setInfo] = useState(false),
    [basis, setBasis] = useState(false),
    [all, setAll] = useState(Boolean(evidenceRecordId)),
    [error, setError] = useState("");
  const [ignoredLocal, setIgnoredLocal] = useState<string[]>(() =>
    readIgnoredTodos(contact.id),
  );
  const stageScroll = useRef<HTMLDivElement>(null);
  const dialogBody = useRef<HTMLDivElement>(null);
  const a = contact.followupAnalysis,
    stale = !a || a.revision !== (analysisRevision ?? revision(contact)),
    history = notes(contact),
    pending = tasks(contact),
    stageIndex = stale ? -1 : STAGES.findIndex((s) => s === a?.stage),
    currentStage = stale && a ? "阶段待更新" : stageIndex >= 0 ? STAGES[stageIndex] : a?.stage || "阶段待确认",
    nextStage =
      stageIndex >= 0 && stageIndex < STAGES.length - 1
        ? STAGES[stageIndex + 1]
        : stageIndex === STAGES.length - 1
          ? "已完成"
          : "待确认",
    existingAction = pending.find(t => t.content === a?.nextAction),
    ignored = ignoredLocal,
    todos = (a?.todos || []).filter(
      (t) => t.content.trim() && !isIgnoredTodo(t.content, ignored),
    ),
    scheduledTodo = (content: string) =>
      pending.some((t) => t.content === content);
  const dateByRecord = new Map((contact.progressHistory || []).map(r => [r.id, r.date]));
  const datedEvidence = [...(a?.evidence ?? [])].map(e => ({...e, date:dateByRecord.get(e.recordId) || ""}))
    .sort((l,r) => r.date.localeCompare(l.date));
  const currentPolicies = a && !stale ? analysisPolicyEvidence : [];
  const roles = {applicant:"投保人",insured:"被保人",both:"投保人及被保人",linked:"已关联，角色待核对"} as const;
  function ignoreTodo(content: string) {
    setIgnoredLocal(ignoreTodoFor(contact.id, content));
  }
  useEffect(() => {
    if (!evidenceRecordId) return;
    setAll(true);
    const timer = setTimeout(
      () =>
        document
          .getElementById("history-" + evidenceRecordId)
          ?.scrollIntoView({ block: "center" }),
      0,
    );
    return () => clearTimeout(timer);
  }, [evidenceRecordId, contact.id]);
  useEffect(() => {
    const host = stageScroll.current;
    const current = host?.querySelector<HTMLElement>('[aria-current="step"]');
    if (host && current && host.scrollWidth > host.clientWidth) {
      host.scrollLeft =
        current.offsetLeft -
        host.offsetLeft -
        (host.clientWidth - current.offsetWidth) / 2;
    }
  }, [stageIndex, activeTab]);
  useEffect(() => {
    dialogBody.current?.scrollTo({ top: 0 });
  }, [activeTab]);
  return (
    <WorkspaceDialog
      title={contact.remarkName || contact.nickname}
      accessibleTitle={
        (contact.remarkName || contact.nickname) +
        (onTabChange ? "的客户详情" : "的跟进面板")
      }
      headerContent={
        onTabChange ? (
          <div className="customer-detail-head">
            <div className="customer-detail-id">
              <FollowupAvatar contact={contact} />
              <h2 title={contact.remarkName || contact.nickname}>
                {contact.remarkName || contact.nickname}
              </h2>
            </div>
            {activeTab === "followup" && followupStatusControl ? followupStatusControl : (
              <span className="customer-followup-status" data-active={contact.followUpStatus === "following"}>
                {contact.followUpStatus === "following" ? "跟进中" : "暂未跟进"}
              </span>
            )}
            <div
              className="customer-detail-tabs"
              role="tablist"
              aria-label="客户详情视图"
            >
              {[
                ["followup", "跟进"],
                ["profile", "资料"],
                ["policies", "保单"],
              ].map(([key, label]) => (
                <Button
                  key={key}
                  role="tab"
                  variant="plain"
                  aria-selected={activeTab === key}
                  onClick={() =>
                    onTabChange(key as "followup" | "profile" | "policies")
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="followup-customer-basics">
            <div className="flex items-center gap-3">
              <FollowupAvatar contact={contact} />
              <div className="min-w-0">
                <h2 className="text-base font-semibold mb-1">
                  {contact.remarkName || contact.nickname}
                </h2>
                <div className="followup-basic-fields">
                  <span>
                    <small>电话</small>
                    <strong>{String(contact.phoneNumber || "待补充")}</strong>
                  </span>
                  <span>
                    <small>生日</small>
                    <strong>{contact.birthday || "待补充"}</strong>
                  </span>
                  <span>
                    <small>上次沟通</small>
                    <strong>{lastEffective(contact) || "暂无记录"}</strong>
                  </span>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="plain"
                className="flex items-center gap-1 whitespace-nowrap text-xs"
                onClick={() => setInfo(!info)}
              >
                {info ? "收起资料" : "更多资料"}
                {info ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </Button>
              <Button size="sm" onClick={onEdit}>
                编辑资料
              </Button>
            </div>
          </div>
        )
      }
      size="followup"
      className={onTabChange ? "followup-detail-dialog customer-case" : "followup-detail-dialog"}
      bodyClassName="min-h-0 overflow-y-auto p-0"
      bodyRef={dialogBody}
      mobileFullscreen
      mobileBack
      manageMobileHistory={!onTabChange}
      onClose={onClose}
      closeDisabled={closeDisabled}
    >
      {activeTab === "profile" ? (
        <div className="case-profile">
          <h3>基本信息</h3>
          {profileContent}
        </div>
      ) : activeTab === "policies" ? (
        <div className="customer-policy-view">{policyContent}</div>
      ) : (
        <>
          {feedback}
          {info && (
            <div className="followup-expanded-info">
              <div>
                <small>微信备注</small>
                <p>{contact.remarkInfo || "待补充"}</p>
              </div>
              <div>
                <small>标签</small>
                <div className="flex flex-wrap gap-1">
                  {contact.tags.map((tag) => (
                    <Tag key={tag}>{tag}</Tag>
                  ))}
                </div>
              </div>
              <div>
                <small>关联保单</small>
                <p>{contact.policies?.length || 0} 份</p>
                <Button variant="plain" onClick={onEdit}>
                  查看客户资料与保单
                </Button>
              </div>
            </div>
          )}
          <div className="followup-stage-mobile" aria-label="AI 建议的客户跟进阶段">
            <div>
              <small>AI 建议阶段</small>
              <strong>{currentStage}</strong>
            </div>
            <div>
              <small>下一阶段</small>
              <strong>{nextStage}</strong>
            </div>
          </div>
          <div className="followup-stage-track">
            <small>AI 建议阶段</small>
            <div
              ref={stageScroll}
              className="followup-stage-scroll"
              tabIndex={0}
            >
              <ol className="followup-stage-sequence" aria-label="AI 建议的客户跟进阶段">
                {STAGES.map((stage, i) => (
                  <React.Fragment key={stage}>
                    <li
                      className="followup-stage-node"
                      data-active={i === stageIndex}
                      data-passed={stageIndex >= 0 && i < stageIndex}
                      aria-current={i === stageIndex ? "step" : undefined}
                    >
                      <span
                        className="followup-stage-marker"
                        aria-hidden="true"
                      >
                        {i < stageIndex && <Check size={8} strokeWidth={2.5} />}
                      </span>
                      <span>{stage}</span>
                    </li>
                    {i < STAGES.length - 1 && (
                      <li
                        className="followup-stage-connector"
                        aria-hidden="true"
                      />
                    )}
                  </React.Fragment>
                ))}
              </ol>
            </div>
            {stageIndex < 0 && <small>{currentStage}</small>}
          </div>
          <div className="followup-detail-grid">
            <aside className="followup-judgment">
              <section className="followup-ai-card">
                <div className="followup-ai-glow" aria-hidden="true">
                  <span className="followup-ai-glow-cyan" />
                  <span className="followup-ai-glow-blue" />
                  <span className="followup-ai-glow-magenta" />
                  <span className="followup-ai-glow-purple" />
                </div>
                <div className="followup-ai-heading">
                  <span>
                    <Sparkles size={14} />
                    AI 分析
                  </span>
                  <div className="flex items-center gap-2">
                    <small>
                      {a
                        ? stale
                          ? "依据已变，待更新"
                          : new Date(a.generatedAt).toLocaleString(
                              "zh-CN",
                              {
                                month: "numeric", day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                        : "尚未分析"}
                    </small>
                    <Button
                      size="sm"
                      variant={stale ? "primary" : "secondary"}
                      disabled={analyzing || !(hasAnalysisInputs ?? Boolean(history.length))}
                      onClick={async () => {
                        setError("");
                        try {
                          await onAnalyze();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : "分析失败");
                        }
                      }}
                    >
                      {analyzing ? "更新中…" : a ? "更新分析" : "生成分析"}
                    </Button>
                  </div>
                </div>
                <div className="followup-ai-judgment">
                  <small>{a && stale ? "历史判断" : "当前判断"}</small>
                  <h3>{a?.blocker || "记录沟通后分析当前卡点"}</h3>
                  {a?.explanation && (
                    <ExpandableText text={a.explanation} lines={4} />
                  )}
                </div>
                <div className="followup-ai-action">
                  <small>{a && stale ? "上次建议" : "建议行动"}</small>
                  <p>{a?.nextAction || "先导入聊天或记录沟通。"}</p>
                  {a?.script && (
                    <div className="followup-script">
                      <div className="case-script-head">
                        <small>参考话术</small>
                        <IconButton
                          disabled={stale}
                          aria-label="复制参考话术"
                          title="复制参考话术"
                          onClick={async () => {
                            try {
                              await copyText(a.script);
                              notify("参考话术已复制");
                            } catch {
                              notify("复制失败，请选中话术手动复制。");
                            }
                          }}
                        >
                          <Copy size={13} />
                        </IconButton>
                      </div>
                      <ExpandableText text={a.script} lines={5} />
                    </div>
                  )}
                </div>
                {todos.length > 0 && (
                  <div className="followup-ai-todos">
                    <small>{stale ? "上次建议待办" : "AI 建议待办"}</small>
                    <ul>
                      {todos.map((t) => (
                        <li key={t.content}>
                          <div className="followup-ai-todo-copy">
                            <p>{t.content}</p>
                            {t.dueDate && (
                              <span className="followup-ai-todo-date">
                                {t.dueDate}
                              </span>
                            )}
                          </div>
                          <div className="followup-ai-todo-actions">
                            <Button
                              variant="text"
                              size="sm"
                              disabled={stale}
                              onClick={() =>
                                onSchedule(t.content, t.evidence[0]?.recordId)
                              }
                            >
                              {scheduledTodo(t.content) ? "查看已安排" : "创建待办"}
                            </Button>
                            <Button
                              variant="text"
                              size="sm"
                              disabled={stale}
                              onClick={() => ignoreTodo(t.content)}
                            >
                              忽略
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {a && (datedEvidence.length > 0 || currentPolicies.length > 0) && (
                  <div className="followup-ai-evidence">
                    <Button
                      variant="text"
                      onClick={() => setBasis(!basis)}
                      aria-expanded={basis}
                    >
                      判断依据
                      {basis ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </Button>
                    {basis &&
                      datedEvidence.map((e, i) => (
                        <div key={i}>
                          {e.date && <time className="text-xs text-gray-500" dateTime={e.date}>{e.date} · 跟进记录</time>}
                          <blockquote>
                            <ExpandableText text={e.quote} />
                          </blockquote>
                          <Button
                            variant="text"
                            onClick={() => {
                              setAll(true);
                              setTimeout(
                                () =>
                                  document
                                    .getElementById("history-" + e.recordId)
                                    ?.scrollIntoView({
                                      block: "center",
                                      behavior: "smooth",
                                    }),
                                0,
                              );
                            }}
                          >
                            查看对应跟进记录
                          </Button>
                        </div>
                      ))}
                    {basis && currentPolicies.length > 0 && (
                      <div>
                        <small>纳入分析的关联保单</small>
                        <ul className="space-y-1 text-xs text-gray-600">
                          {currentPolicies.map(p => (
                            <li key={p.id}>{p.productName} · {roles[p.relationship]} · {p.status}
                              {p.effectiveDate && (" · 生效日 " + p.effectiveDate)}
                              {p.expiryDate && (" · 到期日 " + p.expiryDate)}
                              {p.capturedAt && (" · 资料截至 " + p.capturedAt)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </section>
              {error && (
                <p role="alert" className="text-sm text-danger-600">
                  {error}
                </p>
              )}
              <section className="followup-customer-tasks">
                  <div className="flex items-center justify-between gap-2">
                    <h3>{pending.length ? "已有待办" : "待办"}</h3>
                    <Button variant="text" className="inline-flex items-center gap-1"
                      onClick={() => onSchedule("", (!stale && a?.evidence[0]?.recordId) || history[0]?.id)}>
                      <Plus size={14} />自定义待办
                    </Button>
                  </div>
                  {completion}
                  {pending.map((task) => (
                    <div
                      id={"pending-" + task.id}
                      key={task.id}
                      className="followup-customer-task"
                    >
                      <label>
                        <input
                          type="checkbox"
                          checked={false}
                          disabled={completingId === task.id}
                          onChange={() => onComplete(task)}
                          aria-label={"完成待办：" + task.content}
                        />
                        <span>{task.content}</span>
                      </label>
                      <div className="followup-task-actions"><FollowupTaskDate
                        task={task}
                    showOverdue={false}
                        onDate={(date) =>
                          onSave(contact.id, {
                            writes: [
                              { record: { ...task, date }, expected: task },
                            ],
                          }).then(() => {})
                        }
                      />
                      <IconButton
                        className="followup-task-edit"
                        aria-label={"编辑待办：" + task.content}
                        title="编辑待办"
                        onClick={() => setEditingTask(task)}
                      >
                        <Pencil size={16} />
                      </IconButton>
                      {onDeleteTask&&<FollowupTaskDelete contactId={contact.id} task={task} onDelete={onDeleteTask}/>}</div>
                    </div>
                  ))}
              </section>
            </aside>
            <section className="followup-history">
              <div className="followup-history-heading">
                <h3>跟进记录</h3>
                <div className="case-import-actions">
                  {onImportAudio && (
                    <Button size="sm" onClick={onImportAudio}>
                      <Mic size={15} aria-hidden />导入录音
                    </Button>
                  )}
                  <Button size="sm" onClick={onImport}>
                    <MessagesSquare size={15} aria-hidden />导入聊天
                  </Button>
                  <Button size="sm" onClick={onWrite}>
                    <Plus size={15} />写跟进
                  </Button>
                </div>
              </div>
              {!history.length && (
                <p className="text-sm text-gray-500 py-6">暂无跟进记录</p>
              )}
              {groupHistoryYears(all ? history : history.slice(0,8)).map(group=><section className="followup-history-year" key={group.year}><h4>{group.year}</h4>{group.records.map((record) => (
                <article
                  id={"history-" + record.id}
                  key={record.id}
                  className="followup-history-row"
                  data-highlight={record.id === evidenceRecordId}
                  data-latest={record.id===history[0]?.id}
                >
                  <span className="followup-history-mark" aria-hidden="true" />
                  <div>
                    <div className="case-event-meta">
                      <time dateTime={record.date}>{record.date}</time>
                      {channelLabel(record) && (
                        <div className="followup-history-channel"><Tag>{channelLabel(record)}</Tag></div>
                      )}
                      {onHistoryEdit && onHistoryDelete && (
                        <div className="followup-record-actions">
                          <IconButton aria-label={"编辑跟进记录：" + record.content} title="编辑记录" onClick={() => onHistoryEdit(record)}><Pencil size={14} /></IconButton>
                          <IconButton aria-label={"删除跟进记录：" + record.content} title="删除记录" onClick={() => onHistoryDelete(record)}><Trash2 size={14} /></IconButton>
                        </div>
                      )}
                    </div>
                    <div className="followup-history-copy"><ExpandableText text={record.content} /></div>
                    {record.chat?.transcript&&<Button size="sm" variant="text" onClick={()=>setOriginal(record)}>{record.chat.source==='audio'?'查看录音原文':'查看原话'}</Button>}
                  </div>
                </article>
              ))}</section>)}
              {history.length > 8 && !all && (
                <Button variant="text" onClick={() => setAll(true)}>
                  查看全部 {history.length} 条记录
                </Button>
              )}
            </section>
          </div>
          {a?.nextAction && (a.evidence?.length > 0 || Boolean(existingAction)) && (
            <WorkspaceDialogFooter className="case-footer">
              <Button
                variant="primary"
                disabled={stale && !existingAction}
                onClick={() => {
                  if (existingAction) {
                    document.getElementById("pending-" + existingAction.id)
                      ?.scrollIntoView({ block: "center", behavior: "smooth" });
                  } else {
                    onSchedule(a.nextAction, a.evidence[0]?.recordId);
                  }
                }}
              >
                <CalendarDays size={15} />
                {existingAction ? "查看已安排" : "安排跟进"}
              </Button>
            </WorkspaceDialogFooter>
          )}
        </>
      )}
      {original&&<FollowupOriginalDialog record={original} onClose={()=>setOriginal(null)}/>}
      {editingTask&&<FollowupScheduleDialog contact={contact} text={editingTask.content} task={editingTask} onSave={onSave} onClose={()=>setEditingTask(null)}/>}
    </WorkspaceDialog>
  );
}
