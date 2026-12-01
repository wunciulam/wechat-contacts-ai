import test from "node:test";
import assert from "node:assert/strict";
import { runFollowupAi } from "../server/followupAi.ts";
import { parseAiJson } from "../server/aiProvider.ts";

test("daily summaries accept unreviewed and unknown speakers without guessing identities", async () => {
  const original = globalThis.fetch;
  let sent: any;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({choices:[{finish_reason:"stop",message:{content:JSON.stringify({summary:"提到下周确认预算。"})}}]}));
  };
  try {
    const result = await runFollowupAi({mode:"daily",messages:[
      {id:"a",date:"2026-12-01",speaker:"unknown",text:"下周确认预算",reviewRequired:true},
      {id:"b",date:"2026-12-01",speaker:"self",text:"等回复",reviewRequired:true},
    ]}, {DEEPSEEK_API_KEY:"fixture"});
    assert.equal(result.summaries["2026-12-01"], "提到下周确认预算。");
    assert.match(sent.messages[0].content, /不推测是客户或我/);
    assert.match(sent.messages[1].content, /unknown/);
    await assert.rejects(runFollowupAi({mode:"daily",messages:[{date:"",speaker:"unknown",text:"日期未知"}]},{DEEPSEEK_API_KEY:"fixture"}), /日期/);
  } finally { globalThis.fetch = original; }
});

test("AI JSON tolerates raw string line breaks and trailing commas", () => {
  assert.deepEqual(
    parseAiJson(`\`\`\`json
{"summary":"第一句。
第二句。","items":[{"done":true,},],}
\`\`\``),
    {
      summary: "第一句。\n第二句。",
      items: [{ done: true }],
    },
  );
});
test("all saved history reaches customer analysis, including old chunks; no real API needed", async () => {
  const original = globalThis.fetch;
  const sent: any[] = [];
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    sent.push(body);
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify(
                body.messages[0].content.includes("整理全部")
                  ? {
                      facts: [
                        {
                          recordId: "old",
                          fact: "客户提出问题",
                          quote: "早期问题",
                        },
                      ],
                    }
                  : {
                      stage: "需求确认",
                      blocker: "待核对",
                      nextAction: "核对",
                      evidence: [],
                    },
              ),
            },
          },
        ],
      }),
      { status: 200 },
    );
  };
  try {
    await runFollowupAi(
      {
        mode: "customer",
        contact: {
          progressHistory: [
            {
              id: "old",
              date: "2026-01-01",
              content: "早期问题" + "长".repeat(25000),
            },
            { id: "new", date: "2026-11-23", content: "新记录 13800000000" },
          ],
        },
      },
      { DEEPSEEK_API_KEY: "fixture" },
    );
    const all = JSON.stringify(sent);
    assert.ok(all.includes("早期问题"));
    assert.ok(all.includes("新记录"));
    assert.ok(!all.includes("13800000000"));
    assert.ok(sent.length >= 3);
    assert.ok(sent.every((r) => r.response_format.type === "json_object"));
  } finally {
    globalThis.fetch = original;
  }
});
test("missing key and incomplete JSON response fail without pretending successful analysis", async () => {
  await assert.rejects(
    runFollowupAi(
      {
        mode: "daily",
        messages: [
          { date: "2026-11-23", speaker: "customer", text: "请核对" },
        ],
      },
      {},
    ),
    /Key/,
  );
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [{ finish_reason: "length", message: { content: "{}" } }],
      }),
    );
  try {
    await assert.rejects(
      runFollowupAi(
        {
          mode: "daily",
          messages: [
            { date: "2026-11-23", speaker: "customer", text: "请核对" },
          ],
        },
        { DEEPSEEK_API_KEY: "fixture" },
      ),
      /完整/,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("audio organization separates explicit basics and neutral follow-up without redacting the request", async () => {
  const original = globalThis.fetch;
  let sent: any;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                summary: "双方讨论医疗保障，并约定周五确认。",
                profile: {
                  phoneNumber: "13800000000",
                  birthday: "1990-01-02",
                  address: "深圳市福田区",
                },
              }),
            },
          },
        ],
      }),
    );
  };
  try {
    const result = await runFollowupAi(
      {
        mode: "audio-followup",
        date: "2026-11-20",
        text: "客户说手机号13800000000，生日1990年1月2日。医疗保障不够，周五确认。",
      },
      { DEEPSEEK_API_KEY: "fixture" },
    );
    assert.equal(result.summary, "双方讨论医疗保障，并约定周五确认。");
    assert.equal(result.profile.phoneNumber, "13800000000");
    assert.equal(result.profile.birthday, "1990-01-02");
    assert.ok(String(sent.messages[1].content).includes("13800000000"));
    assert.ok(!String(sent.messages[1].content).includes("[手机号]"));
  } finally {
    globalThis.fetch = original;
  }
});

test("daily summaries are explicitly limited to 2-3 concise sentences and MiniMax uses the subscription endpoint", async () => {
  const original = globalThis.fetch;
  let url = "";
  let sent: any;
  globalThis.fetch = async (nextUrl, init) => {
    url = String(nextUrl);
    sent = JSON.parse(String(init?.body));
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                summary:
                  "原定聚餐改约周六下午茶；对方次日陪女儿庆生；保险朋友同行提议被婉拒，港险暂无明确需求。",
              }),
            },
          },
        ],
        base_resp: { status_code: 0 },
      }),
    );
  };
  try {
    const result = await runFollowupAi(
      {
        mode: "daily",
        aiConfig: {
          provider: "minimax",
          apiKey: "fixture-minimax",
          model: "MiniMax-M3.1-Flash",
          region: "cn",
        },
        messages: [
          {
            date: "2026-11-05",
            time: "09:10",
            speaker: "self",
            text: "早上好，今晚一起吃饭吗？",
          },
          {
            date: "2026-11-05",
            time: "09:12",
            speaker: "customer",
            text: "今晚不行，改周六下午茶吧。",
          },
        ],
      },
      {},
    );
    assert.equal(
      url,
      "https://api.minimaxi.com/v1/chat/completions",
    );
    assert.equal(sent.model, "MiniMax-M3.1-Flash");
    assert.equal(sent.reasoning_effort, "low");
    assert.ok(String(sent.messages[0].content).includes("2至3句"));
    assert.ok(String(sent.messages[0].content).includes("最多100个汉字"));
    assert.ok(String(sent.messages[0].content).includes("明确约定"));
    assert.equal(
      result.summaries["2026-11-05"],
      "原定聚餐改约周六下午茶；对方次日陪女儿庆生；保险朋友同行提议被婉拒，港险暂无明确需求。",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("one malformed AI response is retried without failing the daily summary", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content:
                calls === 1
                  ? '{"summary":客户已确认，'
                  : JSON.stringify({ summary: "客户确认保障范围，约定周五回复。" }),
            },
          },
        ],
      }),
    );
  };
  try {
    const result = await runFollowupAi(
      {
        mode: "daily",
        messages: [
          {
            date: "2026-11-05",
            time: "09:10",
            speaker: "customer",
            text: "保障范围清楚了，周五回复。",
          },
        ],
      },
      { DEEPSEEK_API_KEY: "fixture" },
    );
    assert.equal(calls, 2);
    assert.equal(
      result.summaries["2026-11-05"],
      "客户确认保障范围，约定周五回复。",
    );
  } finally {
    globalThis.fetch = original;
  }
});
