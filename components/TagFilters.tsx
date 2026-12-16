import React, { useId, useRef, useState } from "react";
import { ChevronDown, ListFilter, Search as SearchIcon, Tags } from "lucide-react";
import { tagSections, type TagChange, type TagDirectory } from "../services/tagDirectory";
import { SearchInput } from "./ui/Input";
import Checkbox from "./ui/Checkbox";
import Button, { IconButton } from "./ui/Button";

export interface FilterProps {
  tags: string[];
  selectedTags: Set<string>;
  onSelectTag: (tag: string | null) => void;
  onToggleAllTags: (select: boolean) => void;
  tagDirectory: TagDirectory;
  tagCounts: Map<string, number>;
  tagState: "loading" | "failed" | "ready";
  onSaveTagChange: (change: TagChange) => Promise<void>;
  onRetryTags: () => void;
}

function flip(set: Set<string>, id: string) {
  const next = new Set(set);
  next.has(id) ? next.delete(id) : next.add(id);
  return next;
}

export default function TagFilters({
  tags, selectedTags, onSelectTag, onToggleAllTags, tagDirectory, tagCounts,
  tagState, onRetryTags, onManage, desktop,
}: FilterProps & { onManage: () => void; desktop: boolean }) {
  const [expanded, setExpanded] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  function dismissSearch() {
    setSearchOpen(false);
    setSearch("");
    toggle.current?.focus();
  }
  const query = search.trim().toLowerCase();
  const count = selectedTags.size;
  const sections = tagSections(tagDirectory, tags, query);
  const clear = () => {
    onSelectTag(null);
    setSearch("");
  };

  return (
    <div className="side-filters buddy-tag-filter">
      <div className="tag-filter-title">
        <Button variant="plain" className="side-tags-toggle" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <ListFilter size={16} />标签筛选{count > 0 && <span className="wb-count">{count}</span>}
          <ChevronDown size={14}/>
        </Button>
      </div>
      {expanded && (
        <div className="tag-filter-body">
          <div className="sidebar-tag-actions">
            {count > 0 ? (
              <Button variant="text" onClick={clear}>清空筛选</Button>
            ) : (
              <label>
                <Checkbox aria-label="全选标签" checked={false} disabled={!tags.length}
                  onChange={e => onToggleAllTags(e.target.checked)} />全选
              </label>
            )}
            <div className="tag-filter-tools">
              <IconButton ref={toggle} aria-label="搜索标签或分组" title="搜索标签或分组"
                aria-expanded={searchOpen} aria-controls={searchOpen ? searchId : undefined}
                onClick={() => searchOpen ? dismissSearch() : setSearchOpen(true)}>
                <SearchIcon size={16} aria-hidden />
              </IconButton>
              <IconButton aria-label="管理标签" title="管理标签" disabled={tagState !== "ready"} onClick={onManage}>
                <Tags size={16} aria-hidden />
              </IconButton>
            </div>
          </div>
          {searchOpen && <SearchInput id={searchId} autoFocus className={desktop ? "input-sm" : ""}
            placeholder="搜索标签或分组" value={search} onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
              e.preventDefault(); e.stopPropagation(); dismissSearch();
            }} />}
          {tagState === "failed" && <p role="alert">标签分组读取失败
            <Button variant="text" onClick={onRetryTags}>重试分组</Button></p>}
          {query && !sections.length && <p role="status">未找到标签或分组</p>}

          {sections.map(group => {
            const open = !!query || !collapsed.has(group.id);
            const selected = group.names.filter(n => selectedTags.has(n)).length;
            return (
              <section key={group.id} className="tag-filter-section" aria-label={group.name}>
                <Button variant="plain" className="tag-section-heading" aria-expanded={open}
                  disabled={!!query}
                  onClick={() => setCollapsed(current => flip(current, group.id))}>
                  <span className="truncate" title={group.name}>{group.name}</span>
                  {selected > 0 && <small>{selected} / {group.names.length}</small>}
                  <ChevronDown size={14} />
                </Button>
                {open && group.names.map(name => (
                  <div key={name} role="group" aria-label={name}>
                    <label className="tag-filter-row">
                      <Checkbox aria-label={"筛选标签：" + name} checked={selectedTags.has(name)}
                        onChange={() => onSelectTag(name)} />
                      <span className="truncate" title={name}>{name}</span>
                      <small>{tagCounts.get(name) || 0}</small>
                    </label>
                  </div>
                ))}
                {open && !group.names.length && <p>暂无标签</p>}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
