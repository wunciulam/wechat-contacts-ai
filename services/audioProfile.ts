import type { Contact } from "../types";
import { isChatDate } from "./chatAnalysis.ts";

export const AUDIO_PROFILE_FIELDS = [
  "phoneNumber",
  "birthday",
  "idCard",
  "address",
  "bankAccount",
] as const;

export type AudioProfileField = (typeof AUDIO_PROFILE_FIELDS)[number];
export type AudioProfileCandidate = Partial<
  Record<AudioProfileField, string>
>;
export type AudioProfileSelection = Record<AudioProfileField, boolean>;

export const AUDIO_PROFILE_LABELS: Record<AudioProfileField, string> = {
  phoneNumber: "手机号",
  birthday: "生日",
  idCard: "证件号",
  address: "地址",
  bankAccount: "银行账号",
};

function normalizeBirthday(value: string) {
  const text = value
    .trim()
    .replace(/[年/.]/g, "-")
    .replace(/月/g, "-")
    .replace(/日/g, "");
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return "";
  const date = [
    match[1],
    match[2].padStart(2, "0"),
    match[3].padStart(2, "0"),
  ].join("-");
  return isChatDate(date) ? date : "";
}

export function normalizeAudioProfile(input: unknown): AudioProfileCandidate {
  const source =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const result: AudioProfileCandidate = {};
  for (const field of AUDIO_PROFILE_FIELDS) {
    const raw = source[field];
    if (typeof raw !== "string") continue;
    let value = raw.trim();
    if (!value || value === "未提及" || value === "待补充") continue;
    if (field === "birthday") value = normalizeBirthday(value);
    else if (field === "address") value = value.slice(0, 300);
    else value = value.slice(0, 80);
    if (value) result[field] = value;
  }
  return result;
}

export function defaultAudioProfileSelection(
  profile: AudioProfileCandidate,
  contact?: Contact,
): AudioProfileSelection {
  return Object.fromEntries(
    AUDIO_PROFILE_FIELDS.map((field) => {
      const candidate = profile[field]?.trim() || "";
      const existing = String(contact?.[field] || "").trim();
      return [field, Boolean(candidate) && (!existing || candidate === existing)];
    }),
  ) as AudioProfileSelection;
}

export function buildAudioProfilePatch(
  contact: Contact,
  profile: AudioProfileCandidate,
  selection: AudioProfileSelection,
) {
  let patch: Contact | null = null;
  for (const field of AUDIO_PROFILE_FIELDS) {
    const candidate = profile[field]?.trim() || "";
    if (!candidate || !selection[field]) continue;
    if (String(contact[field] || "").trim() === candidate) continue;
    patch ||= { ...contact };
    patch[field] = candidate;
  }
  return patch;
}
