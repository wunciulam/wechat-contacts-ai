import { WorkbenchAvatar } from "./WorkbenchAvatar";
import { PanelLeft, PanelTop, Plus, Users, PlusCircle, X, ClipboardList, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import SettingsMenu from './ui/SettingsMenu';
import WorkspaceDialog from './WorkspaceDialog';
import Button, {IconButton} from './ui/Button';
import Tag from './ui/Tag';
import TagFilters, { type FilterProps } from "./TagFilters";
import TagManager from "./TagManager";
import GlobalContactSearch from "./GlobalContactSearch";
import React, { useState, useRef, useEffect } from 'react';
import "../v29-tags.css";

interface SidebarProps extends FilterProps {
  onOpenPerson: (id: string) => void;
  onAddNew: () => void;
  totalContacts: number;
  followUpCount: number;
  policyCount: number;
  currentView: 'contacts' | 'followups' | 'policies';
  onChangeView: (view: 'contacts' | 'followups' | 'policies') => void;
  followUpFilter?: 'idle' | 'following' | null;
  onFollowUpFilter?: (filter: 'idle' | 'following' | null) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  userEmail?: string;
  onSignOut?: () => void;
  onOpenAccount?: (mode: "profile" | "invite" | "agent") => void;
}

const Sidebar: React.FC<SidebarProps> = (props) => {
  const {
    selectedTags, onSelectTag, onAddNew, totalContacts, followUpCount, policyCount,
    currentView, onChangeView, isMobileOpen, onCloseMobile, userEmail, onSignOut, onOpenAccount,
  } = props;
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const collapseBtnRef = useRef<HTMLButtonElement>(null);
  const [isDesktop,setIsDesktop]=useState(()=>window.matchMedia('(min-width: 768px)').matches);
  useEffect(()=>{const media=window.matchMedia('(min-width: 768px)');const update=()=>setIsDesktop(media.matches);media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  const compact=isCollapsed&&isDesktop;
  const workbench = isDesktop;
  const isViewActive = (view: typeof currentView) => currentView === view;

  const content=<div className="group/sidebar side-surface relative flex h-full flex-col bg-white">
        <div className="md:hidden absolute top-2 right-2 z-50">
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

        <GlobalContactSearch compact={compact} onExpand={() => setIsCollapsed(false)}
          onOpenPerson={id => { onCloseMobile?.(); props.onOpenPerson(id); }} />

        <div className="side-navigation px-3 py-4 flex-1 overflow-y-auto">
          <div className="buddy-first-action">
            <Button aria-label="添加 / 导入" title="添加 / 导入"
              onClick={() => { onAddNew(); onCloseMobile?.(); }}
              variant="primary">
              {workbench ? <Plus size={16} /> : <PlusCircle size={18} />}
              {!compact && <span>添加 / 导入</span>}
            </Button>
          </div>

          <div className="side-views hidden md:grid">
            {!compact && <p className="px-3 text-xs font-semibold text-gray-500  mb-2">工作台</p>}
            {[
              { id: 'followups', label: '跟进工作台', short: '跟进', icon: workbench ? PanelTop : ClipboardList, count: followUpCount },
              { id: 'contacts', label: '全部联系人', short: '全部', icon: Users, count: totalContacts },
              { id: 'policies', label: '保单管理', short: '保单', icon: FileText, count: policyCount }
            ].map(item => (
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

          {!compact && <TagFilters {...props} desktop={isDesktop}
            onManage={() => { setManagerOpen(true); onCloseMobile?.(); }}
          />}
        </div>
        <div className={`side-account mt-auto border-t border-gray-100 ${compact ? 'px-2 py-3 flex justify-center' : 'px-4 py-3'}`}>
          <div className={`flex items-center gap-2 min-w-0 ${compact ? 'justify-center' : 'justify-between'}`}>
            {workbench && !compact && <WorkbenchAvatar name={userEmail || "已登录"} />}
            {!compact && <span className="text-xs text-gray-500 truncate" title={userEmail || undefined}>{userEmail || "已登录"}</span>}
            <div className="hidden md:block">
              <SettingsMenu onAgent={() => onOpenAccount?.("agent")} onProfile={() => onOpenAccount?.("profile")} onInvite={() => onOpenAccount?.("invite")} onSignOut={() => onSignOut?.()} />
            </div>
          </div>
        </div>
      </div>;
  return <>
    {isDesktop?<aside data-compact={compact} data-view={currentView} className={`${workbench?"wb-sidebar":""} shrink-0 border-r border-gray-100 h-full ${compact?'w-16':'w-64'}`}>{content}</aside>:isMobileOpen?<WorkspaceDialog title="工作区导航" presentation="drawer" className="buddy-mobile-drawer" hideHeader closeOnBackdrop onClose={()=>onCloseMobile?.()} bodyClassName="min-h-0 h-full overflow-hidden">{content}</WorkspaceDialog>:null}
    {managerOpen && <TagManager directory={props.tagDirectory} names={props.tags}
      counts={props.tagCounts} onSave={props.onSaveTagChange} onClose={() => setManagerOpen(false)} />}
  </>;

};

export default Sidebar;
