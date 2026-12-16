import React, { useState } from "react";
import { ChevronDown, Columns3, ListFilter } from "lucide-react";
import type { Category } from "../types";
import { follows, tagSections, type TagChange, type TagDirectory } from "../services/tagDirectory";
import { SearchInput } from "./ui/Input";
import Checkbox from "./ui/Checkbox";
import Button from "./ui/Button";

export interface FilterProps {
  categories: Category[];
  categoryCounts?: Record<string, number>;
  selectedCategories: Set<string>;
  onSelectCategory: (id: string) => void;
  onToggleAllCategories: (ids: string[]) => void;
  tags: string[];
  selectedTags: Set<string>;
  onSelectTag: (tag: string | null) => void;
  onToggleAllTags: (select: boolean) => void;
  tagDirectory: TagDirectory;
  tagCounts: Map<string, number>;
  tagState: "loading" | "failed" | "ready";
  onSaveTagChange: (change: TagChange) => Promise<void>;
  onRetryTags: () => void;
  onOpenBoard: () => void;
}

function flip(set: Set<string>, id: string) {
  const next = new Set(set);
  next.has(id) ? next.delete(id) : next.add(id);
  return next;
}

export default function TagFilters({
  categories, categoryCounts, selectedCategories, onSelectCategory, onToggleAllCategories,
  tags, selectedTags, onSelectTag, onToggleAllTags, tagDirectory, tagCounts,
  tagState, onRetryTags, onOpenBoard, onManage, desktop,
}: FilterProps & { onManage: () => void; desktop: boolean }) {
  const [expanded, setExpanded] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const count = selectedTags.size + selectedCategories.size;
  const sections = tagSections(tagDirectory, tags, query);
  const matches = categories.filter(c => follows.includes(query) || c.name.toLowerCase().includes(query));
  const clear = () => {
    onSelectTag(null);
    onToggleAllCategories([]);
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
          <SearchInput className={desktop ? "input-sm" : ""} placeholder="搜索标签或分组" value={search}
            onChange={e => setSearch(e.target.value)} onKeyDown={e => {
              if (e.key === "Escape" && search) {
                e.preventDefault(); e.stopPropagation(); setSearch("");
              }
            }} />
          <div className="sidebar-tag-actions">
            {count > 0 ? (
              <Button variant="text" onClick={clear}>清空筛选</Button>
            ) : (
              <label>
                <Checkbox aria-label="全选标签" checked={false} disabled={!tags.length}
                  onChange={e => onToggleAllTags(e.target.checked)} />全选
              </label>
            )}
            {tagState === "failed" ?
              <Button variant="text" onClick={onRetryTags}>重试分组</Button> :
              <Button variant="text" onClick={onManage} disabled={tagState !== "ready"}>管理标签</Button>}
          </div>
          {tagState === "failed" && <p role="alert">标签分组读取失败</p>}
          {query && !matches.length && !sections.length && <p role="status">未找到标签或分组</p>}

          {(!query || matches.length > 0) && (
            <section className="sidebar-category-filters" aria-label={follows}>
              <div className="sidebar-category-filter-heading">
                <Checkbox aria-label="全选客户分类"
                  checked={categories.length > 0 && selectedCategories.size === categories.length}
                  indeterminate={selectedCategories.size > 0 && selectedCategories.size < categories.length}
                  onChange={e => onToggleAllCategories(e.target.checked ? categories.map(c => c.id) : [])} />
                <h2>{follows}</h2>
                <Button variant="text" aria-label="分组看板" title="分组看板" onClick={onOpenBoard}>
                  <Columns3 size={14} />看板
                </Button>
              </div>
              {matches.map(c => (
                <label key={c.id}
                  style={desktop ? {"--category-color": c.color} as React.CSSProperties : undefined}
                  className="sidebar-category-filter-row">
                  <Checkbox aria-label={"筛选分类：" + c.name} checked={selectedCategories.has(c.id)}
                    onChange={() => onSelectCategory(c.id)} />
                  <span className="truncate" title={c.name}>{c.name}</span>
                  <small>{categoryCounts?.[c.id] ?? 0}</small>
                </label>
              ))}
            </section>
          )}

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
