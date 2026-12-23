import type { Contact, ChatMessage } from "../types";
import { resolveSpaceId } from "./appSpace";
import { validateAnalysis, revision } from "./followupDomain";
import { normalizeAudioProfile } from "./audioProfile.ts";
import { aiRequestConfig } from "./aiProvider.ts";
import { policyEvidence, safeContactDisplayName } from "./followupEvidence.ts";
import { readIgnoredTodos } from "./ignoredTodos";
async function request(body: unknown, signal?: AbortSignal) {
  const response = await fetch("/api/followup-ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      appId: resolveSpaceId() || '',
      aiConfig: aiRequestConfig(),
      ...(body as object),
    }),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(180000)])
      : AbortSignal.timeout(180000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Error(data?.message || "分析暂不可用，请稍后重试。");
  return data;
}
export async function summarizeDays(
  messages: ChatMessage[],
  signal?: AbortSignal,
  options: { neutralSpeaker?: boolean } = {},
): Promise<Record<string, string>> {
  const data = await request(
    { mode: "daily", messages, neutralSpeaker: options.neutralSpeaker },
    signal,
  );
  if (!data?.summaries || typeof data.summaries !== "object")
    throw Error("梗概格式有误，请重新生成。");
  const dates = new Set(messages.map((m) => m.date));
  for (const date of dates)
    if (
      typeof data.summaries[date] !== "string" ||
      !data.summaries[date].trim()
    )
      throw Error("有日期未生成梗概，请重试。");
  return Object.fromEntries(
    [...dates].map((d) => [d, data.summaries[d].slice(0, 12000)]),
  );
}

export async function organizeAudioFollowup(
  text: string,
  date: string,
  signal?: AbortSignal,
) {
  const data = await request(
    { mode: "audio-followup", text, date },
    signal,
  );
  if (typeof data?.summary !== "string" || !data.summary.trim())
    throw Error("录音梗概未完整返回，请重试。");
  return {
    summary: data.summary,
    profile: normalizeAudioProfile(data.profile),
  };
}
// Share a request for the same account, contact and evidence revision between
// an automatic workbench refresh and a detail-dialog refresh.
const runningCustomerAnalysis = new Map<string, Promise<ReturnType<typeof validateAnalysis>>>();
export async function analyzeCustomer(contact: Contact, signal?: AbortSignal) {
  if (signal?.aborted) throw Error("分析已取消。");
  const key = JSON.stringify([resolveSpaceId(), contact.id, revision(contact)]);
  let running = runningCustomerAnalysis.get(key);
  if (!running) {
    running = (async () => {
      const data = await request({
        mode: "customer",
        contact: {
          id: contact.id,
          displayName: safeContactDisplayName(contact),
          policyEvidence: policyEvidence(contact),
          progressHistory: contact.progressHistory || [],
          ignoredTodos: readIgnoredTodos(contact.id),
        },
        revision: revision(contact),
      });
      // A new frontend must never stamp a result from the old analysis rules
      // as current during a mixed deployment.
      if (data?.analysisVersion !== 2) throw Error("分析服务正在升级，请稍后重试。");
      return validateAnalysis(data, contact);
    })().finally(() => { runningCustomerAnalysis.delete(key); });
    runningCustomerAnalysis.set(key, running);
  }
  const result = await running;
  if (signal?.aborted) throw Error("分析已取消。");
  return result;
}
