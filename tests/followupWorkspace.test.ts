import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMessages,
  mergeMessages,
  importRecords,
  taskBuckets,
  lastEffective,
  leadGroups,
  revision,
  validateAnalysis,
} from "../services/followupDomain.ts";
import { applyFollowupBundle } from "../services/followupMutation.ts";
import {
  readIgnoredTodos,
  ignoreTodo,
  clearIgnoredTodos,
  isIgnoredTodo,
} from "../services/ignoredTodos.ts";
const KEY_FOR_TEST = (id: string) => "insurance-buddy:ignored-todos:" + id;
import type { Contact, ProgressRecord } from "../types.ts";
const base = () =>
  ({
    id: "c",
    nickname: "客户",
    remarkName: "客户",
    tags: [],
    progressHistory: [],
  }) as unknown as Contact;
const communication: ProgressRecord = {
  id: "r",
  date: "2026-11-20",
  kind: "communication",
  channel: "wechat",
  content: "保障表发来了，请核对",
  completed: true,
};
test("ignored matching tolerates rephrased todos but not unrelated ones", () => {
  const ignored = ["发送医疗险对比表"];
  assert.equal(
    isIgnoredTodo("在2026-12-05前发送医疗险对比表给客户", ignored),
    true,
  );
  assert.equal(isIgnoredTodo("发送 医疗险 对比表", ignored), true);
  assert.equal(isIgnoredTodo("整理家庭保障清单", ignored), false);
  assert.equal(isIgnoredTodo("", ignored), false);
  assert.equal(isIgnoredTodo("发送对比表", [""]), false);
});
test("ignored AI todos persist per contact, dedupe and tolerate bad storage", () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  try {
    assert.deepEqual(readIgnoredTodos("c1"), []);
    ignoreTodo("c1", "发送对比表");
    ignoreTodo("c1", " 发送对比表 ");
    ignoreTodo("c1", "回复保障表");
    assert.deepEqual(readIgnoredTodos("c1"), ["发送对比表", "回复保障表"]);
    assert.deepEqual(readIgnoredTodos("c2"), []);
    ignoreTodo("c1", "   ");
    assert.deepEqual(readIgnoredTodos("c1"), ["发送对比表", "回复保障表"]);
    store.set(KEY_FOR_TEST("c1"), "not-json");
    assert.deepEqual(readIgnoredTodos("c1"), []);
    store.set(KEY_FOR_TEST("c1"), JSON.stringify(["好", 3, "", "确定"]));
    assert.deepEqual(readIgnoredTodos("c1"), ["好", "确定"]);
    clearIgnoredTodos("c1");
    assert.deepEqual(readIgnoredTodos("c1"), []);
  } finally {
    delete (globalThis as any).localStorage;
  }
});
test("AI todos keep only evidence-backed, unique action items", () => {
  const c = base();
  c.progressHistory = [communication];
  const result = validateAnalysis(
    {
      stage: "需求确认",
      blocker: "待核对",
      nextAction: "核对保障表",
      script: "",
      evidence: [{ recordId: "r", quote: "保障表发来了" }],
      todos: [
        {
          content: "发送保障缺口说明",
          dueDate: "2026-11-25",
          evidence: [{ recordId: "r", quote: "保障表发来了" }],
        },
        {
          content: "发送保障缺口说明",
          dueDate: "",
          evidence: [{ recordId: "r", quote: "请核对" }],
        },
        {
          content: "没有依据的动作",
          evidence: [],
        },
        {
          content: "无法核对的动作",
          evidence: [{ recordId: "r", quote: "原话里没有这句" }],
        },
      ],
    },
    c,
  );
  assert.equal(result.todos?.length, 1);
  assert.equal(result.todos?.[0].content, "发送保障缺口说明");
  assert.equal(result.todos?.[0].dueDate, "2026-11-25");
  assert.deepEqual(result.todos?.[0].evidence, [
    { recordId: "r", quote: "保障表发来了" },
  ]);
  const noTodo = validateAnalysis(
    {
      stage: "需求确认",
      blocker: "",
      nextAction: "",
      script: "",
      evidence: [],
      todos: [],
    },
    c,
  );
  assert.deepEqual(noTodo.todos, []);
});
test("dates belong to each message; ambiguous relative dates never silently become today", () => {
  const rows = parseMessages(
    "2026年11月20日 09:00\n客户：保障够吗\n我：先核对\n2026-11-21 10:30\n客户：收到\n星期五 20:36\n客户：不确定",
  );
  assert.deepEqual(
    rows.map((r) => r.date),
    ["2026-11-20", "2026-11-20", "2026-11-21", ""],
  );
  assert.equal(parseMessages("昨天 10:30\n客户：收到")[0].date, "");
  assert.equal(parseMessages("2026-02-30\n客户：收到")[0].date, "");
});
test("known-time overlap merges by day; repeated untimed replies stay", () => {
  const rows = parseMessages("2026-11-20 09:00\n客户：收到");
  assert.equal(mergeMessages(rows, rows).length, 1);
  assert.equal(
    mergeMessages([{ ...rows[0], time: "" }], [{ ...rows[0], time: "" }])
      .length,
    2,
  );
  const c = base();
  let writes = importRecords(c, rows, { "2026-11-20": "客户确认收到。" });
  const saved = applyFollowupBundle(c, { writes });
  assert.equal(importRecords(saved, rows, {}).length, 0);
  writes = importRecords(
    saved,
    parseMessages("2026-11-20 10:00\n我：明天核对"),
    { "2026-11-20": "客户确认收到，我说明明天核对。" },
  );
  assert.equal(writes.length, 1);
  assert.equal(writes[0].record.chat?.messages?.length, 2);
  assert.equal(writes[0].record.id, saved.progressHistory![0].id);
});
test("today/overdue, future and undated are exclusive; legacy notes are not tasks", () => {
  const c = base();
  c.progressHistory = [
    communication,
    ...["2026-11-19", "2026-11-23", "2026-11-24", ""].map((date, i) => ({
      id: "t" + i,
      date,
      content: "任务" + i,
      kind: "task" as const,
      completed: false,
    })),
  ];
  const b = taskBuckets([c], "2026-11-23");
  assert.equal(b.now.length, 2);
  assert.equal(b.future.length, 1);
  assert.equal(b.undated.length, 1);
});
test("completion and result commit atomically; retries do not duplicate, undo keeps history", () => {
  const c = base(),
    task: ProgressRecord = {
      id: "t",
      kind: "task",
      date: "2026-11-23",
      content: "核对保障",
      completed: false,
    };
  c.progressHistory = [task];
  const writes = [
    { record: { ...task, completed: true }, expected: task },
    { record: communication, expected: null },
  ];
  const saved = applyFollowupBundle(c, { writes });
  assert.equal(saved.progressHistory?.length, 2);
  assert.equal(taskBuckets([saved], "2026-11-23").now.length, 0);
  assert.deepEqual(applyFollowupBundle(saved, { writes }), saved);
  const completed = saved.progressHistory!.find((r) => r.id === "t")!;
  const undo = applyFollowupBundle(saved, {
    writes: [
      { record: { ...completed, completed: false }, expected: completed },
    ],
  });
  assert.equal(undo.progressHistory?.length, 2);
  assert.equal(taskBuckets([undo], "2026-11-23").now.length, 1);
  assert.throws(() =>
    applyFollowupBundle(saved, {
      writes: [{ record: { ...task, content: "覆盖" }, expected: task }],
    }),
  );
  assert.equal(c.progressHistory.length, 1);
});
test("attempts and internal preparation do not count as effective contact", () => {
  const c = base();
  c.progressHistory = [
    communication,
    { ...communication, id: "attempt", channel: "attempt", date: "2026-11-22" },
    { ...communication, id: "prep", channel: "internal", date: "2026-11-23" },
  ];
  assert.equal(lastEffective(c, "2026-11-23"), "2026-11-20");
});
test("leads need exact evidence, respect waiting and corresponding tasks, and question threshold", () => {
  const c = base();
  c.progressHistory = [communication];
  c.followupAnalysis = {
    stage: "需求确认",
    blocker: "待核对",
    explanation: "",
    nextAction: "核对保障表",
    script: "",
    evidence: [{ recordId: "r", quote: "保障表发来了" }],
    opportunity: {
      type: "follow",
      trigger: "question",
      reason: "未答复",
      evidenceIds: ["r"],
    },
    revision: revision(c),
    generatedAt: "2026-11-23",
  };
  assert.equal(leadGroups([c], undefined, "2026-11-22").follow.length, 0);
  assert.equal(leadGroups([c], undefined, "2026-11-23").follow.length, 1);
  c.followupAnalysis.opportunity!.date = "2026-12-01";
  assert.deepEqual(leadGroups([c], undefined, "2026-11-30"), {
    follow: [],
    activate: [],
    check: [],
  });
  delete c.followupAnalysis.opportunity!.date;
  c.progressHistory.push({
    id: "t",
    kind: "task",
    date: "2026-11-23",
    content: "核对保障表",
    sourceRecordId: "r",
    completed: false,
  });
  c.followupAnalysis.revision = revision(c);
  assert.equal(leadGroups([c], undefined, "2026-11-23").follow.length, 0);
  c.progressHistory.pop();
  c.followupAnalysis.revision = revision(c);
  c.followupAnalysis.evidence[0].quote = "虚构";
  assert.equal(leadGroups([c], undefined, "2026-11-23").follow.length, 0);
});

