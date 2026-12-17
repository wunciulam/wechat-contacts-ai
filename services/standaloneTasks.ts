import type { ProgressRecord } from '../types';
import { resolveSpaceId } from './appSpace';
import { isChatDate } from './chatAnalysis';
import { isPreviewDataMode } from './previewData';
import { supabase } from './supabaseService';

export type StandaloneTaskMutation =
  | { kind: 'write'; record: ProgressRecord; expected: ProgressRecord | null }
  | { kind: 'delete'; expected: ProgressRecord };

type TaskRow = { id: string; content: string; due_date: string | null; completed_at: string | null; updated_at: string };
const fields = 'id, content, due_date, completed_at, updated_at';
const previewKey = 'baobao-synthetic-standalone-tasks-v1';
const table = 'standalone_tasks';
const conflict = () => Error('待办已在其他窗口变更，请刷新后再试。');

const fromRow = (row: TaskRow): ProgressRecord => ({
  id: row.id,
  kind: 'task',
  content: row.content,
  date: row.due_date || '',
  completed: Boolean(row.completed_at),
  completedAt: row.completed_at ?? undefined,
  updatedAt: row.updated_at,
});

const readPreview = (): ProgressRecord[] => JSON.parse(localStorage.getItem(previewKey) ?? '[]');

async function readSpace(appId: string): Promise<ProgressRecord[]> {
  const rows: ProgressRecord[] = [];
  let after: string | undefined;
  for (;;) {
    const query = supabase.from(table).select(fields).eq('app_id', appId).order('id').limit(500);
    const { data, error } = await (after === undefined ? query : query.gt('id', after));
    if (error || !data) throw Error('自定义待办读取失败，请刷新重试。');
    rows.push(...data.map(fromRow));
    if (!data.length || data.length < 500) return rows;
    after = data[data.length - 1].id;
  }
}

export async function loadStandaloneTasks(): Promise<ProgressRecord[]> {
  if (isPreviewDataMode()) return readPreview();
  const appId = resolveSpaceId();
  if (!appId) throw Error('数据空间未就绪。');
  const rows = await readSpace(appId);
  if (appId !== resolveSpaceId()) throw Error('数据空间已切换，请刷新。');
  return rows;
}

export async function mutateStandaloneTasks(mutation: StandaloneTaskMutation): Promise<ProgressRecord[]> {
  const record = mutation.kind === 'write' ? mutation.record : mutation.expected;
  const expected = mutation.expected;
  if (!record.id || record.id.length > 128 || (expected && (expected.id !== record.id || !expected.updatedAt))) throw conflict();
  const content = record.content.trim();
  if (mutation.kind === 'write' && (!content || content.length > 24000 || (record.date !== '' && !isChatDate(record.date)))) {
    throw Error('请检查待办内容和日期。');
  }
  const completedAt = record.completed ? (record.completedAt || new Date().toISOString()) : null;
  if (isPreviewDataMode()) {
    const before = readPreview();
    const current = before.find(task => task.id === record.id);
    if ((current?.updatedAt ?? null) !== (expected?.updatedAt ?? null)) throw conflict();
    const next = before.filter(task => task.id !== record.id);
    if (mutation.kind === 'write') {
      next.push({ ...record, kind: 'task', content, completedAt: completedAt ?? undefined, updatedAt: new Date(Math.max(Date.now(), Date.parse(current?.updatedAt ?? '') + 1 || 0)).toISOString() });
    }
    localStorage.setItem(previewKey, JSON.stringify(next));
    return next;
  }
  const appId = resolveSpaceId();
  if (!appId) throw Error('数据空间未就绪。');
  const row = { content, due_date: record.date || null, completed_at: completedAt };
  const base = supabase.from(table);
  const query = mutation.kind === 'delete'
    ? base.delete().eq('app_id', appId).eq('id', record.id).eq('updated_at', expected!.updatedAt!)
    : expected
      ? base.update(row).eq('app_id', appId).eq('id', record.id).eq('updated_at', expected.updatedAt!)
      : base.insert({ app_id: appId, id: record.id, ...row });
  const { data, error } = await query.select('id').maybeSingle();
  if (error?.code === '23505') throw conflict();
  if (error) throw Error('待办未保存，请重试。');
  if (!data) throw conflict();
  if (appId !== resolveSpaceId()) throw Error('数据空间已切换，请刷新。');
  const rows = await readSpace(appId);
  if (appId !== resolveSpaceId()) throw Error('数据空间已切换，请刷新。');
  return rows;
}
