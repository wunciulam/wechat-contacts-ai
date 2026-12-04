import React from "react";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import Checkbox from "./ui/Checkbox";
import Button from "./ui/Button";
import type { Category } from "../types";

type Props = {
  open: boolean;
  onClose: () => void;
  tags: string[];
  selectedTags: Set<string>;
  onSelectTag: (tag: string) => void;
  onToggleAllTags: (select: boolean) => void;
  categories: Category[];
  selectedCategories: Set<string>;
  onSelectCategory: (id: string) => void;
  onToggleAllCategories: (ids: string[]) => void;
  onClear: () => void;
};

export default function MobileFilterSheet({
  open, onClose, tags, selectedTags, onSelectTag, onToggleAllTags,
  categories, selectedCategories, onSelectCategory, onToggleAllCategories, onClear,
}: Props) {
  if (!open) return null;
  const allTagsChecked = tags.length > 0 && selectedTags.size === tags.length;
  const allCategoriesChecked = categories.length > 0 && selectedCategories.size === categories.length;
  const count = selectedTags.size + selectedCategories.size;
  return (
    <WorkspaceDialog title="筛选" accessibleTitle="筛选条件" onClose={onClose} className="ui-bottom-sheet" closeOnBackdrop>
      <div className="flex flex-col gap-6">
        <section aria-label="标签筛选" className="flex flex-col">
          <div className="flex min-h-11 items-center gap-2">
            <Checkbox aria-label="全选标签" checked={allTagsChecked} indeterminate={selectedTags.size > 0 && selectedTags.size < tags.length} onChange={(e) => onToggleAllTags(e.target.checked)} />
            <h3 className="text-sm font-medium text-gray-900">标签</h3>
          </div>
          {tags.length === 0 && <p className="py-2 text-sm text-gray-400">暂无标签</p>}
          {tags.map((tag) => (
            <label key={tag} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <Checkbox aria-label={`筛选标签：${tag}`} checked={selectedTags.has(tag)} onChange={() => onSelectTag(tag)} />
              <span className="min-w-0 flex-1 break-words">{tag}</span>
            </label>
          ))}
        </section>
        <section aria-label="客户分类筛选" className="flex flex-col">
          <div className="flex min-h-11 items-center gap-2">
            <Checkbox aria-label="全选客户分类" checked={allCategoriesChecked} indeterminate={selectedCategories.size > 0 && selectedCategories.size < categories.length} onChange={(e) => onToggleAllCategories(e.target.checked ? categories.map((c) => c.id) : [])} />
            <h3 className="text-sm font-medium text-gray-900">客户分类</h3>
          </div>
          {categories.length === 0 && <p className="py-2 text-sm text-gray-400">暂无分类</p>}
          {categories.map((category) => (
            <label key={category.id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <Checkbox aria-label={`筛选分类：${category.name}`} checked={selectedCategories.has(category.id)} onChange={() => onSelectCategory(category.id)} />
              <span className="min-w-0 flex-1 break-words">{category.name}</span>
            </label>
          ))}
        </section>
      </div>
      <WorkspaceDialogFooter>
        <div className="flex items-center justify-between gap-3">
          <Button variant="plain" disabled={count === 0} onClick={() => { onClear(); }}>清除筛选</Button>
          <Button variant="primary" onClick={onClose}>完成{count > 0 ? `（${count}）` : ""}</Button>
        </div>
      </WorkspaceDialogFooter>
    </WorkspaceDialog>
  );
}
