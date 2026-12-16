import {WorkbenchAvatar} from "./WorkbenchAvatar";
import {PanelLeft, PanelTop, ChevronDown, ListFilter, Plus} from "lucide-react";
import Checkbox from './ui/Checkbox';
import SettingsMenu from './ui/SettingsMenu';
import type {Category} from '../types';
import Input from './ui/Input';
import WorkspaceDialog from './WorkspaceDialog';
import Button, {IconButton} from './ui/Button';
import Tag from './ui/Tag';

import React, { useState, useRef, useEffect } from 'react';
import { Users, PlusCircle, Trash2, Edit2, Check, X, Sparkles, ClipboardList, FileText, CheckSquare, Square, ChevronLeft, ChevronRight } from 'lucide-react';
import { Clock, CheckCircle2, CircleDashed } from 'lucide-react';

interface SidebarProps {
  categories:Category[];
  categoryCounts?:Record<string,number>;
  selectedCategories:Set<string>;
  onSelectCategory:(id:string)=>void;
  onToggleAllCategories:(ids:string[])=>void;
  tags: string[];
  selectedTags: Set<string>;
  onSelectTag: (tag: string | null) => void;
  onAddNew: () => void;
  onDeleteTag: (tag: string) => void;
  onRenameTag: (oldTag: string, newTag: string) => void;
  onBatchDeleteTags: (tags: string[]) => void;
  onToggleAllTags: (select: boolean) => void;
  totalContacts: number;
  followUpCount: number;
  policyCount: number;
  currentView: 'contacts' | 'followups' | 'policies';
  onChangeView: (view: 'contacts' | 'followups' | 'policies') => void;
  followUpFilter?: 'idle' | 'following' | 'contacted' | null;
  onFollowUpFilter?: (filter: 'idle' | 'following' | 'contacted' | null) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  userEmail?: string;
  onSignOut?: () => void;
  onOpenAccount?: (mode: "profile" | "invite") => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  categories,categoryCounts,selectedCategories,onSelectCategory,onToggleAllCategories,tags, selectedTags, onSelectTag, onAddNew, onDeleteTag, onRenameTag, onBatchDeleteTags, onToggleAllTags, totalContacts, followUpCount, policyCount, currentView, onChangeView, followUpFilter, onFollowUpFilter, isMobileOpen, onCloseMobile, userEmail, onSignOut, onOpenAccount
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);
  const collapseBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (editingTag && editInputRef.current) editInputRef.current.focus();
  }, [editingTag]);

  const saveEditing = () => {
    if (editingTag && editValue.trim() && editValue.trim() !== editingTag) onRenameTag(editingTag, editValue.trim());
    setEditingTag(null);
  };

  const [isDesktop,setIsDesktop]=useState(()=>window.matchMedia('(min-width: 768px)').matches);
  useEffect(()=>{const media=window.matchMedia('(min-width: 768px)');const update=()=>setIsDesktop(media.matches);media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  const compact=isCollapsed&&isDesktop;
  const workbench = isDesktop;
  const [workbenchTagsOpen, setWorkbenchTagsOpen] = useState(false);
  const [directoryTagsOpen, setDirectoryTagsOpen] = useState(true);
  const tagsOpen = currentView === 'followups' ? workbenchTagsOpen : directoryTagsOpen;
  const setTagsOpen = currentView === 'followups' ? setWorkbenchTagsOpen : setDirectoryTagsOpen;
  const isViewActive = (view: typeof currentView) => currentView === view;

  const content=<div className="group/sidebar side-surface relative flex h-full flex-col bg-white">
        <div className="md:hidden absolute top-4 right-4 z-50">
          <IconButton onClick={onCloseMobile} className="text-gray-500 hover:text-gray-900 transition-colors rounded-md hover:bg-gray-100" aria-label="关闭">
            <X size={22} />
          </IconButton>
        </div>

        <Button
          ref={collapseBtnRef} aria-label={compact?'展开侧栏':'收起侧栏'}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="side-fold hidden md:flex absolute -right-3 top-12 w-6 h-6 bg-white border border-gray-200 rounded-full items-center justify-center text-gray-500 hover:text-gray-900 hover:border-gray-300 shadow-sm z-50 transition-colors opacity-0 group-hover/sidebar:opacity-100 cursor-pointer" variant="plain"
        >
          {workbench ? <PanelLeft size={16}/> : compact ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
        </Button>

        <div className={`side-brand p-4 flex items-center ${compact ? 'justify-center' : 'gap-3'} min-h-20 border-b border-gray-100`}>
          <img src="/images/buddy-mark.svg" alt={compact ? '保宝' : ''} width={36} height={36} className="shrink-0" />
          {!compact && (
            <div className="buddy-sidebar-brand-copy">
              <h1 className="text-base font-semibold text-gray-900 tracking-tight">保宝</h1>
              <p className="sidebar-brand-slogan text-xs text-gray-500">你的专属保险跟进智能助手</p>

            </div>
          )}
        </div>

        <div className="side-navigation px-3 py-4 flex-1 overflow-y-auto">
          <div className="side-add mb-6">
            <Button
              aria-label="添加 / 导入" title="添加 / 导入" onClick={() => { onAddNew(); onCloseMobile?.(); }}
              className={`bg-gray-900 hover:bg-gray-800 text-white ${compact ? 'w-10 h-10 rounded-lg mx-auto' : 'w-full py-2.5 px-4 rounded-lg'} flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer`} variant="plain"
            >
              {workbench ? <Plus size={16}/> : <PlusCircle size={17} />}
              {!compact && <span>添加 / 导入</span>}
            </Button>
          </div>

          <div className="side-views space-y-1 mb-6 hidden md:block">
            {!compact && <p className="px-3 text-xs font-semibold text-gray-500  mb-2">工作台</p>}
            {[
              { id: 'contacts', label: '全部联系人', short: '全部', icon: Users, count: totalContacts },
              { id: 'followups', label: '跟进工作台', short: '跟进', icon: workbench ? PanelTop : ClipboardList, count: followUpCount },

              { id: 'policies', label: '保单管理', short: '保单', icon: FileText, count: policyCount }
            ].sort((a,b) => workbench ? Number(b.id === "followups") - Number(a.id === "followups") : 0).map(item => (
              <Button
                key={item.id} aria-current={isViewActive(item.id as any) ? "page" : undefined}
                onClick={() => { onChangeView(item.id as any); if(item.id === 'contacts') onSelectTag(null); onCloseMobile?.(); }}
                className={`w-full flex items-center ${compact ? 'justify-center py-2.5' : 'justify-between py-2 px-3'} text-sm font-medium rounded-md transition-colors duration-150 cursor-pointer
                  ${isViewActive(item.id as any) && (item.id !== 'contacts' || selectedTags.size === 0)
                    ? 'bg-gray-100 text-gray-900'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                title={compact ? item.label : workbench ? item.label + '：' + item.count : ''} variant="plain"
              >
                <div className={`flex ${compact ? 'flex-col' : 'flex-row'} items-center gap-2`}>
                  <item.icon size={16} className={isViewActive(item.id as any) && (item.id !== 'contacts' || selectedTags.size === 0) ? "text-gray-900" : "text-gray-500"} />
                  {!compact && <span>{item.label}</span>}
                  {compact && <span className="text-xs font-medium mt-0.5">{item.short}</span>}
                </div>
                {!compact && item.count !== undefined && (
                  <Tag className={isViewActive(item.id as any) && selectedTags.size === 0 ? "ui-tag-inverse" : ""}>
                    {item.count}
                  </Tag>
                )}
              </Button>
            ))}
          </div>

          {!compact && (<div className="side-filters space-y-5">
            {workbench && <Button variant="plain" className="side-tags-toggle" aria-expanded={tagsOpen}
              onClick={() => setTagsOpen(!tagsOpen)}>
              <ListFilter size={15}/>标签筛选 {selectedTags.size > 0 && <span>{selectedTags.size}</span>}<ChevronDown size={14}/>
            </Button>}
            {(!workbench || tagsOpen) && <div className="side-tags space-y-1 animate-fade-in">
              <div className="flex items-center justify-between px-3 mb-2">
                <div className="flex items-center gap-2">
                  <Checkbox aria-label="全选标签" checked={tags.length>0&&selectedTags.size===tags.length} indeterminate={selectedTags.size>0&&selectedTags.size<tags.length} onChange={e=>onToggleAllTags(e.target.checked)}/>
                  <p className="text-xs font-semibold text-gray-500 ">{workbench ? "全选标签" : "标签筛选"}</p>
                </div>
                {selectedTags.size > 0 && (
                  <div className="flex items-center gap-1.5 animate-fade-in">
                    <Tag>已选 {selectedTags.size}</Tag>
                    <IconButton
                      onClick={(e) => { e.stopPropagation(); onBatchDeleteTags(Array.from(selectedTags)); }}
                      className="text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
                      title="批量删除选中标签" aria-label="批量删除选中标签"
                    >
                      <Trash2 size={13} />
                    </IconButton>
                  </div>
                )}
              </div>
              {tags.map(tag => (
                <div key={tag} role="group" aria-label={tag} onClick={() => onSelectTag(tag)} className={`group w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer
                  ${selectedTags.has(tag) ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50'}`}>
                  <div className="flex items-center gap-2 truncate">
                    <Checkbox aria-label={'筛选标签：'+tag} checked={selectedTags.has(tag)} onClick={e=>e.stopPropagation()} onChange={()=>onSelectTag(tag)}/>
                    {editingTag===tag?<Input ref={editInputRef} aria-label="标签名称" value={editValue} onChange={e=>setEditValue(e.target.value)} onClick={e=>e.stopPropagation()} onBlur={saveEditing} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter')saveEditing();if(e.key==='Escape')setEditingTag(null);}} className="input-sm"/>:<span className="truncate">{tag}</span>}
                  </div>
                  <div className="sidebar-tag-actions flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <IconButton onClick={(e) => { e.stopPropagation(); setEditingTag(tag); setEditValue(tag); }} className="text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer" aria-label="编辑">
                      <Edit2 size={12} />
                    </IconButton>
                    <IconButton onClick={(e) => { e.stopPropagation(); onDeleteTag(tag); }} className="text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer" aria-label="删除">
                      <Trash2 size={12} />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>}
            <section className="sidebar-category-filters" aria-label="客户分类筛选">
              <div className="sidebar-category-filter-heading flex items-center gap-2 px-3 mb-2">
                <Checkbox aria-label="全选客户分类" checked={categories.length>0&&selectedCategories.size===categories.length} indeterminate={selectedCategories.size>0&&selectedCategories.size<categories.length} onChange={e=>onToggleAllCategories(e.target.checked?categories.map(c=>c.id):[])}/>
                <h2 className="text-xs font-semibold text-gray-500 flex-1">{workbench ? "客户分类" : "客户分类筛选"}</h2>
              </div>
              <div className="space-y-1">
                {categories.map(category=>
                  <label key={category.id} style={workbench ? {"--category-color": category.color} as React.CSSProperties : undefined} className={`sidebar-category-filter-row flex items-center gap-2 px-3 text-sm rounded-md cursor-pointer ${selectedCategories.has(category.id) ? "bg-gray-100 text-gray-900" : "text-gray-600 hover:bg-gray-50"}`}>
                    <Checkbox aria-label={"筛选分类："+category.name} checked={selectedCategories.has(category.id)} onChange={()=>onSelectCategory(category.id)}/>
                    <span className="flex-1">{category.name}</span>
                    {workbench && <small title="分类总人数（含未跟进客户）">{categoryCounts?.[category.id] ?? 0}</small>}
                  </label>
                )}
              </div>
            </section>
            </div>
          )}
        </div>
        <div className={`side-account mt-auto border-t border-gray-100 ${compact ? 'px-2 py-3 flex justify-center' : 'px-4 py-3'}`}>
          <div className={`flex items-center gap-2 min-w-0 ${compact ? 'justify-center' : 'justify-between'}`}>
            {workbench && !compact && <WorkbenchAvatar name={userEmail || "已登录"} />}
            {!compact && <span className="text-xs text-gray-500 truncate" title={userEmail || undefined}>{userEmail || "已登录"}</span>}
            <div className="hidden md:block">
              <SettingsMenu onProfile={() => onOpenAccount?.("profile")} onInvite={() => onOpenAccount?.("invite")} onSignOut={() => onSignOut?.()} />
            </div>
          </div>
        </div>
      </div>;
  return isDesktop?<aside data-compact={compact} data-view={currentView} className={`${workbench?"wb-sidebar":""} shrink-0 border-r border-gray-100 h-full ${compact?'w-16':'w-64'}`}>{content}</aside>:isMobileOpen?<WorkspaceDialog title="工作区导航" presentation="drawer" className="buddy-mobile-drawer" hideHeader closeOnBackdrop onClose={()=>onCloseMobile?.()} bodyClassName="min-h-0 h-full overflow-hidden">{content}</WorkspaceDialog>:null;

};

export default Sidebar;
