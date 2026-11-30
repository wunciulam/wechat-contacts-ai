import test from "node:test";
import assert from "node:assert/strict";
import {
  inferChatTimeline,
  shiftChatDateGroups,
  assignChatDate,
  shiftChatDatesFromMessage,
} from "../services/chatTimeline.ts";

const message = (
  id: string,
  dateLabel: string,
  time = "",
  date = "",
): any => ({ id, date, dateLabel, time, speaker: "customer", text: id });

test("message date edits split a day and shift the visible suffix, preserving times and source order", () => {
  const rows = [message('c', '', '11:00', '2026-11-30'), message('a', '', '09:00', '2026-11-30'), message('b', '', '10:00', '2026-11-30'), message('d', '', '08:00', '2026-12-02')];
  const result = shiftChatDatesFromMessage(rows, 'b', '2026-12-01');
  assert.deepEqual(result.map(m => [m.id, m.date, m.time]), [['c','2026-12-01','11:00'],['a','2026-11-30','09:00'],['b','2026-12-01','10:00'],['d','2026-12-03','08:00']]);
  assert.equal(result[1], rows[1]);
  const back = shiftChatDatesFromMessage(result, 'b', '2026-11-30');
  assert.deepEqual(back.map(m => m.date), rows.map(m => m.date));
  assert.equal(shiftChatDatesFromMessage(rows, 'b', '2026-02-30'), rows);
  assert.equal(shiftChatDatesFromMessage(rows, 'missing', '2026-12-01'), rows);
});

test("undated suffix inherits the confirmed day and handles midnight", () => {
  const rows = [message('a','','22:00'),message('b','','23:55'),message('c','','00:05'),message('d','','00:10')];
  assert.deepEqual(shiftChatDatesFromMessage(rows,'b','2026-12-31').map(m=>m.date), ['', '2026-12-31','2027-01-01','2027-01-01']);
});

test("chat timeline infers the same day from date, month-day and visible time separators", () => {
  const rows = inferChatTimeline(
    [
      message("a", "2026年11月24日 10:30", "10:30"),
      message("b", "", "10:35"),
      message("c", "11月25日 20:10", "20:10"),
      message("d", "", "20:15"),
    ],
    "2026-11-27",
  );
  assert.deepEqual(
    rows.map((row) => row.date),
    ["2026-11-24", "2026-11-24", "2026-11-25", "2026-11-25"],
  );
  assert.equal(rows[0].dateInferred, undefined);
  assert.equal(rows[1].dateInferred, true);
  assert.equal(rows[2].dateInferred, true);
  assert.equal(rows[3].time, "20:15");
  assert.equal(rows[1].time, "10:35");
});

test("chat timeline resolves relative dates and keeps cross-midnight messages on the next day", () => {
  const rows = inferChatTimeline(
    [
      message("a", "11月24日 23:55", "23:55"),
      message("b", "00:05", "00:05"),
      message("c", "昨天 09:00", "09:00"),
    ],
    "2026-11-27",
  );
  assert.deepEqual(
    rows.map((row) => row.date),
    ["2026-11-24", "2026-11-25", "2026-11-26"],
  );
  assert.equal(rows[1].dateInferred, true);
  assert.equal(rows[2].dateInferred, true);
});

test("an explicitly unreadable date label is not silently inherited", () => {
  const rows = inferChatTimeline(
    [
      message("a", "2026年11月24日 10:30", "10:30"),
      message("b", "日期不明", "10:35"),
    ],
    "2026-11-27",
  );
  assert.equal(rows[1].date, "");
});

test("suffix date change preserves the original interval between later groups", () => {
  const rows: any[] = [
    { ...message("a", ""), date: "2026-11-20" },
    { ...message("b", ""), date: "2026-11-22" },
    { ...message("c", ""), date: "2026-11-25" },
    { ...message("d", ""), date: "" },
  ];
  const shifted = shiftChatDateGroups(rows, "2026-11-22", "2026-11-24");
  assert.deepEqual(
    shifted.map((row) => row.date),
    ["2026-11-20", "2026-11-24", "2026-11-27", ""],
  );
});

test("setting an undated group does not move unrelated dated groups", () => {
  const rows: any[] = [
    { ...message("a", ""), date: "2026-11-22" },
    { ...message("b", ""), date: "" },
  ];
  const assigned = assignChatDate(rows, new Set(["b"]), "2026-11-23");
  assert.deepEqual(
    assigned.map((row) => row.date),
    ["2026-11-22", "2026-11-23"],
  );
});
