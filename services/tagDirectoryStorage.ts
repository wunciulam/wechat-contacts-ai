import type { Contact } from "../types";
import { resolveSpaceId } from "./appSpace";
import { supabase } from "./supabaseService";
import { isPreviewDataMode } from "./previewData";
import { canonicalContactData } from "./mingyaImport";
import { emptyDirectory, type TagDirectory } from "./tagDirectory";

const dataType = "tag_groups_v1";

export async function loadTagDirectory(): Promise<TagDirectory> {
  if (isPreviewDataMode()) return emptyDirectory;
  const appId = resolveSpaceId();
  if (!appId) throw Error("数据空间未就绪。");
  const { data: row, error } = await supabase.from("app_data").select("data")
    .eq("app_id", appId).eq("data_type", dataType).maybeSingle();
  if (error) throw Error("分组读取失败。");
  if (!row) return emptyDirectory;
  const value = row.data;
  if (!Array.isArray(value?.groups) || !Array.isArray(value?.tags) ||
      value.groups.some((g:any) => typeof g?.id !== "string" || typeof g?.name !== "string") ||
      value.tags.some((t:any) => typeof t?.name !== "string" || typeof t?.groupId !== "string"))
    throw Error("分组格式异常。");
  return value;
}

// Keep group-only operations independent of the contacts row. On rename or
// deletion, reject stale views and persist both related rows in ONE request.
export async function saveTagDirectory(
  previous: TagDirectory, next: TagDirectory, before: Contact[], after: Contact[],
  normalize: (c:Contact) => Contact, current: () => boolean,
) {
  if (isPreviewDataMode()) return;
  const appId = resolveSpaceId();
  if (!appId) throw Error("数据空间未就绪。");
  if (canonicalContactData(previous) !== canonicalContactData(await loadTagDirectory()))
    throw Error("其他窗口已修改标签，请刷新后重试。");
  const row = (data_type: string, data: unknown) => ({ app_id: appId, data_type, data, updated_at: new Date().toISOString() });
  const rows = [row(dataType, next)];
  if (after !== before) {
    const {data: saved, error} = await supabase.from("app_data").select("data")
      .eq("app_id", appId).eq("data_type", "contacts").single();
    if (error || !Array.isArray(saved?.data)) throw Error("无法核对客户资料，请重试。");
    if (canonicalContactData(saved.data.map(normalize)) !== canonicalContactData(before.map(normalize))) {
      throw Error("客户资料已变化，请刷新后重试。");
    }
    rows.push(row("contacts", after));
  }
  if (!current() || appId !== resolveSpaceId()) throw Error("数据已变化，请刷新后重试。");
  const {data, error} = await supabase.from("app_data").upsert(rows,
    { onConflict: "app_id,data_type" }).select("data_type");
  if (error) throw Error("标签未保存，请重试。");
  if (!rows.every(({data_type}) => data?.some(r => r.data_type === data_type)))
    throw Error("未收到保存确认，请刷新核对。");
}
