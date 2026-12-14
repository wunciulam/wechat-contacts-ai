export type RenewalReminderType = "payment" | "renewal";

// Card collectors use the recorded bank account; products without one (for
// example medical policies) renew through an SMS link from the insurer.
export type RenewalChannel = "card" | "sms";

export interface RenewalReminderInput {
  contactName?: string;
  productName?: string;
  type: RenewalReminderType;
  date: string;
  today: string;
  amountText?: string;
  estimated?: boolean;
  reference?: boolean;
  bank?: string;
  account?: string;
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const text = (value: unknown) => String(value ?? "").trim();

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return {
    year,
    month,
    day,
    weekday: WEEKDAYS[date.getUTCDay()],
    dayNumber: date.getTime() / 86400000,
  };
}

export function cardTail(account?: string): string {
  const digits = text(account).replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : "";
}

export function renewalChannel(bank?: string, account?: string): RenewalChannel {
  return text(bank) || text(account) ? "card" : "sms";
}

export function weekdayLabel(value: string): string {
  return parseDate(value)?.weekday ?? "";
}

export function reminderDateLabel(value: string, today: string): string {
  const parts = parseDate(value);
  if (!parts) return value;
  const todayParts = parseDate(today);
  const year =
    todayParts && todayParts.year !== parts.year ? `${parts.year}年` : "";
  return `${year}${parts.month}月${parts.day}日（${parts.weekday}）`;
}

function cardSentence(bank: string, tail: string) {
  const account = bank && tail ? `${bank}，卡号尾号 ${tail}` : bank || `卡号尾号 ${tail}`;
  return account ? `缴费银行是${account}。` : "";
}

function cardAction(bank: string, tail: string) {
  if (bank && tail) return `从${bank}尾号 ${tail} 的卡缴费就行`;
  if (bank) return `从${bank}的卡缴费就行`;
  if (tail) return `用尾号 ${tail} 的卡缴费就行`;
  return "缴费就行";
}

export function buildRenewalReminder(input: RenewalReminderInput): string {
  const contactName = text(input.contactName);
  const product = text(input.productName) || "这份保单";
  const bank = text(input.bank);
  const tail = cardTail(input.account);
  const channel = renewalChannel(bank, input.account);
  const amount = text(input.amountText);
  const parts = parseDate(input.date);
  const todayParts = parseDate(input.today);
  const days =
    parts && todayParts ? parts.dayNumber - todayParts.dayNumber : 0;
  const overdue = Boolean(parts && todayParts) && days < 0;
  const isToday = Boolean(parts && todayParts) && days === 0;
  const dateLabel = reminderDateLabel(input.date, input.today);
  const weekday = parts?.weekday ?? "";

  const greeting = `${contactName ? `${contactName}您好` : "您好"}，跟您提醒一下～`;
  const prefix = `您在我这边投保的「${product}」`;
  const amountLabel =
    input.type === "renewal"
      ? "上一期保费是"
      : input.reference
        ? "下期参考保费约"
        : "下期保费是";
  const amountPart = amount ? `${amountLabel} ${amount}` : "";

  const smsFuture =
    "这款续期由保险公司发短信通知，您留意一下手机短信，点短信里的链接按提示操作就行。";
  const smsOverdue =
    "这款续期由保险公司发短信通知，您看看手机里有没有续期短信，点链接按提示操作就行。";
  const renewWord = input.type === "renewal" ? "续上" : "缴上";
  const closing =
    channel === "sms"
      ? overdue
        ? `您方便时核对一下是否已经${renewWord}，如果还没收到短信或没操作成功，随时找我～`
        : "如果没收到短信或点进去有问题，随时找我～"
      : overdue
        ? `您方便时核对一下是否已经${renewWord}，如果还没扣款，我帮您跟进～`
        : "您方便时留意一下卡内余额，别让保障因为余额不足中断～有任何问题随时找我。";

  let body: string;
  if (input.type === "renewal") {
    const expiry = isToday
      ? `今天（${weekday}）`
      : overdue
        ? `在${dateLabel}已经到期了`
        : `将在${dateLabel}到期`;
    const head = overdue
      ? `${prefix}${amountPart}，保障${expiry}。`
      : `${prefix}${amountPart}，保障${expiry}，需要办理续期。`;
    const instruction =
      channel === "sms"
        ? overdue
          ? smsOverdue
          : smsFuture
        : overdue
          ? cardSentence(bank, tail)
          : bank || tail
            ? `缴费银行是${bank && tail ? `${bank}，卡号尾号 ${tail}` : bank || `卡号尾号 ${tail}`}，您提前留好余额就行。`
            : "";
    body = `${head}${instruction}`;
  } else {
    const timing = isToday
      ? `今天（${weekday}）`
      : overdue
        ? `${input.estimated ? "按推算 " : ""}${dateLabel}${
            input.estimated ? "前后该缴费，现在时间已经过了" : "的缴费时间已经过了"
          }`
        : `${input.estimated ? "预计 " : ""}${dateLabel}${input.estimated ? "前后" : "前"}`;
    if (channel === "sms") {
      body = overdue
        ? `${prefix}${amountPart}，${timing}。${smsOverdue}`
        : `${prefix}${amountPart}，${timing}需要缴存。${smsFuture}`;
    } else {
      body = overdue
        ? `${prefix}${amountPart}，${timing}。${cardSentence(bank, tail)}`
        : `${prefix}${amountPart}，${timing}${cardAction(bank, tail)}。`;
    }
  }

  return `${greeting}\n\n${body}\n\n${closing}`;
}
