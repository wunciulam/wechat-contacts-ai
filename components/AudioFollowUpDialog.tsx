import React, { useEffect, useRef, useState } from "react";
import { AudioLines, FileUp, RotateCcw, X } from "lucide-react";
import type { ChatMessage, Contact, ProgressRecord } from "../types";
import {
  AUDIO_ACCEPT,
  RECORDING_TYPE_HINT,
  bytesToBase64,
  decodeRecording,
  encodeRecordingSegment,
  formatRecordingDuration,
  isVideoRecording,
  isSupportedRecording,
  recordingDateFromName,
  recordingSegmentPlan,
  type DecodedRecording,
} from "../services/audioImport";
import { transcribeAudioSegment } from "../services/audioTranscriptionClient";
import { organizeAudioFollowup } from "../services/followupAiClient";
import { importRecords, revision } from "../services/followupDomain";
import { isChatDate } from "../services/chatAnalysis";
import type { FollowupWrite } from "../services/followupMutation";
import {
  AUDIO_PROFILE_FIELDS,
  AUDIO_PROFILE_LABELS,
  buildAudioProfilePatch,
  defaultAudioProfileSelection,
  type AudioProfileCandidate,
  type AudioProfileSelection,
} from "../services/audioProfile";
import WorkspaceDialog, { DialogBodyHost, WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button, { IconButton } from "./ui/Button";
import Checkbox from "./ui/Checkbox";
import Field from "./ui/Field";
import Input, { Textarea } from "./ui/Input";
import Select from "./ui/Select";
import Tag from "./ui/Tag";

type SegmentState = "pending" | "working" | "done" | "error";
type Segment = { index: number; state: SegmentState; text: string };

const initialSegments = (count: number): Segment[] =>
  Array.from({ length: count }, (_, index) => ({
    index: index + 1,
    state: "pending",
    text: "",
  }));

export default function AudioFollowUpDialog({
  contacts,
  initialContactId,
  onSave,
  onSaveProfile,
  onClose,
  onOpenAiSettings,
  embedded,
}: {
  contacts: Contact[];
  initialContactId?: string;
  onSave: (id: string, writes: FollowupWrite[]) => Promise<void>;
  onSaveProfile: (input: Contact, expected: Contact) => Promise<Contact>;
  onClose: () => void;
  onOpenAiSettings?: () => void;
  embedded?: boolean;
}) {
  const [contactId, setContactId] = useState(initialContactId || ""),
    contact = contacts.find((item) => item.id === contactId);
  const [file, setFile] = useState<File | null>(null),
    [audioUrl, setAudioUrl] = useState(""),
    [duration, setDuration] = useState(0),
    [date, setDate] = useState(""),
    [channel, setChannel] = useState<"phone" | "meeting">("phone"),
    [segments, setSegments] = useState<Segment[]>([]),
    [transcript, setTranscript] = useState(""),
    [reviewed, setReviewed] = useState(false),
    [step, setStep] = useState<"review" | "summary">("review"),
    [summary, setSummary] = useState(""),
    [profile, setProfile] = useState<AudioProfileCandidate>({}),
    [profileSelection, setProfileSelection] = useState<AudioProfileSelection>(
      () => defaultAudioProfileSelection({}),
    ),
    [busy, setBusy] = useState(""),
    [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [manualOption, setManualOption] = useState(false),
    [confirmClose, setConfirmClose] = useState(false);
  const upload = useRef<HTMLInputElement>(null),
    operation = useRef<AbortController | null>(null),
    running = useRef(false),
    segmentsRef = useRef<Segment[]>([]),
    decodedRef = useRef<{ file: File; audio: DecodedRecording } | null>(null),
    recordId = useRef(""),
    summaryRevision = useRef("");
  segmentsRef.current = segments;

  useEffect(() => {
    if (!file) {
      setAudioUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => operation.current?.abort(), []);

  const dirty = Boolean(file || transcript || summary);
  const doneCount = segments.filter((item) => item.state === "done").length;
  const allDone =
    segments.length > 0 && segments.every((item) => item.state === "done");
  const failed = segments.find((item) => item.state === "error");
  const canGenerate =
    Boolean(contact) &&
    Boolean(file) &&
    allDone &&
    isChatDate(date) &&
    Boolean(transcript.trim());
  const profileFields = AUDIO_PROFILE_FIELDS.filter(
    (field) => Boolean(profile[field]?.trim()),
  );
  const profilePatch = contact
    ? buildAudioProfilePatch(contact, profile, profileSelection)
    : null;
  const message: ChatMessage = {
    id: "audio-transcript",
    date,
    time: "",
    speaker: "unknown",
    text: transcript,
    reviewRequired: !reviewed,
  };

  function close() {
    if (busy === "save") return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }

  function resetImport(nextFile: File) {
    operation.current?.abort();
    setFile(nextFile);
    setDuration(0);
    setDate(recordingDateFromName(nextFile.name));
    setChannel("phone");
    setSegments([]);
    segmentsRef.current = [];
    setTranscript("");
    setReviewed(false);
    setStep("review");
    setSummary("");
    setProfile({});
    setProfileSelection(defaultAudioProfileSelection({}));
    setError("");
    setManualOption(false);
    recordId.current = "";
    summaryRevision.current = "";
    decodedRef.current = null;
  }

  async function recognize(nextFile: File, resume = false) {
    if (running.current) return;
    running.current = true;
    setBusy("audio");
    setError("");
    setManualOption(false);
    const controller = new AbortController();
    operation.current = controller;
    let activeIndex = 0;
    try {
      let audio: DecodedRecording;
      if (decodedRef.current?.file === nextFile) {
        audio = decodedRef.current.audio;
      } else {
        setProgress("正在读取录音或录屏…");
        audio = await decodeRecording(nextFile, controller.signal);
        decodedRef.current = { file: nextFile, audio };
      }
      const plan = recordingSegmentPlan(audio.duration);
      setDuration(audio.duration);
      if (!resume || segmentsRef.current.length !== plan.length) {
        segmentsRef.current = initialSegments(plan.length);
        setSegments(segmentsRef.current);
      }
      for (const part of plan) {
        controller.signal.throwIfAborted();
        const existing = segmentsRef.current.find(
          (item) => item.index === part.index,
        );
        if (existing?.state === "done" && existing.text) continue;
        activeIndex = part.index;
        setProgress(
          `正在转录第 ${part.index} / ${plan.length} 段…`,
        );
        setSegments((current) =>
          current.map((item) =>
            item.index === part.index
              ? { ...item, state: "working", text: "" }
              : item,
          ),
        );
        const wav = await encodeRecordingSegment(
          audio,
          part.start,
          part.end,
        );
        const result = await transcribeAudioSegment(
          bytesToBase64(wav),
          part.index,
          plan.length,
          controller.signal,
        );
        const next = segmentsRef.current.map((item) =>
          item.index === part.index
            ? { ...item, state: "done" as const, text: result.text }
            : item,
        );
        segmentsRef.current = next;
        setSegments(next);
        setTranscript(
          next
            .filter((item) => item.state === "done" && item.text)
            .map((item) => item.text)
            .join("\n")
            .trim(),
        );
        setReviewed(false);
        audio.releaseSegment?.(part.start, part.end);
      }
      const complete = segmentsRef.current.every(
        (item) => item.state === "done",
      );
      if (complete) {
        setTranscript(
          segmentsRef.current
            .map((item) => item.text)
            .join("\n")
            .trim(),
        );
      }
    } catch (nextError) {
      if (controller.signal.aborted) return;
      if (activeIndex) {
        const next = segmentsRef.current.map((item) =>
          item.index === activeIndex
            ? { ...item, state: "error" as const }
            : item,
        );
        segmentsRef.current = next;
        setSegments(next);
      }
      setError(
        nextError instanceof Error
          ? nextError.message
          : "录音转录失败，请重试。",
      );
    } finally {
      running.current = false;
      operation.current = null;
      setBusy("");
      setProgress("");
    }
  }

  function chooseFile(nextFile?: File) {
    if (!nextFile) return;
    if (!isSupportedRecording(nextFile)) {
      setError(`请选择${RECORDING_TYPE_HINT}。`);
      return;
    }
    if (!isVideoRecording(nextFile) && nextFile.size > 200 * 1024 * 1024) {
      setError("录音超过 200MB，请压缩后重试。");
      return;
    }
    resetImport(nextFile);
    void recognize(nextFile);
  }

  function changeDate(value: string) {
    setDate(value);
    setSummary("");
    setProfile({});
    setProfileSelection(defaultAudioProfileSelection({}));
    setStep("review");
    setError("");
  }

  async function generate() {
    if (!contact || !canGenerate || running.current) return;
    running.current = true;
    setBusy("summary");
    setError("");
    const controller = new AbortController();
    operation.current = controller;
    summaryRevision.current = revision(contact);
    try {
      const result = await organizeAudioFollowup(
        transcript,
        date,
        controller.signal,
      );
      setSummary(result.summary);
      setProfile(result.profile);
      setProfileSelection(
        defaultAudioProfileSelection(result.profile, contact),
      );
      setStep("summary");
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "生成失败，请重试。",
      );
      setManualOption(true);
    } finally {
      running.current = false;
      operation.current = null;
      setBusy("");
    }
  }

  function useTranscript() {
    if (!canGenerate) return;
    if (!summaryRevision.current && contact)
      summaryRevision.current = revision(contact);
    setSummary(transcript);
    setProfile({});
    setProfileSelection(defaultAudioProfileSelection({}));
    setStep("summary");
    setError("");
  }

  async function save() {
    if (!contact || running.current) return;
    let profileSaved = false;
    try {
      if (summaryRevision.current !== revision(contact))
        throw Error("梗概生成后记录有变化，请返回重新生成。");
      if (!isChatDate(date) || !transcript.trim())
        throw Error("请确认录音日期和原文。");
      if (!summary.trim()) throw Error("请填写每日梗概。");
      const profilePatch = buildAudioProfilePatch(
        contact,
        profile,
        profileSelection,
      );
      if (profilePatch) {
        await onSaveProfile(profilePatch, contact);
        profileSaved = true;
      }
      if (!recordId.current) recordId.current = "audio:" + crypto.randomUUID();
      const writes = importRecords(
        contact,
        [message],
        { [date]: summary },
        {
          channel,
          source: "audio",
          mergeSameDay: false,
          recordId: recordId.current,
        },
      );
      if (!writes.length) throw Error("这条录音已经保存。");
      running.current = true;
      setBusy("save");
      setError("");
      await onSave(contact.id, writes);
    } catch (nextError) {
      const message =
        nextError instanceof Error
          ? nextError.message
          : "保存失败，草稿已保留。";
      setError(
        profileSaved ? `客户资料已保存；${message}` : message,
      );
    } finally {
      running.current = false;
      setBusy("");
    }
  }

  const body = (
    <>      <fieldset disabled={Boolean(busy) || confirmClose} className="min-w-0">
        {!initialContactId && (
          <div className="px-5 pt-4">
            <Field label="客户">
              <Select
                searchable
                placeholder="选择客户"
                value={contactId}
                onValueChange={(id) => {
                  setContactId(id);
                  setSummary("");
                  setStep("review");
                }}
              >
                {contacts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.remarkName || item.nickname}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <div
          className={
            "chat-import-grid " +
            (step === "summary" ? "chat-summary-grid audio-summary-grid" : "")
          }
        >
          <aside className="chat-sources audio-sources">
            <div className="import-source-heading text-xs text-gray-500">
              <span>录音或录屏文件</span>
              <span className="import-source-count">{file ? "1 个" : "0 个"}</span>
              <Button
                variant={file ? "secondary" : "primary"}
                className="import-source-add-mobile"
                onClick={() => upload.current?.click()}
              >
                <FileUp size={16} />
                {file ? "更换录音或录屏" : "选择录音或录屏"}
              </Button>
            </div>
            <input
              ref={upload}
              type="file"
              accept={AUDIO_ACCEPT}
              aria-label="录音或录屏文件"
              className="hidden"
              onChange={(event) => {
                chooseFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {file ? (
              <div className="audio-source-file">
                <div className="audio-file-heading">
                  <AudioLines size={18} aria-hidden="true" />
                  <strong>{file.name}</strong>
                  <IconButton
                    aria-label="移除录音或录屏"
                    onClick={() => {
                      operation.current?.abort();
                      setFile(null);
                      setDuration(0);
                      setDate("");
                      setSegments([]);
                      segmentsRef.current = [];
                      setTranscript("");
                      setReviewed(false);
                      setSummary("");
                      setProfile({});
                      setProfileSelection(defaultAudioProfileSelection({}));
                      setStep("review");
                      setError("");
                      setManualOption(false);
                      decodedRef.current = null;
                      recordId.current = "";
                    }}
                  >
                    <X size={14} />
                  </IconButton>
                </div>
                {audioUrl && (
                  <audio className="audio-player" controls src={audioUrl}>
                    此浏览器无法播放录音。
                  </audio>
                )}
                <div className="audio-source-meta">
                  {duration > 0 && <span>{formatRecordingDuration(duration)}</span>}
                  {segments.length > 0 && (
                    <span>
                      {doneCount} / {segments.length} 段已转录
                    </span>
                  )}
                </div>
                {failed && segments.some((item) => item.state === "error") && (
                  <Button
                    variant="text"
                    onClick={() => void recognize(file, true)}
                  >
                    <RotateCcw size={14} />
                    重试第 {failed.index} 段
                  </Button>
                )}
              </div>
            ) : (
              <div className="chat-empty import-audio-empty">
                添加录音或录屏
              </div>
            )}
            <Button
              className="import-source-add-desktop"
              onClick={() => upload.current?.click()}
            >
              <FileUp size={16} />
              {file ? "更换录音或录屏" : "选择录音或录屏"}
            </Button>
            {step === "summary" && (
              <>
                <h3 className="text-sm font-semibold">录音原文</h3>
                {transcript && (
                  <div className="chat-source-quote">
                    <p>{transcript}</p>
                  </div>
                )}
              </>
            )}
          </aside>
          <section className="chat-review audio-review">
            {step === "review" ? (
              <>
                <div className="audio-meta-grid">
                  <Field label="录音日期">
                    <Input
                      type="date"
                      aria-label="录音日期"
                      value={date}
                      onChange={(event) => changeDate(event.target.value)}
                    />
                  </Field>
                  <Field label="沟通方式">
                    <Select
                      aria-label="沟通方式"
                      value={channel}
                      onValueChange={(value) =>
                        setChannel(value as "phone" | "meeting")
                      }
                    >
                      <option value="phone">电话</option>
                      <option value="meeting">线下见面</option>
                    </Select>
                  </Field>
                </div>
                {transcript && (
                  <div className="audio-review-note">
                    <p className="audio-neutral-note">
                      未区分说话人，梗概将按中性表述整理。
                    </p>
                    {reviewed ? (
                      <Tag tone="green">原文已核对</Tag>
                    ) : (
                      <Button variant="text" onClick={() => setReviewed(true)}>
                        标记原文已核对
                      </Button>
                    )}
                  </div>
                )}
                <Field label="录音原文">
                  <Textarea
                    aria-label="录音原文"
                    rows={12}
                    value={transcript}
                    placeholder="选择录音或录屏后自动转录"
                    onChange={(event) => {
                      setTranscript(event.target.value);
                      setReviewed(false);
                      setSummary("");
                      setError("");
                    }}
                  />
                </Field>
              </>
            ) : (
              <>
                {profileFields.length > 0 && contact && (
                  <section className="audio-profile-section">
                    <h3 className="text-sm font-semibold">客户资料</h3>
                    <div className="audio-profile-fields">
                      {profileFields.map((field) => {
                        const value = profile[field] || "";
                        const existing = String(contact[field] || "").trim();
                        const conflict = Boolean(existing && existing !== value);
                        return (
                          <div className="audio-profile-row" key={field}>
                            <label className="audio-profile-check">
                              <Checkbox
                                aria-label={"写入" + AUDIO_PROFILE_LABELS[field]}
                                checked={profileSelection[field]}
                                onChange={(event) =>
                                  setProfileSelection((current) => ({
                                    ...current,
                                    [field]: event.target.checked,
                                  }))
                                }
                              />
                              <span>{AUDIO_PROFILE_LABELS[field]}</span>
                            </label>
                            <Input
                              type={field === "birthday" ? "date" : "text"}
                              aria-label={
                                "录音中的" + AUDIO_PROFILE_LABELS[field]
                              }
                              value={value}
                              onChange={(event) =>
                                setProfile((current) => ({
                                  ...current,
                                  [field]: event.target.value,
                                }))
                              }
                            />
                            {conflict && (
                              <small className="audio-profile-existing">
                                现有：{existing}
                              </small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">每日梗概</h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          "重新生成将替换当前编辑的梗概，是否继续？",
                        )
                      ) {
                        setSummary("");
                        setProfile({});
                        setProfileSelection(defaultAudioProfileSelection({}));
                        setStep("review");
                      }
                    }}
                  >
                    重新生成
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="audio-summary" className="text-sm font-medium">
                    {date}
                  </label>
                </div>
                <Textarea
                  id="audio-summary"
                  aria-label={date + "每日梗概"}
                  rows={10}
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </>
            )}
          </section>
        </div>
      </fieldset>
      <WorkspaceDialogFooter className="followup-import-footer">
        <div className="w-full">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {error}
              {onOpenAiSettings && (
                <Button variant="text" onClick={onOpenAiSettings}>
                  AI 设置
                </Button>
              )}
            </p>
          )}
          {busy && (
            <p role="status" className="mb-2 text-sm text-gray-500">
              {busy === "audio"
                ? progress || "正在处理录音…"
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
                {step === "summary"
                  ? profilePatch
                    ? "客户资料 + 覆盖 1 天"
                    : "覆盖 1 天"
                  : ""}
              </div>
              <div className="flex gap-2">
                {step === "summary" ? (
                  <>
                    <Button disabled={Boolean(busy)} onClick={() => setStep("review")}>
                      返回
                    </Button>
                    <Button
                      variant="primary"
                      disabled={Boolean(busy) || !summary.trim()}
                      onClick={save}
                    >
                      {profilePatch ? "保存资料和梗概" : "保存 1 天梗概"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button disabled={Boolean(busy)} onClick={close}>
                      取消
                    </Button>
                    {manualOption && (
                      <Button disabled={!canGenerate || Boolean(busy)} onClick={useTranscript}>
                        按原文整理
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      disabled={!canGenerate || Boolean(busy)}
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

  if (embedded) return <DialogBodyHost>{body}</DialogBodyHost>;

  return (
        <WorkspaceDialog
      title={contact?.remarkName || contact?.nickname || "选择客户"}
      subtitle={step === "review" ? "导入录音" : "每日梗概"}
      accessibleTitle="导入录音记录"
      size="chat"
      className="audio-import-dialog"
      bodyClassName="min-h-0 overflow-y-auto p-0"
      onClose={close}
      closeDisabled={busy === "save"}
    >
      <fieldset disabled={Boolean(busy) || confirmClose} className="min-w-0">
        {!initialContactId && (
          <div className="px-5 pt-4">
            <Field label="客户">
              <Select
                searchable
                placeholder="选择客户"
                value={contactId}
                onValueChange={(id) => {
                  setContactId(id);
                  setSummary("");
                  setStep("review");
                }}
              >
                {contacts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.remarkName || item.nickname}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <div
          className={
            "chat-import-grid " +
            (step === "summary" ? "chat-summary-grid audio-summary-grid" : "")
          }
        >
          <aside className="chat-sources audio-sources">
            <div className="import-source-heading text-xs text-gray-500">
              <span>录音或录屏文件</span>
              <span className="import-source-count">{file ? "1 个" : "0 个"}</span>
              <Button
                variant={file ? "secondary" : "primary"}
                className="import-source-add-mobile"
                onClick={() => upload.current?.click()}
              >
                <FileUp size={16} />
                {file ? "更换录音或录屏" : "选择录音或录屏"}
              </Button>
            </div>
            <input
              ref={upload}
              type="file"
              accept={AUDIO_ACCEPT}
              aria-label="录音或录屏文件"
              className="hidden"
              onChange={(event) => {
                chooseFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {file ? (
              <div className="audio-source-file">
                <div className="audio-file-heading">
                  <AudioLines size={18} aria-hidden="true" />
                  <strong>{file.name}</strong>
                  <IconButton
                    aria-label="移除录音或录屏"
                    onClick={() => {
                      operation.current?.abort();
                      setFile(null);
                      setDuration(0);
                      setDate("");
                      setSegments([]);
                      segmentsRef.current = [];
                      setTranscript("");
                      setReviewed(false);
                      setSummary("");
                      setProfile({});
                      setProfileSelection(defaultAudioProfileSelection({}));
                      setStep("review");
                      setError("");
                      setManualOption(false);
                      decodedRef.current = null;
                      recordId.current = "";
                    }}
                  >
                    <X size={14} />
                  </IconButton>
                </div>
                {audioUrl && (
                  <audio className="audio-player" controls src={audioUrl}>
                    此浏览器无法播放录音。
                  </audio>
                )}
                <div className="audio-source-meta">
                  {duration > 0 && <span>{formatRecordingDuration(duration)}</span>}
                  {segments.length > 0 && (
                    <span>
                      {doneCount} / {segments.length} 段已转录
                    </span>
                  )}
                </div>
                {failed && segments.some((item) => item.state === "error") && (
                  <Button
                    variant="text"
                    onClick={() => void recognize(file, true)}
                  >
                    <RotateCcw size={14} />
                    重试第 {failed.index} 段
                  </Button>
                )}
              </div>
            ) : (
              <div className="chat-empty import-audio-empty">
                添加录音或录屏
              </div>
            )}
            <Button
              className="import-source-add-desktop"
              onClick={() => upload.current?.click()}
            >
              <FileUp size={16} />
              {file ? "更换录音或录屏" : "选择录音或录屏"}
            </Button>
            {step === "summary" && (
              <>
                <h3 className="text-sm font-semibold">录音原文</h3>
                {transcript && (
                  <div className="chat-source-quote">
                    <p>{transcript}</p>
                  </div>
                )}
              </>
            )}
          </aside>
          <section className="chat-review audio-review">
            {step === "review" ? (
              <>
                <div className="audio-meta-grid">
                  <Field label="录音日期">
                    <Input
                      type="date"
                      aria-label="录音日期"
                      value={date}
                      onChange={(event) => changeDate(event.target.value)}
                    />
                  </Field>
                  <Field label="沟通方式">
                    <Select
                      aria-label="沟通方式"
                      value={channel}
                      onValueChange={(value) =>
                        setChannel(value as "phone" | "meeting")
                      }
                    >
                      <option value="phone">电话</option>
                      <option value="meeting">线下见面</option>
                    </Select>
                  </Field>
                </div>
                {transcript && (
                  <div className="audio-review-note">
                    <p className="audio-neutral-note">
                      未区分说话人，梗概将按中性表述整理。
                    </p>
                    {reviewed ? (
                      <Tag tone="green">原文已核对</Tag>
                    ) : (
                      <Button variant="text" onClick={() => setReviewed(true)}>
                        标记原文已核对
                      </Button>
                    )}
                  </div>
                )}
                <Field label="录音原文">
                  <Textarea
                    aria-label="录音原文"
                    rows={12}
                    value={transcript}
                    placeholder="选择录音或录屏后自动转录"
                    onChange={(event) => {
                      setTranscript(event.target.value);
                      setReviewed(false);
                      setSummary("");
                      setError("");
                    }}
                  />
                </Field>
              </>
            ) : (
              <>
                {profileFields.length > 0 && contact && (
                  <section className="audio-profile-section">
                    <h3 className="text-sm font-semibold">客户资料</h3>
                    <div className="audio-profile-fields">
                      {profileFields.map((field) => {
                        const value = profile[field] || "";
                        const existing = String(contact[field] || "").trim();
                        const conflict = Boolean(existing && existing !== value);
                        return (
                          <div className="audio-profile-row" key={field}>
                            <label className="audio-profile-check">
                              <Checkbox
                                aria-label={"写入" + AUDIO_PROFILE_LABELS[field]}
                                checked={profileSelection[field]}
                                onChange={(event) =>
                                  setProfileSelection((current) => ({
                                    ...current,
                                    [field]: event.target.checked,
                                  }))
                                }
                              />
                              <span>{AUDIO_PROFILE_LABELS[field]}</span>
                            </label>
                            <Input
                              type={field === "birthday" ? "date" : "text"}
                              aria-label={
                                "录音中的" + AUDIO_PROFILE_LABELS[field]
                              }
                              value={value}
                              onChange={(event) =>
                                setProfile((current) => ({
                                  ...current,
                                  [field]: event.target.value,
                                }))
                              }
                            />
                            {conflict && (
                              <small className="audio-profile-existing">
                                现有：{existing}
                              </small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">每日梗概</h3>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          "重新生成将替换当前编辑的梗概，是否继续？",
                        )
                      ) {
                        setSummary("");
                        setProfile({});
                        setProfileSelection(defaultAudioProfileSelection({}));
                        setStep("review");
                      }
                    }}
                  >
                    重新生成
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="audio-summary" className="text-sm font-medium">
                    {date}
                  </label>
                </div>
                <Textarea
                  id="audio-summary"
                  aria-label={date + "每日梗概"}
                  rows={10}
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </>
            )}
          </section>
        </div>
      </fieldset>
      <WorkspaceDialogFooter className="followup-import-footer">
        <div className="w-full">
          {error && (
            <p role="alert" className="mb-2 text-sm text-danger-600">
              {error}
              {onOpenAiSettings && (
                <Button variant="text" onClick={onOpenAiSettings}>
                  AI 设置
                </Button>
              )}
            </p>
          )}
          {busy && (
            <p role="status" className="mb-2 text-sm text-gray-500">
              {busy === "audio"
                ? progress || "正在处理录音…"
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
                {step === "summary"
                  ? profilePatch
                    ? "客户资料 + 覆盖 1 天"
                    : "覆盖 1 天"
                  : ""}
              </div>
              <div className="flex gap-2">
                {step === "summary" ? (
                  <>
                    <Button disabled={Boolean(busy)} onClick={() => setStep("review")}>
                      返回
                    </Button>
                    <Button
                      variant="primary"
                      disabled={Boolean(busy) || !summary.trim()}
                      onClick={save}
                    >
                      {profilePatch ? "保存资料和梗概" : "保存 1 天梗概"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button disabled={Boolean(busy)} onClick={close}>
                      取消
                    </Button>
                    {manualOption && (
                      <Button disabled={!canGenerate || Boolean(busy)} onClick={useTranscript}>
                        按原文整理
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      disabled={!canGenerate || Boolean(busy)}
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
  );
}