test("one lead supports multiple scheduled and undated tasks; identical pending items stay idempotent", () => {
  const c = base();
  c.progressHistory = [communication];
  const first: ProgressRecord = {
    kind: "task", id: "followup-a", content: "确认预算", date: "2026-12-19",
    sourceRecordId: communication.id, completed: false,
  };
  const second = {...first, id: "followup-b", content: "准备医疗险计划", date: ""};
  const later = {...first, id: "followup-c", date: "2026-12-20"};
  const writes = [first, second, later].map(record => ({record, expected: null}));
  const saved = applyFollowupBundle(c, { writes });
  assert.equal(saved.progressHistory?.length, 4);
  assert.equal(saved.progressHistory?.filter(r=>r.sourceRecordId === communication.id).length, 3);
  assert.equal(taskBuckets([saved],"2026-12-19").undated.length, 1);
  assert.deepEqual(applyFollowupBundle(saved, { writes }), saved);
  assert.throws(() => applyFollowupBundle(saved, {
    writes: [{record:{...first, id:"d", content:" 确认预算  "},expected:null}],
  }), /已有相同待办/);
  assert.throws(() => applyFollowupBundle(saved, {
    writes: [{record:{...second, id:"e"},expected:null}],
  }), /已有相同待办/);
  const task = saved.progressHistory!.find(r=>r.id===first.id)!;
  const changed = applyFollowupBundle(saved, {
    writes:[{record:{...task,completed:true},expected:task}],
  });
  assert.deepEqual(changed.progressHistory!.filter(r=>r.id!==first.id), saved.progressHistory!.filter(r=>r.id!==first.id));
  assert.equal(c.progressHistory?.length,1);
});
