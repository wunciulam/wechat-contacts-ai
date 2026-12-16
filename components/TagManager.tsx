import React, { useRef, useState } from "react";
import { FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { systemTag, tagSections, ungrouped, type TagChange, type TagDirectory } from "../services/tagDirectory";
import { customerTagTone } from "../services/tagAppearance";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Button, { IconButton } from "./ui/Button";
import Checkbox from "./ui/Checkbox";
import Field from "./ui/Field";
import Input, { SearchInput } from "./ui/Input";
import Select from "./ui/Select";
import Tag from "./ui/Tag";

type Props = {
  directory: TagDirectory;
  names: string[];
  counts: Map<string, number>;
  onSave: (change: TagChange) => Promise<void>;
  onClose: () => void;
};

function titleFor(change: TagChange | null) {
  switch (change?.kind) {
    case "group": return change.id ? "编辑分组" : "新增分组";
    case "tag": return change.original ? "编辑标签" : "新增标签";
    case "removeGroup": return "删除分组";
    case "remove": return "删除标签";
    case "move": return "移动标签";
    default: return "管理标签";
  }
}

export default function TagManager({ directory, names, counts, onSave, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [draft, setDraft] = useState<TagChange | null>(null);
  const [initial, setInitial] = useState<TagChange | null>(null);
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const previousScroll = useRef(0);
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  const removing = draft?.kind === "remove" || draft?.kind === "removeGroup";
  const currentGroup = draft?.kind === "removeGroup" ? directory.groups.find(g => g.id === draft.id) : null;
  const visible = tagSections(directory, names, query);

  const edit = (change: TagChange | null) => {
    if (change) previousScroll.current = body.current?.scrollTop || 0;
    setInitial(change); setDraft(change); setError(""); setDiscard(false);
    requestAnimationFrame(() => {
      const host = body.current;
      if (!host) return;
      host.scrollTop = change ? 0 : previousScroll.current;
      const target = host.querySelector<HTMLElement>("input:not(:disabled),[role=combobox]");
      if (change || window.matchMedia("(min-width: 768px)").matches) target?.focus({preventScroll:true});
    });
  };
  const back = () => {
    if (running.current) return;
    if (dirty) setDiscard(true);
    else if (draft) edit(null);
    else onClose();
  };
  const save = async () => {
    if (!draft || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
      setPicked([]); setQuery(""); edit(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "标签未保存，请重试。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <WorkspaceDialog title={titleFor(draft)} compact mobileFullscreen className="tag-manager"
      onClose={back} closeDisabled={busy} bodyRef={body} manageMobileHistory={!draft}>
      {!draft ? (
        <>
          <div className="tag-manager-controls">
            <SearchInput value={query} onChange={e => setQuery(e.target.value)}
              placeholder="搜索标签或分组" />
            <Button onClick={() => edit({kind:"group", name:""})}><FolderPlus size={16} />新增分组</Button>
            <Button variant="primary" onClick={() => edit({kind:"tag", name:"", groupId:""})}>
              <Plus size={16} />新增标签
            </Button>
          </div>

          {visible.map(group => (
            <section key={group.id} className="tag-manager-group" aria-label={group.name}>
              <div className="tag-manager-group-title">
                <h3 className="truncate" title={group.name}>{group.name}</h3>
                <span>{group.names.length}</span>
                <div className="tag-manager-actions">
                  <IconButton aria-label={"在" + group.name + "新增标签"} title="新增标签"
                    onClick={() => edit({kind:"tag", name:"", groupId:group.id})}><Plus size={16} /></IconButton>
                  {group.id && <>
                    <IconButton aria-label={"编辑分组：" + group.name} title="编辑分组"
                      onClick={() => edit({kind:"group", id:group.id, name:group.name})}><Pencil size={15} /></IconButton>
                    <IconButton aria-label={"删除分组：" + group.name} title="删除分组"
                      onClick={() => edit({kind:"removeGroup", id:group.id})}><Trash2 size={15} /></IconButton>
                  </>}
                </div>
              </div>
              {!group.names.length && <p className="tag-manager-empty">暂无标签</p>}
              {group.names.map(name => (
                <div key={name} className="tag-manager-row">
                  <label title={name}>
                    <Checkbox aria-label={"选择标签：" + name} checked={picked.includes(name)}
                      onChange={e => setPicked(e.target.checked ? [...picked, name] : picked.filter(n => n !== name))} />
                    <Tag tone={customerTagTone(name)} className="max-w-full min-w-0">{name}</Tag>
                  </label>
                  <span>{counts.get(name) || 0} 人</span>
                  <div className="tag-manager-actions">
                    <IconButton aria-label={"编辑标签：" + name} title="编辑标签"
                      onClick={() => edit({kind:"tag", original:name, name, groupId:group.id})}><Pencil size={15} /></IconButton>
                    <IconButton aria-label={"删除标签：" + name} disabled={name === systemTag}
                      title={name === systemTag ? "保单自动生成的标签" : "删除标签"}
                      onClick={() => edit({kind:"remove", names:[name]})}><Trash2 size={15} /></IconButton>
                  </div>
                </div>
              ))}
            </section>
          ))}
          {!visible.length && <p className="tag-manager-empty" role="status">{query ? "未找到标签或分组" : "暂无标签"}</p>}
          {picked.length > 0 && <WorkspaceDialogFooter>
            <Button variant="text" className="mr-auto" onClick={() => setPicked([])}>取消选择 ({picked.length})</Button>
            <Button onClick={() => edit({kind:"move", names:picked, groupId:""})}>移动至</Button>
            <Button disabled={picked.includes(systemTag)} onClick={() => edit({kind:"remove", names:picked})}>
              删除
            </Button>
          </WorkspaceDialogFooter>}
        </>
      ) : (
        <>
          <form id="tag-change" className="space-y-4 text-sm" onSubmit={e => { e.preventDefault(); if (!discard) save(); }}>
            {(draft.kind === "tag" || draft.kind === "group") && (
              <Field label={draft.kind === "tag" ? "标签名称" : "分组名称"} required>
                <Input value={draft.name} disabled={busy || (draft.kind === "tag" && draft.original === systemTag)}
                  onChange={e => { setDraft({...draft, name:e.target.value}); setError(""); }} />
              </Field>
            )}
            {draft.kind === "tag" && draft.original === systemTag &&
              <p className="text-xs text-gray-500">成交客户由保单自动生成，只能调整分组。</p>}
            {draft.kind === "move" && <p className="break-all">{draft.names.join("、")}</p>}
            {(draft.kind === "tag" || draft.kind === "move") && (
              <Field label="所属分组">
                <Select aria-label="所属分组" disabled={busy} value={draft.groupId}
                  onValueChange={groupId => setDraft({...draft, groupId})}>
                  <option value="">{ungrouped}</option>
                  {directory.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </Select>
              </Field>
            )}
            {draft.kind === "removeGroup" && <p className="break-all">
              删除「{currentGroup?.name}」后，组内标签将移到「未分组」。客户及其标签不变。
            </p>}
            {draft.kind === "remove" && <p className="break-all">
              将从所有联系人中移除「{draft.names.join("、")}」。联系人和跟进记录保留。
            </p>}
            {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
          </form>
          <WorkspaceDialogFooter>
            {discard ? <>
              <span className="mr-auto text-sm">放弃未保存的修改？</span>
              <Button onClick={() => setDiscard(false)}>继续编辑</Button>
              <Button variant="danger" onClick={() => edit(null)}>放弃</Button>
            </> : <>
              <Button disabled={busy} onClick={back}>取消</Button>
              <Button form="tag-change" type="submit" variant={removing ? "danger" : "primary"} disabled={busy}>
                {busy ? "处理中…" : removing ? "确认删除" : "保存"}
              </Button>
            </>}
          </WorkspaceDialogFooter>
        </>
      )}
    </WorkspaceDialog>
  );
}
