import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildRenewalReminder,
  cardTail,
  renewalChannel,
  reminderDateLabel,
  weekdayLabel,
} from "../services/renewalReminder.ts";

const base = {
  contactName: "陈女士",
  productName: "安心百万医疗保险（家庭版）",
  type: "payment" as const,
  date: "2026-12-18",
  today: "2026-12-10",
  amountText: "¥ 12,800.00",
};
const full = `陈女士您好，跟您提醒一下～

您在我这边投保的「安心百万医疗保险（家庭版）」下期保费是 ¥ 12,800.00，12月18日（周五）前从招商银行尾号 5678 的卡缴费就行。

您方便时留意一下卡内余额，别让保障因为余额不足中断～有任何问题随时找我。`;

test("银行卡代扣：产品、保费、银行尾号齐全，文案可直接发送", () => {
  assert.equal(
    buildRenewalReminder({
      ...base,
      bank: "招商银行",
      account: "6222 8800 1234 5678",
    }),
    full,
  );
  assert.ok(!full.includes("6222 8800 1234 5678"), "完整卡号不得进入文案");
});

test("没有银行卡信息时改为短信链接续期话术，不出现银行和尾号", () => {
  const message = buildRenewalReminder(base);
  assert.match(message, /这款续期由保险公司发短信通知/);
  assert.match(message, /点短信里的链接按提示操作/);
  assert.ok(!message.includes("缴费银行"));
  assert.ok(!message.includes("尾号"));
});

test("保障到期类使用上一期保费、到期日和续期话术", () => {
  const message = buildRenewalReminder({
    ...base,
    type: "renewal",
    date: "2026-12-31",
    amountText: "¥ 8,600.00",
  });
  assert.match(message, /上一期保费是 ¥ 8,600.00/);
  assert.match(message, /保障将在12月31日（周四）到期，需要办理续期/);
  assert.match(message, /短信/);
});

test("预计日期与参考金额分别标出，不伪装成确定值", () => {
  const message = buildRenewalReminder({
    ...base,
    estimated: true,
    reference: true,
    bank: "招商银行",
    account: "6222 8800 1234 5678",
  });
  assert.match(message, /下期参考保费约 ¥ 12,800.00/);
  assert.match(message, /预计 12月18日（周五）前后从招商银行尾号 5678 的卡缴费就行/);
});

test("当天缴费使用今天（周X），不加前/逾期", () => {
  const message = buildRenewalReminder({ ...base, date: "2026-12-10" });
  assert.match(message, /今天（周四）需要缴存/);
  assert.ok(!message.includes("的缴费时间已经过了"));
});

test("逾期缴费说清已过时间，并保留服务动作", () => {
  const message = buildRenewalReminder({
    ...base,
    date: "2026-12-03",
    bank: "招商银行",
    account: "6222 8800 1234 5678",
  });
  assert.match(message, /12月3日（周四）的缴费时间已经过了/);
  assert.match(message, /缴费银行是招商银行，卡号尾号 5678/);
  assert.match(message, /我帮您跟进/);
});

test("逾期且没有银行卡时，引导核对续期短信", () => {
  const message = buildRenewalReminder({ ...base, date: "2026-12-03" });
  assert.match(message, /12月3日（周四）的缴费时间已经过了/);
  assert.match(message, /您看看手机里有没有续期短信，点链接按提示操作就行/);
  assert.match(message, /如果还没收到短信或没操作成功，随时找我/);
  assert.ok(!message.includes("尾号"));
});

test("逾期到期类使用已到期和续上", () => {
  const message = buildRenewalReminder({
    ...base,
    type: "renewal",
    date: "2026-12-03",
  });
  assert.match(message, /保障在12月3日（周四）已经到期了/);
  assert.match(message, /是否已经续上/);
});

test("只有卡号尾号或只有银行时仍能说明缴费方式", () => {
  assert.match(
    buildRenewalReminder({ ...base, account: "6222 8800 1234 5678" }),
    /用尾号 5678 的卡缴费就行/,
  );
  assert.match(
    buildRenewalReminder({ ...base, bank: "招商银行" }),
    /从招商银行的卡缴费就行/,
  );
});

test("缺金额、缺产品名、缺称呼时句子仍然完整", () => {
  const noAmount = buildRenewalReminder({
    ...base,
    amountText: "",
    bank: "招商银行",
    account: "6222 8800 1234 5678",
  });
  assert.match(noAmount, /「安心百万医疗保险（家庭版）」，12月18日（周五）前/);
  assert.ok(!noAmount.includes("保费是"));
  assert.ok(!noAmount.includes("undefined"));
  const anonymous = buildRenewalReminder({
    ...base,
    contactName: "",
    productName: "",
  });
  assert.ok(anonymous.startsWith("您好，跟您提醒一下～"));
  assert.match(anonymous, /「这份保单」/);
});

test("日期标签带星期，跨年补年份，非法日期原样返回", () => {
  assert.equal(reminderDateLabel("2026-12-18", "2026-12-10"), "12月18日（周五）");
  assert.equal(
    reminderDateLabel("2027-01-05", "2026-12-10"),
    "2027年1月5日（周二）",
  );
  assert.equal(reminderDateLabel("待补充", "2026-12-10"), "待补充");
  assert.equal(weekdayLabel("2026-12-03"), "周四");
});

test("卡号只取后四位，续期方式按有无缴费账户判断", () => {
  assert.equal(cardTail("6222 8800 1234 5678"), "5678");
  assert.equal(cardTail("6222-8800-1234"), "1234");
  assert.equal(cardTail("123"), "");
  assert.equal(cardTail(""), "");
  assert.equal(renewalChannel("招商银行", ""), "card");
  assert.equal(renewalChannel("", "6222 8800 1234 5678"), "card");
  assert.equal(renewalChannel("", ""), "sms");
});
