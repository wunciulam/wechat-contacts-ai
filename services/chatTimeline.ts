import type { ChatMessage } from "../types.ts";
import { chinaDate, isChatDate } from "./chatAnalysis.ts";
import { groupMessages } from "./followupDomain.ts";

type DatedMessage = Pick<ChatMessage, "date" | "time" | "dateLabel"> &
  Partial<Pick<ChatMessage, "dateInferred" | "timeInferred">>;

const iso = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;

function makeDate(year: number, month: number, day: number) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1000 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  )
    return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? iso(date)
    : "";
}

export function addChatDays(date: string, days: number) {
  const value = new Date(date + "T00:00:00Z");
  if (!isChatDate(date) || !Number.isFinite(value.getTime())) return "";
  value.setUTCDate(value.getUTCDate() + days);
  return iso(value);
}

export function chatDaysBetween(from: string, to: string) {
  if (!isChatDate(from) || !isChatDate(to)) return 0;
  return Math.round(
    (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) /
      86400000,
  );
}

function nearestYear(month: number, day: number, near: string) {
  const anchor = isChatDate(near) ? Date.parse(near + "T00:00:00Z") : NaN;
  const year = isChatDate(near)
    ? Number(near.slice(0, 4))
    : Number(chinaDate().slice(0, 4));
  return [year - 1, year, year + 1]
    .map((candidate) => makeDate(candidate, month, day))
    .filter(Boolean)
    .sort((a, b) => {
      if (!Number.isFinite(anchor)) return 0;
      return (
        Math.abs(Date.parse(a + "T00:00:00Z") - anchor) -
        Math.abs(Date.parse(b + "T00:00:00Z") - anchor)
      );
    })[0];
}

const weekday = (chinese: string) =>
  ["日", "一", "二", "三", "四", "五", "六"].indexOf(chinese);

function nearestWeekday(chinese: string, near: string) {
  if (!isChatDate(near)) return "";
  const target = weekday(chinese);
  if (target < 0) return "";
  return Array.from({ length: 13 }, (_, index) => index - 6)
    .map((delta) => addChatDays(near, delta))
    .filter((date) => new Date(date + "T00:00:00Z").getUTCDay() === target)
    .sort((a, b) => {
      const da = Math.abs(chatDaysBetween(near, a));
      const db = Math.abs(chatDaysBetween(near, b));
      return da - db || chatDaysBetween(near, b) - chatDaysBetween(near, a);
    })[0];
}

function parseDateLabel(label: string, near: string, reference: string) {
  const text = label.replace(/\s+/g, " ").trim();
  const full = text.match(
    /(?:^|[^\d])(\d{4})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*日?/,
  );
  if (full)
    return {
      date: makeDate(Number(full[1]), Number(full[2]), Number(full[3])),
      inferred: false,
      hasDateToken: true,
    };
  const monthDay = text.match(
    /(?:^|[^\d])(\d{1,2})\s*月\s*(\d{1,2})\s*日/,
  );
  if (monthDay)
    return {
      date: nearestYear(Number(monthDay[1]), Number(monthDay[2]), near),
      inferred: true,
      hasDateToken: true,
    };
  const relative = text.match(/今天|昨天|前天/);
  if (relative)
    return {
      date:
        relative[0] === "今天"
          ? reference
          : addChatDays(reference, relative[0] === "昨天" ? -1 : -2),
      inferred: true,
      hasDateToken: true,
    };
  const week = text.match(/(?:星期|周)([一二三四五六日天])/);
  if (week)
    return {
      date: nearestWeekday(week[1] === "天" ? "日" : week[1], near),
      inferred: true,
      hasDateToken: true,
    };
  return { date: "", inferred: false, hasDateToken: false };
}

