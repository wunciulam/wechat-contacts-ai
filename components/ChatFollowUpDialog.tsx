import React, { useState, useEffect, useRef } from "react";
import { ImagePlus, ArrowUp, ArrowDown, X, Pencil } from "lucide-react";
import type { Contact, ChatMessage } from "../types";
import {
  groupMessages,
  mergeMessages,
  dailyDraft,
  importRecords,
  notes,
  revision,
} from "../services/followupDomain";
import { summarizeDays } from "../services/followupAiClient";
import type { FollowupWrite } from "../services/followupMutation";
import { recognizeChatImage } from "../services/chatVisionClient";
import {mergeVisionPages} from "../services/chatVision";
import { chinaDate, isChatDate } from "../services/chatAnalysis";
import {
  assignChatDate,
  inferChatTimeline,
  shiftChatDateGroups,
} from "../services/chatTimeline";
import WorkspaceDialog, { DialogBodyHost, WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button, { IconButton } from "./ui/Button";
import Checkbox from "./ui/Checkbox";
import Input, { Textarea } from "./ui/Input";
import Select from "./ui/Select";
import Field from "./ui/Field";
import ChatScreenshotViewer from "./ChatScreenshotViewer";
import useChatMarquee from "./useChatMarquee";
import {summarySelection} from "../services/chatSelection";
import {appendChatImages,MAX_CHAT_IMAGES} from "../services/chatImageBatch";
function Screenshot({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img src={url} alt={file.name} /> : null;
}
export default function ChatFollowUpDialog({
  contacts,
  initialContactId,
  onSave,
  onClose,
  onOpenAiSettings,
  embedded,
}: {
  onOpenAiSettings?:()=>void;
  contacts: Contact[];
  initialContactId?: string;
  onSave: (id: string, writes: FollowupWrite[]) => Promise<void>;
  onClose: () => void;
  embedded?: boolean;
}) {
  const [contactId, setContactId] = useState(initialContactId || ""),
    contact = contacts.find((c) => c.id === contactId);
  const [files, setFiles] = useState<File[]>([]),
    [messages, setMessages] = useState<ChatMessage[]>([]),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    [step, setStep] = useState<"review" | "summary">("review");
  const [summaries, setSummaries] = useState<Record<string, string>>({}),
    [editing, setEditing] = useState<string | null>(null),
    [activeFile, setActiveFile] = useState(0),
    [zoomFile,setZoomFile]=useState<File|null>(null);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [fileNotice, setFileNotice] = useState(""),
    [progress, setProgress] = useState(""),
    [confirmClose, setConfirmClose] = useState(false),
    [manualOption, setManualOption] = useState(false);
  const upload = useRef<HTMLInputElement>(null),
    operation = useRef<AbortController | null>(null),
    busyRef = useRef(false),
    summaryRevision = useRef("");
  const visionCache=useRef(new Map<File,ChatMessage[]>()),messageRef=useRef(messages),selectionRef=useRef(selected);
  messageRef.current=messages;selectionRef.current=selected;
  const [fileErrors,setFileErrors]=useState(new Map<File,string>());const errorsRef=useRef(fileErrors);errorsRef.current=fileErrors;
  useEffect(() => () => operation.current?.abort(), []);
  const {picked,ready,skipped}=summarySelection(messages,selected);
  const invalid=!ready.length;
  const reviewRef=useRef<HTMLElement|null>(null);
  const marquee=useChatMarquee(reviewRef,selected,setSelected,()=>setSummaries({}),step==='review'&&!busy&&!confirmClose);
  const grouped=groupMessages(messages),days=groupMessages(ready),
    dirty = files.length > 0 || messages.length > 0;
  const allMerged = days.flatMap(([date, rows]) =>
    mergeMessages(
      notes(contact || ({ progressHistory: [] } as Contact)).find(
        (r) => r.date === date && r.chat?.messages,
      )?.chat?.messages || [],
      rows,
    ),
  );
  function close() {
    if (busy === "save") return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }
  function patch(id: string, change: Partial<ChatMessage>) {
    setMessages((rows) =>
      rows.map((m) => (m.id === id ? { ...m, ...change } : m)),
    );
    setSummaries({});
  }
  function toggle(id: string) {
    setSelected((v) => {
      const n = new Set(v);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
    setSummaries({});
  }
  function changeGroupDate(date: string, next: string, rows: ChatMessage[]) {
    if (!isChatDate(next) || next === date) return;
    setMessages((current) =>
      date
        ? shiftChatDateGroups(current, date, next)
        : assignChatDate(current, new Set(rows.map((m) => m.id)), next),
    );
    setSummaries({});
  }
  async function recognize(incoming:File[],only?:File){
    if(busyRef.current)return;busyRef.current=true;setBusy('ocr');setError('');
    const ctl=new AbortController();operation.current=ctl;const failed=new Map<File,string>(errorsRef.current);
    try{
      const queue=incoming.map((file,index)=>({file,index})).filter(({file})=>!visionCache.current.has(file)&&(!only||file===only));
      let cursor=0,finished=0;
      async function worker(){
        while(cursor<queue.length){
          const item=queue[cursor++];
          if(!item)break;
          const {file,index}=item;
          try{
            const rows=await recognizeChatImage(file,p=>setProgress(`已完成 ${finished} / ${incoming.length} 张；第 ${index+1} 张：${p}`),ctl.signal);
            visionCache.current.set(file,rows);failed.delete(file);
          }catch(e){
            if(ctl.signal.aborted)return;
            failed.set(file,e instanceof Error?e.message:'这张截图识别失败，请重试。');
          }finally{finished++;setProgress(`已完成 ${finished} / ${incoming.length} 张`);}
        }
      }
      await Promise.all(Array.from({length:Math.min(3,queue.length)},()=>worker()));
      ctl.signal.throwIfAborted();
      const previous=new Map(messageRef.current.map(m=>[m.id,m]));
      const rows=inferChatTimeline(mergeVisionPages(incoming.map((file,source)=>(visionCache.current.get(file)||[]).map(m=>({...(previous.get(m.id)||m),source})))),chinaDate());
      setMessages(rows);setSelected(new Set(rows.filter(m=>!previous.has(m.id)||selectionRef.current.has(m.id)).map(m=>m.id)));setSummaries({});setManualOption(false);
      const visibleErrors=new Map([...failed].filter(([file])=>incoming.includes(file)));setFileErrors(visibleErrors);
      if(visibleErrors.size)setError(`${visibleErrors.size} 张截图识别失败，可在截图旁重试。已识别的内容已保留。`);
    }finally{busyRef.current=false;setBusy('');setProgress('');}
  }
  function addFiles(list: File[]) {
    const valid = list.filter(
      (f) =>
        /^image\/(png|jpeg|webp|bmp|gif)$/.test(f.type) &&
        f.size <= 30 * 1024 * 1024,
    );
    const batch=appendChatImages(files,valid);
    const next=batch.files;
    setFiles(next);
    const messages=[];
    if (valid.length !== list.length) messages.push("请选择30MB以内的图片。");
    if(batch.rejected)messages.push(`一次最多 ${MAX_CHAT_IMAGES} 张截图，${batch.rejected} 张未添加。`);
    setFileNotice(messages.join(" "));
    if (next.length) void recognize(next);
  }
  function pasteImages(event: React.ClipboardEvent<HTMLDialogElement>) {
    if (busyRef.current) return;
    const items = event.clipboardData
      ? (Array.from(event.clipboardData.items) as DataTransferItem[])
      : [];
    const pasted = items
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    if (!pasted.length) return;
    event.preventDefault();
    addFiles(pasted);
  }
  function manual() {
    summaryRevision.current = contact ? revision(contact) : "";
    setSummaries(
      Object.fromEntries(
        groupMessages(allMerged).map(([d, rows]) => [d, dailyDraft(rows)]),
      ),
    );
    setStep("summary");
    setError("");
  }
  async function generate() {
    if (!contact || invalid || !picked.length || busyRef.current) return;
    if (Object.keys(summaries).length) {
      setStep("summary");
      return;
    }
    busyRef.current = true;
    setBusy("summary");
    setError("");
    const ctl = new AbortController();
    operation.current = ctl;
    summaryRevision.current = revision(contact);
    try {
      setSummaries(await summarizeDays(allMerged, ctl.signal));
      setStep("summary");
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败，请重试。");
      setManualOption(true);
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  }
  async function save() {
    if (!contact || busyRef.current) return;
    try {
      if (summaryRevision.current !== revision(contact))
        throw Error("梗概生成后记录有变化，请返回重新生成。");
      const writes = importRecords(contact, ready, summaries);
      if (!writes.length) {
        setError("这些消息已归档，没有新增内容。");
        return;
      }
      if (writes.some((w) => !w.record.content.trim()))
        throw Error("请填写每日梗概。");
      busyRef.current = true;
      setBusy("save");
      setError("");
      await onSave(contact.id, writes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，草稿已保留。");
    } finally {
      busyRef.current = false;
      setBusy("");
    }
  }
  const reviewMessage = (m: ChatMessage) => (
    <div
      key={m.id}
      data-chat-message={m.id}
      className={
        "chat-message " + (m.speaker === "self" ? "chat-message-self" : "")
      }
    >
      <Checkbox
        aria-label={"保留消息：" + m.text}
        checked={selected.has(m.id)}
        onChange={() => toggle(m.id)}
        disabled={!!busy}
      />
      <div className="chat-message-content">
        <div
          className={
            "chat-bubble " + (!selected.has(m.id) ? "chat-unselected" : "")
          }
        >
          {editing === m.id ? (
            <div className="space-y-2" data-chat-editor>
              <Select
                aria-label="说话人"
                value={m.speaker}
                onValueChange={(v) =>
                  patch(m.id, { speaker: v as ChatMessage["speaker"] })
                }
              >
                <option value="customer">客户</option>
                <option value="self">我</option>
                <option value="unknown">待核对</option>
              </Select>
              <Textarea
                aria-label="消息原文"
                rows={2}
                value={m.text}
                onChange={(e) => patch(m.id, { text: e.target.value })}
              />
              <Button size="sm" onClick={() => {patch(m.id,{reviewRequired:false});setEditing(null);}}>
                完成核对
              </Button>
            </div>
          ) : (
            <Button
              variant="plain"
              className="text-left whitespace-pre-wrap"
              data-message-bubble
              aria-label={"编辑消息：" + m.text}
              onClick={() => setEditing(m.id)}
            >
              {m.text}
            </Button>
          )}
        </div>
        <div className="chat-message-meta">
          {m.reviewRequired&&<span className="text-amber-700">原文待核对</span>}
          {!m.date&&m.dateLabel&&<span>{m.dateLabel}</span>}
          <span>
            {m.speaker === "self"
              ? "我"
              : m.speaker === "customer"
                ? "客户"
                : "说话人待核对"}
          </span>
          <time>{m.time || "时间未知"}</time>
          {m.speaker === "unknown" && <Pencil size={12} />}
        </div>
      </div>
    </div>
  );
  const body = (
    <>      <fieldset disabled={!!busy || confirmClose} className="min-w-0">
        {!initialContactId && (
          <div className="px-5 pt-4">
            <Field label="客户">
              <Select
                searchable
                placeholder="选择客户"
                value={contactId}
                onValueChange={(id) => {
                  setContactId(id);
                  setSummaries({});
                }}
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.remarkName || c.nickname}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <div
          className={
            "chat-import-grid " +
            (step === "summary" ? "chat-summary-grid" : "")
          }
        >
          <aside className="chat-sources">
            {step === "review" ? (
              <>
                <div className="import-source-heading text-xs text-gray-500">
                  <span>原始截图</span>
                  <span className="import-source-count">{files.length} / {MAX_CHAT_IMAGES} 张</span>
                  <Button
                    variant={files.length ? "secondary" : "primary"}
                    className="import-source-add-mobile"
                    onClick={() => upload.current?.click()}
                  >
                    <ImagePlus size={16} />
                    添加截图
                  </Button>
                </div>
                <input
                  ref={upload}
                  type="file"
                  multiple
                  accept="image/*"
                  aria-label="聊天截图文件"
                  className="hidden"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files || []));
                    e.target.value = "";
                  }}
                />
                {files.map((file, i) => (
                  <div key={file.name + i} className="chat-source-file">
                    <Button
                      variant="plain"
                      aria-label={"查看截图 " + file.name}
                      onClick={() => {setActiveFile(i);setZoomFile(file);}}
                      className={activeFile === i ? "chat-source-active" : ""}
                    >
                      <Screenshot file={file} />
                      <span className="block truncate text-xs">
                        {file.name}
                      </span>
                    </Button>
                    <div className="flex gap-1">
                      <IconButton
                        aria-label={"上移第" + (i + 1) + "张"}
                        disabled={!i}
                        onClick={() => {
                          const next = [...files];
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          setFiles(next);
                          void recognize(next);
                        }}
                      >
                        <ArrowUp size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={"下移第" + (i + 1) + "张"}
                        disabled={i === files.length - 1}
                        onClick={() => {
                          const next = [...files];
                          [next[i + 1], next[i]] = [next[i], next[i + 1]];
                          setFiles(next);
                          void recognize(next);
                        }}
                      >
                        <ArrowDown size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={"移除第" + (i + 1) + "张"}
                        onClick={() => {
                          const remaining = files.filter((_, x) => x !== i);
                          setFiles(remaining);
                          setActiveFile(0);
                          visionCache.current.delete(file);
                          if (remaining.length) void recognize(remaining);
                          else {setMessages([]);setSelected(new Set());setSummaries({});}
                        }}
                      >
                        <X size={14} />
                      </IconButton>
                    </div>
                    {fileErrors.has(file)&&<div className="mt-2 text-xs"><p role="alert" className="text-danger-600">{fileErrors.get(file)}</p><Button variant="text" onClick={()=>void recognize(files,file)}>重试这张</Button></div>}
                  </div>
                ))}
                <Button
                  className="import-source-add-desktop"
                  onClick={() => upload.current?.click()}
                >
                  <ImagePlus size={16} />
                  添加截图
                </Button>
                {files.length > 0 && (
                  <Button className="chat-reimport-action" onClick={() => {if(messages.length&&!window.confirm("重新识别会替换已校对内容，继续？"))return;visionCache.current.clear();void recognize(files);}}>重新识别</Button>
                )}
              </>
            ) : (
              <>
                <h3 className="text-sm font-semibold">所选原话</h3>
                {groupMessages(allMerged).map(([d, rows]) => (
                  <section key={d} className="space-y-3">
                    <h4 className="text-xs text-gray-500">{d}</h4>
                    {rows.map((m, i) => (
                      <div key={m.id + "-" + i} className="chat-source-quote">
                        <div className="flex items-center gap-2">
                          <strong>
                            {m.speaker === "self" ? "我" : "客户"}
                          </strong>
                          <time>{m.time}</time>
                        </div>
                        <p>{m.text}</p>
                      </div>
                    ))}
                  </section>
                ))}
              </>
            )}
          </aside>
          <section className="chat-review" ref={reviewRef} data-marquee-active={Boolean(marquee.rect)} {...marquee.handlers}>
          {marquee.rect&&<div className="chat-selection-box" aria-hidden="true" style={{left:marquee.rect.left,top:marquee.rect.top,width:marquee.rect.right-marquee.rect.left,height:marquee.rect.bottom-marquee.rect.top}}/>}
            {step === "review" ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="chat-select-all flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={
                        messages.length > 0 && selected.size === messages.length
                      }
                      onChange={(e) => {
                        setSelected(
                          new Set(
                            e.target.checked ? messages.map((m) => m.id) : [],
                          ),
                        );
                        setSummaries({});
                      }}
                    />
                    识别结果
                  </label>
                </div>
                {!messages.length && (
                  <div className="chat-empty">
                    添加或粘贴聊天截图
                  </div>
                )}
                {grouped.map(([d, rows]) => {
                  const inferred =
                    Boolean(d) && rows.every((message) => message.dateInferred);
                  return (
                    <section
                      key={d || "unknown"}
                      className={!d ? "chat-date-unknown" : "chat-day"}
                      data-chat-day-date={d}
                    >
                      <div className="chat-day-heading">
                        <div className="chat-day-date">
                          <time dateTime={d || undefined}>
                            {d || "日期待确认"}
                          </time>
                          {inferred && (
                            <span className="chat-date-inferred">日期推断</span>
                          )}
                          <Input
                            type="date"
                            appearance="date-icon"
                            aria-label={
                              d ? `修改 ${d} 的日期` : "补充消息日期"
                            }
                            title={
                              d
                                ? "修改后，后面的日期按原间隔顺延"
                                : undefined
                            }
                            value={d}
                            onChange={(e) =>
                              changeGroupDate(d, e.target.value, rows)
                            }
                          />
                        </div>
                      </div>
                      {rows.map(reviewMessage)}
                    </section>
                  );
                })}
              </>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-semibold">每日梗概</h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          "重新生成将替换当前编辑的梗概，是否继续？",
                        )
                      ) {
                        setSummaries({});
                        setStep("review");
                      }
                    }}
                  >
                    重新生成
                  </Button>
                </div>
                {days.map(([d]) => (
                  <div key={d} className="space-y-2">
                    <div className="flex justify-between">
                      <label
                        htmlFor={"summary-" + d}
                        className="text-sm font-medium"
                      >
                        {d}
                      </label>
                      <span className="text-xs text-gray-500">
                        {allMerged.filter((m) => m.date === d).length} 条聊天
                      </span>
                    </div>
                    <Textarea
                      id={"summary-" + d}
                      aria-label={d + "每日梗概"}
                      rows={4}
                      value={summaries[d] || ""}
                      onChange={(e) =>
                        setSummaries((v) => ({ ...v, [d]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </>
            )}
          </section>
        </div>
      </fieldset>
      <WorkspaceDialogFooter className="followup-import-footer">
        <div className="w-full">
          {fileNotice && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {fileNotice}
            </p>
          )}
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {error}
              {onOpenAiSettings&&<Button variant="text" className="ml-2" onClick={onOpenAiSettings}>AI 设置</Button>}
            </p>
          )}
          {busy && (
            <p role="status" className="mb-2 text-sm text-gray-500">
              {busy === "ocr"
                ? progress || "正在识别…"
                : busy === "summary"
                  ? "正在按原文生成每日梗概…"
                  : "正在保存…"}
            </p>
          )}
          {confirmClose ? (
            <div className="flex items-center justify-end gap-2">
              <p className="mr-auto text-sm">要放弃这次导入吗？</p>
              <Button onClick={() => setConfirmClose(false)}>继续编辑</Button>
              <Button
                variant="primary"
                onClick={() => {
                  operation.current?.abort();
                  onClose();
                }}
              >
                放弃
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-500">
                已选 {picked.length} 条
                {days.filter(([d]) => d).length > 0
                  ? "，覆盖 " + days.filter(([d]) => d).length + " 天"
                  : ""}
                {skipped>0 && (
                  <span className="block text-amber-700">
                    {skipped} 条缺少日期或说话人，暂不处理
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                {step === "summary" ? (
                  <>
                    <Button disabled={!!busy} onClick={() => setStep("review")}>
                      返回
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!!busy || !days.length}
                      onClick={save}
                    >
                      保存 {days.length} 天梗概
                    </Button>
                  </>
                ) : (
                  <>
                    <Button disabled={!!busy} onClick={close}>
                      取消
                    </Button>
                    {manualOption && (
                      <Button
                        disabled={
                          invalid || !picked.length || !contact || !!busy
                        }
                        onClick={manual}
                      >
                        按原文整理
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      disabled={!contact || !picked.length || invalid || !!busy}
                      onClick={generate}
                    >
                      生成每日梗概
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </WorkspaceDialogFooter>
    </>
  );

  if (embedded) return (
    <>
    {zoomFile&&<ChatScreenshotViewer file={zoomFile} onClose={()=>setZoomFile(null)}/>}
      <DialogBodyHost>{body}</DialogBodyHost>
    </>
  );

  return (
    <>
    {zoomFile&&<ChatScreenshotViewer file={zoomFile} onClose={()=>setZoomFile(null)}/>}
        <WorkspaceDialog
      title={contact?.remarkName || contact?.nickname || "选择客户"}
      subtitle={step === "review" ? "导入聊天" : "每日梗概"}
      accessibleTitle="导入聊天记录"
      size="chat"
      className="chat-import-dialog"
      bodyClassName="min-h-0 overflow-y-auto p-0"
      onClose={close}
      closeDisabled={busy === "save"}
      onPaste={pasteImages}
    >
      <fieldset disabled={!!busy || confirmClose} className="min-w-0">
        {!initialContactId && (
          <div className="px-5 pt-4">
            <Field label="客户">
              <Select
                searchable
                placeholder="选择客户"
                value={contactId}
                onValueChange={(id) => {
                  setContactId(id);
                  setSummaries({});
                }}
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.remarkName || c.nickname}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <div
          className={
            "chat-import-grid " +
            (step === "summary" ? "chat-summary-grid" : "")
          }
        >
          <aside className="chat-sources">
            {step === "review" ? (
              <>
                <div className="import-source-heading text-xs text-gray-500">
                  <span>原始截图</span>
                  <span className="import-source-count">{files.length} / {MAX_CHAT_IMAGES} 张</span>
                  <Button
                    variant={files.length ? "secondary" : "primary"}
                    className="import-source-add-mobile"
                    onClick={() => upload.current?.click()}
                  >
                    <ImagePlus size={16} />
                    添加截图
                  </Button>
                </div>
                <input
                  ref={upload}
                  type="file"
                  multiple
                  accept="image/*"
                  aria-label="聊天截图文件"
                  className="hidden"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files || []));
                    e.target.value = "";
                  }}
                />
                {files.map((file, i) => (
                  <div key={file.name + i} className="chat-source-file">
                    <Button
                      variant="plain"
                      aria-label={"查看截图 " + file.name}
                      onClick={() => {setActiveFile(i);setZoomFile(file);}}
                      className={activeFile === i ? "chat-source-active" : ""}
                    >
                      <Screenshot file={file} />
                      <span className="block truncate text-xs">
                        {file.name}
                      </span>
                    </Button>
                    <div className="flex gap-1">
                      <IconButton
                        aria-label={"上移第" + (i + 1) + "张"}
                        disabled={!i}
                        onClick={() => {
                          const next = [...files];
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          setFiles(next);
                          void recognize(next);
                        }}
                      >
                        <ArrowUp size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={"下移第" + (i + 1) + "张"}
                        disabled={i === files.length - 1}
                        onClick={() => {
                          const next = [...files];
                          [next[i + 1], next[i]] = [next[i], next[i + 1]];
                          setFiles(next);
                          void recognize(next);
                        }}
                      >
                        <ArrowDown size={14} />
                      </IconButton>
                      <IconButton
                        aria-label={"移除第" + (i + 1) + "张"}
                        onClick={() => {
                          const remaining = files.filter((_, x) => x !== i);
                          setFiles(remaining);
                          setActiveFile(0);
                          visionCache.current.delete(file);
                          if (remaining.length) void recognize(remaining);
                          else {setMessages([]);setSelected(new Set());setSummaries({});}
                        }}
                      >
                        <X size={14} />
                      </IconButton>
                    </div>
                    {fileErrors.has(file)&&<div className="mt-2 text-xs"><p role="alert" className="text-danger-600">{fileErrors.get(file)}</p><Button variant="text" onClick={()=>void recognize(files,file)}>重试这张</Button></div>}
                  </div>
                ))}
                <Button
                  className="import-source-add-desktop"
                  onClick={() => upload.current?.click()}
                >
                  <ImagePlus size={16} />
                  添加截图
                </Button>
                {files.length > 0 && (
                  <Button className="chat-reimport-action" onClick={() => {if(messages.length&&!window.confirm("重新识别会替换已校对内容，继续？"))return;visionCache.current.clear();void recognize(files);}}>重新识别</Button>
                )}
              </>
            ) : (
              <>
                <h3 className="text-sm font-semibold">所选原话</h3>
                {groupMessages(allMerged).map(([d, rows]) => (
                  <section key={d} className="space-y-3">
                    <h4 className="text-xs text-gray-500">{d}</h4>
                    {rows.map((m, i) => (
                      <div key={m.id + "-" + i} className="chat-source-quote">
                        <div className="flex items-center gap-2">
                          <strong>
                            {m.speaker === "self" ? "我" : "客户"}
                          </strong>
                          <time>{m.time}</time>
                        </div>
                        <p>{m.text}</p>
                      </div>
                    ))}
                  </section>
                ))}
              </>
            )}
          </aside>
          <section className="chat-review" ref={reviewRef} data-marquee-active={Boolean(marquee.rect)} {...marquee.handlers}>
          {marquee.rect&&<div className="chat-selection-box" aria-hidden="true" style={{left:marquee.rect.left,top:marquee.rect.top,width:marquee.rect.right-marquee.rect.left,height:marquee.rect.bottom-marquee.rect.top}}/>}
            {step === "review" ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className="chat-select-all flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={
                        messages.length > 0 && selected.size === messages.length
                      }
                      onChange={(e) => {
                        setSelected(
                          new Set(
                            e.target.checked ? messages.map((m) => m.id) : [],
                          ),
                        );
                        setSummaries({});
                      }}
                    />
                    识别结果
                  </label>
                </div>
                {!messages.length && (
                  <div className="chat-empty">
                    添加或粘贴聊天截图
                  </div>
                )}
                {grouped.map(([d, rows]) => {
                  const inferred =
                    Boolean(d) && rows.every((message) => message.dateInferred);
                  return (
                    <section
                      key={d || "unknown"}
                      className={!d ? "chat-date-unknown" : "chat-day"}
                      data-chat-day-date={d}
                    >
                      <div className="chat-day-heading">
                        <div className="chat-day-date">
                          <time dateTime={d || undefined}>
                            {d || "日期待确认"}
                          </time>
                          {inferred && (
                            <span className="chat-date-inferred">日期推断</span>
                          )}
                          <Input
                            type="date"
                            appearance="date-icon"
                            aria-label={
                              d ? `修改 ${d} 的日期` : "补充消息日期"
                            }
                            title={
                              d
                                ? "修改后，后面的日期按原间隔顺延"
                                : undefined
                            }
                            value={d}
                            onChange={(e) =>
                              changeGroupDate(d, e.target.value, rows)
                            }
                          />
                        </div>
                      </div>
                      {rows.map(reviewMessage)}
                    </section>
                  );
                })}
              </>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-semibold">每日梗概</h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          "重新生成将替换当前编辑的梗概，是否继续？",
                        )
                      ) {
                        setSummaries({});
                        setStep("review");
                      }
                    }}
                  >
                    重新生成
                  </Button>
                </div>
                {days.map(([d]) => (
                  <div key={d} className="space-y-2">
                    <div className="flex justify-between">
                      <label
                        htmlFor={"summary-" + d}
                        className="text-sm font-medium"
                      >
                        {d}
                      </label>
                      <span className="text-xs text-gray-500">
                        {allMerged.filter((m) => m.date === d).length} 条聊天
                      </span>
                    </div>
                    <Textarea
                      id={"summary-" + d}
                      aria-label={d + "每日梗概"}
                      rows={4}
                      value={summaries[d] || ""}
                      onChange={(e) =>
                        setSummaries((v) => ({ ...v, [d]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </>
            )}
          </section>
        </div>
      </fieldset>
      <WorkspaceDialogFooter className="followup-import-footer">
        <div className="w-full">
          {fileNotice && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {fileNotice}
            </p>
          )}
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {error}
              {onOpenAiSettings&&<Button variant="text" className="ml-2" onClick={onOpenAiSettings}>AI 设置</Button>}
            </p>
          )}
          {busy && (
            <p role="status" className="mb-2 text-sm text-gray-500">
              {busy === "ocr"
                ? progress || "正在识别…"
                : busy === "summary"
                  ? "正在按原文生成每日梗概…"
                  : "正在保存…"}
            </p>
          )}
          {confirmClose ? (
            <div className="flex items-center justify-end gap-2">
              <p className="mr-auto text-sm">要放弃这次导入吗？</p>
              <Button onClick={() => setConfirmClose(false)}>继续编辑</Button>
              <Button
                variant="primary"
                onClick={() => {
                  operation.current?.abort();
                  onClose();
                }}
              >
                放弃
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-500">
                已选 {picked.length} 条
                {days.filter(([d]) => d).length > 0
                  ? "，覆盖 " + days.filter(([d]) => d).length + " 天"
                  : ""}
                {skipped>0 && (
                  <span className="block text-amber-700">
                    {skipped} 条缺少日期或说话人，暂不处理
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                {step === "summary" ? (
                  <>
                    <Button disabled={!!busy} onClick={() => setStep("review")}>
                      返回
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!!busy || !days.length}
                      onClick={save}
                    >
                      保存 {days.length} 天梗概
                    </Button>
                  </>
                ) : (
                  <>
                    <Button disabled={!!busy} onClick={close}>
                      取消
                    </Button>
                    {manualOption && (
                      <Button
                        disabled={
                          invalid || !picked.length || !contact || !!busy
                        }
                        onClick={manual}
                      >
                        按原文整理
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      disabled={!contact || !picked.length || invalid || !!busy}
                      onClick={generate}
                    >
                      生成每日梗概
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
    </>
  );
}
