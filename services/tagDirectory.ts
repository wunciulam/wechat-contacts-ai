import type { Contact } from "../types";

// A tag keeps the same string in Contact.tags; moving a tag never rewrites contacts.
// Only manually managed tags need a dictionary entry. Imports are found on demand.
export type TagGroup = { id: string; name: string };
export type TagEntry = { name: string; groupId: string };
export type TagDirectory = { groups: TagGroup[]; tags: TagEntry[] };
export const emptyDirectory: TagDirectory = { groups: [], tags: [] };
export type TagChange =
  | { kind: "group"; id?: string; name: string }
  | { kind: "removeGroup"; id: string }
  | { kind: "tag"; original?: string; name: string; groupId: string }
  | { kind: "move"; names: string[]; groupId: string }
  | { kind: "remove"; names: string[] };

export const systemTag = "成交客户";
export const ungrouped = "未分组";
export const follows = "跟进分组";

const key = (text: string) => text.trim().toLowerCase();
const checkName = (name: string, otherNames: string[], label: string) => {
  if (!name.trim()) throw Error("请输入" + label + "名称。");
  if (otherNames.some(other => key(name) === key(other))) throw Error(label + "名称已存在。");
};

export function allTagNames(directory: TagDirectory, contacts: Contact[]) {
  return Array.from(new Set([
    ...contacts.flatMap(contact => contact.tags || []),
    ...directory.tags.map(tag => tag.name),
  ])).sort((a,b) => a.localeCompare(b, "zh-Hans-CN"));
}

export function tagSections(directory: TagDirectory, names: string[], query = "") {
  const members = new Map(directory.tags.map(tag => [tag.name, tag.groupId]));
  const groups = [...directory.groups, { id: "", name: ungrouped }];
  const sections = groups.map(group => ({...group, names: [] as string[]}));
  const lookup = new Map(sections.map(group => [group.id, group]));
  const search = key(query);
  for (const name of names) {
    const target = lookup.get(members.get(name) || "") || sections[sections.length - 1];
    if (key(target.name).includes(search) || key(name).includes(search)) target.names.push(name);
  }
  return sections.filter(g => g.names.length || (g.id && key(g.name).includes(search)));
}

export function updateDirectory(directory: TagDirectory, names: string[], change: TagChange): TagDirectory {
  const { groups, tags } = directory;
  if (change.kind === "group") {
    const name = change.name.trim();
    checkName(name, [ungrouped, follows, ...groups.filter(g => g.id !== change.id).map(g => g.name)], "分组");
    return { tags, groups: change.id ? groups.map(g => g.id === change.id ? { ...g, name } : g)
      : [...groups, { id: crypto.randomUUID(), name }] };
  }
  if (change.kind === "removeGroup") return {
    groups: groups.filter(g => g.id !== change.id),
    tags: tags.map(t => t.groupId === change.id ? { ...t, groupId: "" } : t),
  };
  if (change.kind !== "remove" && change.groupId && !groups.some(g => g.id === change.groupId))
    throw Error("分组已变化，请重新选择。");
  if (change.kind === "tag") {
    const name = change.name.trim();
    if (change.original === systemTag && change.original !== name) throw Error("系统标签只能调整分组。");
    checkName(name, names.filter(n => n !== change.original), "标签");
    return { groups, tags: [...tags.filter(tag => tag.name !== change.original), {name, groupId: change.groupId}] };
  }
  const marked = new Set(change.names);
  const keep = tags.filter(tag => !marked.has(tag.name));
  if (change.kind === "move") return {
    groups, tags: [...keep, ...Array.from(marked, name => ({ name, groupId: change.groupId }))],
  };
  if (marked.has(systemTag)) throw Error("成交客户由保单自动生成，不可删除。");
  return { groups, tags: keep };
}

export function remapTags(names: string[], change: TagChange): string[] {
  if (change.kind === "remove") return names.filter(name => !change.names.includes(name));
  if (change.kind === "tag" && change.original && change.original !== change.name.trim())
    return [...new Set(names.map(name => name === change.original ? change.name.trim() : name))];
  return names;
}

export function retagContacts(contacts: Contact[], change: TagChange) {
  const affected = new Set(change.kind === "remove" ? change.names :
    change.kind === "tag" && change.original && change.original !== change.name.trim() ? [change.original] : []);
  if (!affected.size || !contacts.some(c => c.tags?.some(t => affected.has(t)))) return contacts;
  return contacts.map(c => c.tags?.some(t => affected.has(t)) ? {...c, tags: remapTags(c.tags, change)} : c);
}