export function inferChatTimeline<T extends DatedMessage>(
  messages: T[],
  referenceDate = chinaDate(),
): T[] {
  if (!isChatDate(referenceDate)) referenceDate = chinaDate();
  let currentDate = "";
  let previousTime = "";
  return messages.map((message) => {
    const near = currentDate || referenceDate;
    const label = message.dateLabel || "";
    const unresolvedDate = /待确认|不明|未知|模糊|不完整/.test(label);
    const parsed = parseDateLabel(label, near, referenceDate);
    const clock = parseClock(label);
    const explicit = isChatDate(message.date) ? message.date : "";
    let date = parsed.date || explicit;
    let inferred = parsed.inferred;

    if (!parsed.hasDateToken) {
      if (currentDate && !unresolvedDate) {
        date = currentDate;
        inferred =
          message.dateInferred === true || !explicit || explicit !== currentDate;
      } else if (explicit) {
        date = explicit;
      }
    }

    const previousMinutes = clockMinutes(previousTime);
    const currentMinutes = clockMinutes(clock || message.time);
    if (
      currentDate &&
      !parsed.hasDateToken &&
      previousMinutes !== null &&
      currentMinutes !== null &&
      currentMinutes < previousMinutes - 240
    ) {
      date = addChatDays(currentDate, 1);
      inferred = true;
    }

    const dayChanged = Boolean(date && currentDate && date !== currentDate);
    if (dayChanged) previousTime = "";
    let time = validTime(message.time) ? message.time : clock;
    let timeInferred = false;
    if (!time && previousTime && date === currentDate) {
      time = previousTime;
      timeInferred = true;
    }
    if (date) currentDate = date;
    if (time) previousTime = time;

    return {
      ...message,
      date,
      time,
      dateInferred: inferred || undefined,
      timeInferred: timeInferred || undefined,
    };
  });
}

function clockMinutes(value: string) {
  const match = value.match(/^(?:上午 |下午 |晚上 |凌晨 |中午 )?(\d{2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function validTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function parseClock(value: string) {
  const match = value.match(
    /(上午|下午|晚上|凌晨|中午)?\s*(\d{1,2})[:：](\d{2})/,
  );
  if (!match) return "";
  let hour = Number(match[2]);
  const minute = Number(match[3]);
  if (["下午", "晚上"].includes(match[1]) && hour < 12) hour += 12;
  if (match[1] === "中午" && hour < 11) hour += 12;
  if (hour > 23 || minute > 59) return "";
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function assignChatDate(
  messages: ChatMessage[],
  ids: Set<string>,
  date: string,
) {
  if (!isChatDate(date)) return messages;
  return messages.map((message) =>
    ids.has(message.id)
      ? { ...message, date, dateInferred: undefined }
      : message,
  );
}

export function shiftChatDateGroups(
  messages: ChatMessage[],
  from: string,
  to: string,
) {
  if (!isChatDate(from) || !isChatDate(to) || from === to) return messages;
  const dates = [...new Set(messages.map((message) => message.date))]
    .filter(isChatDate)
    .sort();
  const index = dates.indexOf(from);
  if (index < 0) return messages;
  const suffix = new Set(dates.slice(index + 1));
  const delta = chatDaysBetween(from, to);
  return messages.map((message) => {
    if (message.date !== from && !suffix.has(message.date)) return message;
    return {
      ...message,
      date: addChatDays(message.date, delta),
      dateInferred: undefined,
    };
  });
}

// Use review order, including unchecked messages; leave earlier rows untouched.
export function shiftChatDatesFromMessage(
  messages: ChatMessage[],
  id: string,
  to: string,
) {
  const ordered = groupMessages(messages).flatMap(([, rows]) => rows);
  const index = ordered.findIndex((message) => message.id === id);
  if (index < 0 || !isChatDate(to)) return messages;
  const anchor = ordered[index];
  if (anchor.date === to) return messages;
  const delta = isChatDate(anchor.date) ? chatDaysBetween(anchor.date, to) : 0;
  let date = to;
  let previousTime = anchor.time;
  const updates = new Map(ordered.slice(index).map((message, offset) => {
    if (isChatDate(message.date)) {
      date = addChatDays(message.date, delta);
    } else if (offset > 0) {
      const before = clockMinutes(previousTime);
      const after = clockMinutes(message.time);
      if (before !== null && after !== null && after < before - 240)
        date = addChatDays(date, 1);
    }
    if (message.time) previousTime = message.time;
    return [message.id, { ...message, date, dateInferred: undefined }] as const;
  }));
  return messages.map((message) => updates.get(message.id) || message);
}
