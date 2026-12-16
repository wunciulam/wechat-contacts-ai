import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allTagNames, emptyDirectory, retagContacts, tagSections, updateDirectory,
} from "../services/tagDirectory.ts";
import type { Contact } from "../types.ts";

const directory = {
  groups: [{ id: "needs", name: "保障需求" }, { id: "source", name: "转介来源" }],
  tags: [{ name: "重疾险", groupId: "needs" }, { name: "朋友推荐", groupId: "source" }],
};
const owner = {
  id: "owner", tags: ["重疾险", "未归类标签", "成交客户"],
  categoryIds: ["independent"], policies: [{ id: "p1" }], progressHistory: [{ id: "f1" }],
} as Contact;
const other = { id: "other", tags: ["朋友推荐"] } as Contact;

test("grouping includes unassigned imports and search finds group or tag", () => {
  const names = allTagNames(directory, [owner, other]);
  const sections = tagSections(directory, names);
  assert.deepEqual(sections.find(g => g.id === "")?.names.sort(), ["成交客户", "未归类标签"].sort());
  assert.deepEqual(tagSections(directory, names, "保障需求").flatMap(g => g.names), ["重疾险"]);
  assert.deepEqual(tagSections(directory, names, "朋友").flatMap(g => g.names), ["朋友推荐"]);
});

test("removing a group puts its tags back in ungrouped without rewriting contacts", () => {
  const contacts = [owner, other];
  const change = { kind: "removeGroup", id: "needs" } as const;
  const changed = updateDirectory(directory, allTagNames(directory, contacts), change);
  assert.equal(changed.groups.some(g => g.id === "needs"), false);
  assert.equal(changed.tags.find(t => t.name === "重疾险")?.groupId, "");
  assert.equal(retagContacts(contacts, change), contacts);
});

test("adding, moving and renaming tags preserves unrelated customer fields", () => {
  const group = updateDirectory(emptyDirectory, [], { kind: "group", name: "来源" }).groups[0];
  const initial = updateDirectory({ groups: [group], tags: [] }, [], { kind: "tag", name: "新标签", groupId: group.id });
  assert.equal(allTagNames(initial, []).includes("新标签"), true);
  const moved = updateDirectory(initial, ["新标签"], { kind: "move", names: ["新标签"], groupId: "" });
  assert.equal(moved.tags[0].groupId, "");
  const contacts = [owner, other];
  const changed = retagContacts(contacts, { kind: "tag", original: "重疾险", name: "重疾保障", groupId: group.id });
  assert.deepEqual(changed[0].tags, ["重疾保障", "未归类标签", "成交客户"]);
  for (const field of ["categoryIds", "policies", "progressHistory"] as const) assert.equal(changed[0][field], owner[field]);
  assert.equal(changed[1], other);
});

test("duplicate names and rename or removal of the derived成交客户 tag are rejected", () => {
  const names = allTagNames(directory, [owner]);
  assert.throws(() => updateDirectory(directory, names, { kind: "group", name: " 保障需求 " }), /已存在/);
  assert.throws(() => updateDirectory(directory, names, { kind: "tag", name: "重疾险", groupId: "" }), /已存在/);
  assert.throws(() => updateDirectory(directory, names, { kind: "tag", original: "成交客户", name: "购买人", groupId: "" }), /系统标签/);
  assert.throws(() => updateDirectory(directory, names, { kind: "remove", names: ["成交客户"] }), /不可删除/);
});
