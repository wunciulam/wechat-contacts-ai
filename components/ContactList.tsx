import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, CheckSquare, ChevronDown, Copy, LayoutGrid, List, Square, Trash2, User, X } from 'lucide-react';
import { Contact } from '../types';
import { notify } from '../services/notifications';
import Button, { IconButton } from './ui/Button';
import { SearchInput } from './ui/Input';
import { AddMissingContact, personMatches } from './ui/ClientPicker';
import CustomerTags from './CustomerTags';
import ExpandableText from './ExpandableText';
import { PageHeader } from './PageHeader';
import { WorkbenchAvatar } from './WorkbenchAvatar';
import '../v28-contacts.css';

const FOLLOW_UP_STATUS = [
  { value: 'following', label: '跟进中' },
  { value: 'contacted', label: '已沟通' },
  { value: 'idle', label: '暂未跟进' }
] as const;

interface ContactListProps {
  contacts: Contact[];
  onEdit: (contact: Contact) => void;
  onDelete: (id: string) => void;
  filterTags: Set<string>;
  hasCategoryFilter?:boolean;
  followUpFilter: 'idle' | 'following' | 'contacted' | null;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onDeselectAll: () => void;
  onBatchAddTag: () => void;
  onBatchRemoveTag: () => void;
  onBatchDelete: () => void;
  onRemoveTagFromContact: (contactId: string, tag: string) => void;
  onClearTags: () => void;
  onUpdateStatus?: (contactId: string, newStatus: 'following' | 'contacted' | 'idle') => void;
  onBatchUpdateStatus?: (ids: string[], newStatus: 'following' | 'contacted' | 'idle') => void;
}


function latestNote(contact: Contact) {
  if (contact.progressHistory?.length) {
    return contact.progressHistory
      .filter(item => item.kind !== 'task')
      .sort((a,b) => b.date.localeCompare(a.date))[0];
  }
  return contact.progress ? {content: contact.progress, date: ''} : null;
}

function ContactProducts({contact}: {contact: Contact}) {
  if (!contact.dealProducts?.length && !contact.intentProducts?.length) return null;
  return (
    <div className="wb-directory-products">
      {contact.dealProducts?.length > 0 &&
        <div><span>成交</span><span>{contact.dealProducts.join('、')}</span></div>}
      {contact.intentProducts?.length > 0 &&
        <div><span>意向</span><span>{contact.intentProducts.join('、')}</span></div>}
    </div>
  );
}

function ContactLabels({tags}: {tags: string[]}) {
  if (!tags.length) return null;
  return (
    <div className="wb-directory-tags">
      <CustomerTags tags={tags.slice(0,2)} />
      {tags.length>2 && (
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button variant="plain" aria-label={'查看全部 '+tags.length+' 个标签'}>+{tags.length-2}</Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="start" sideOffset={6} collisionPadding={12}
              className="ui-popover wb-directory-tag-list" aria-label="全部标签">
              <CustomerTags tags={tags}/>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}

function WechatId({value}: {value: string}) {
  const [copied,setCopied] = useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!value) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('未能复制微信号，请检查浏览器的剪贴板权限。',{tone:'error'});
    }
  };
  return (
    <Button variant="plain" className="wb-wxid" title={value}
      aria-label={(copied ? '已复制微信号 ' : '复制微信号 ') + value} onClick={copy}>
      <span className="truncate">{value}</span>
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </Button>
  );
}

function FollowStatus({contact}: {contact: Contact}) {
  return contact.followUpStatus === 'following'
    ? <span className="follow-status"><span/>跟进中</span>
    : null;
}

export const ContactList: React.FC<ContactListProps> = ({
  contacts,
  onEdit,
  onDelete,
  filterTags,
  hasCategoryFilter=false,
  followUpFilter,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onBatchAddTag,
  onBatchRemoveTag,
  onBatchDelete,
  onClearTags,
  onBatchUpdateStatus
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [localFollowUpFilter, setLocalFollowUpFilter] = useState<ContactListProps['followUpFilter']>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const status = followUpFilter || localFollowUpFilter;
  const handleClearFilters = () => {
    setSearchTerm('');
    onClearTags();
    setLocalFollowUpFilter(null);
  };

  const filteredContacts = contacts.filter(contact => {
    const progressText = contact.progressHistory?.map(p => p.content).join(' ') || contact.progress || '';
    const dealProductsText = contact.dealProducts?.join(' ') || '';
    const intentProductsText = contact.intentProducts?.join(' ') || '';

    const matchesSearch =
      personMatches(contact, searchTerm) ||
      (contact.wxid && contact.wxid.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (contact.remarkInfo && contact.remarkInfo.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (dealProductsText.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (intentProductsText.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (progressText.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesTag = filterTags.size === 0 || contact.tags.some(tag => filterTags.has(tag));

    const matchesFollowUpStatus = status === null || contact.followUpStatus === status;
    return matchesSearch && matchesTag && matchesFollowUpStatus;
  });

  const allSelected = filteredContacts.length > 0 && filteredContacts.every(c => selectedIds.has(c.id));

  const isEmptyLibrary = !contacts.length && !searchTerm && !filterTags.size && !hasCategoryFilter && !status;
  const hasSelection = selectedIds.size > 0;
  const visibleSelected = filteredContacts.filter(c => selectedIds.has(c.id)).length;
  const hiddenSelected = selectedIds.size - visibleSelected;
  const toggleAll = () => {
    if (allSelected) onDeselectAll();
    else onSelectAll(filteredContacts.map(c => c.id));
  };
  const stopSelection = () => {
    setSelectionMode(false);
    onDeselectAll();
  };
  // Keep desktop selection tied to actual checks. On mobile, first switch to
  // explicit multi-select mode, then make the entire card a selection target.
  const handleCard = (contact: Contact) => {
    if (selectionMode) onToggleSelect(contact.id);
    else onEdit(contact);
  };
  const isCardClick = (event: React.MouseEvent) =>
    event.currentTarget.contains(event.target as Node) && !(event.target as HTMLElement).closest('button, a, input, label');

  const filters = (
    <div className="wb-directory-filters" role="group" aria-label="按跟进状态筛选">
      <Button variant="plain" aria-pressed={!status} onClick={() => setLocalFollowUpFilter(null)}>全部</Button>
      {FOLLOW_UP_STATUS.map(({value,label}) =>
        <Button key={value} variant="plain" aria-pressed={status===value}
          onClick={() => setLocalFollowUpFilter(value)}>{label}</Button>
      )}
    </div>
  );
  const updateOptions = onBatchUpdateStatus && FOLLOW_UP_STATUS.map(({value,label}) =>
    <Popover.Close asChild key={value}>
      <Button variant="plain" onClick={() => onBatchUpdateStatus(Array.from(selectedIds), value)}>
        设为{label}
      </Button>
    </Popover.Close>
  );
  const bulkOptions = (mobile: boolean) => (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="secondary" size="sm" disabled={!hasSelection}>
          {mobile ? '更多' : '跟进状态'}<ChevronDown size={14} />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={6} align="end" collisionPadding={12}
          className="ui-popover wb-directory-menu" aria-label="批量操作">
          {mobile && <Popover.Close asChild>
            <Button variant="plain" onClick={onBatchRemoveTag}>移除标签</Button>
          </Popover.Close>}
          {updateOptions}
          {mobile && <Popover.Close asChild>
            <Button variant="plain" className="text-danger-600" onClick={onBatchDelete}>删除所选</Button>
          </Popover.Close>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );

  const selectContact = (contact: Contact, selected: boolean) => (
    <IconButton className="contact-card-select" aria-label={'选择'+(contact.remarkName || contact.nickname || '未命名客户')}
      aria-pressed={selected} onClick={() => onToggleSelect(contact.id)}>
      <Check size={12} strokeWidth={2.5} />
    </IconButton>
  );
  const deleteContact = (contact: Contact) => (
    <IconButton className="contact-card-delete" title="删除" aria-label="删除" onClick={() => onDelete(contact.id)}>
      <Trash2 size={14} />
    </IconButton>
  );

  return (
    <div className="wb-contacts flex-1 h-full w-full overflow-hidden flex flex-col bg-white relative">
      <div className={'wb-directory-top' + (isEmptyLibrary ? ' contact-list-empty-header' : '')}>
        <PageHeader
          compactMobile
          className="wb-directory-header"
          mobileShowSelect={!isEmptyLibrary}
          mobileShowSearch={!isEmptyLibrary}
          title={filterTags.size>0||hasCategoryFilter?"筛选结果":"全部联系人"}
          count={filteredContacts.length}
          actionButton={
            <div className="wb-directory-tools">
              {filters}
              <div className="wb-directory-switch" role="group" aria-label="切换视图">
                <IconButton onClick={() => setViewMode('grid')} aria-label="卡片视图" aria-pressed={viewMode==='grid'}>
                  <LayoutGrid size={15} />
                </IconButton>
                <IconButton onClick={() => setViewMode('list')} aria-label="列表视图" aria-pressed={viewMode==='list'}>
                  <List size={16} />
                </IconButton>
              </div>
              <Button variant="plain" className="wb-pick-all" onClick={toggleAll} disabled={!filteredContacts.length}
                aria-label={allSelected ? '取消全选' : '选择全部'}>
                {allSelected ? <CheckSquare size={16}/> : <Square size={16}/>}
                {allSelected ? '取消全选' : '全选'}
              </Button>
            </div>
          }
          searchBox={
            <div className="wb-directory-search">
              <SearchInput placeholder="搜索联系人…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            </div>
          }
          mobileActions={!isEmptyLibrary ? (
            <IconButton aria-label={selectionMode ? "退出批量选择" : "批量选择"}
              aria-pressed={selectionMode} onClick={() => selectionMode ? stopSelection() : setSelectionMode(true)}>
              {selectionMode ? <X size={20} /> : <CheckSquare size={20} />}
            </IconButton>
          ) : null}
        />
        <div className="wb-mobile-filters md:hidden">{filters}</div>
      </div>

      <div className="contact-list-scroll flex-1 overflow-y-auto">
        {selectionMode && (
          <div className="contact-batch-mobile md:hidden">
            <div className="contact-batch-heading">
              <span className="contact-batch-count">{selectedIds.size} 已选</span>
              <Button variant="text" onClick={toggleAll} disabled={!filteredContacts.length}>
                {allSelected ? "取消全选" : "全选"}
              </Button>
            </div>
            <div className="contact-batch-actions">
              <Button variant="secondary" size="sm" disabled={!hasSelection} onClick={onBatchAddTag}>加标签</Button>
              {bulkOptions(true)}
            </div>
            {hiddenSelected>0 && <span className="wb-hidden-picked">含 {hiddenSelected} 位不在当前筛选结果中</span>}
          </div>
        )}
        {hasSelection && (
          <div className="contact-batch-desktop">
            <span>{selectedIds.size} 已选{hiddenSelected>0 && '（含 '+hiddenSelected+' 位不在当前筛选结果中）'}</span>
            <Button size="sm" onClick={onBatchAddTag}>加标签</Button>
            <Button size="sm" onClick={onBatchRemoveTag}>移除标签</Button>
            {onBatchUpdateStatus && bulkOptions(false)}
            <Button size="sm" variant="ghost" onClick={onBatchDelete}>删除所选</Button>
            <IconButton aria-label="取消选择" onClick={stopSelection}><X size={16} /></IconButton>
          </div>
        )}
        {filteredContacts.length === 0 ? (
          <div className="wb-directory-empty h-full flex flex-col items-center justify-center">
            <User size={24} />
            <p>{isEmptyLibrary ? '暂无联系人' : '没有符合条件的联系人'}</p>
            <AddMissingContact query={searchTerm} onSelect={person => {
              handleClearFilters();
              onEdit(person);
            }}/>
            {isEmptyLibrary
              ? <span>添加或导入联系人开始使用</span>
              : <Button onClick={handleClearFilters} size="sm">清除筛选</Button>}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="contact-card-grid">
            {filteredContacts.map(contact => {
              const selected = selectedIds.has(contact.id);
              const latest = latestNote(contact);
              const name = contact.remarkName || contact.nickname || '未命名客户';
              return (
                <div key={contact.id} className={'contact-card' + (selectionMode ? ' selection-mode' : '')}
                  data-selected={selected} onClick={event => { if (isCardClick(event)) handleCard(contact); }}>
                  <div className="wb-directory-head">
                    <h3>
                      <Button variant="plain" className="wb-directory-name" title={name} onClick={() => handleCard(contact)}>
                        <WorkbenchAvatar name={name} /><span className="truncate">{name}</span>
                      </Button>
                    </h3>
                    <FollowStatus contact={contact} />
                    <div className="contact-card-actions">
                      {deleteContact(contact)}
                      {selectContact(contact,selected)}
                    </div>
                  </div>
                  <div className="wb-directory-record">
                    <div><span>最近进展</span>{latest?.date && <time dateTime={latest.date}>{latest.date}</time>}</div>
                    {latest ? <ExpandableText text={latest.content} lines={3}/> : <span>暂无记录</span>}
                  </div>
                  <div className="wb-directory-details">
                    <ContactProducts contact={contact}/>
                    {contact.remarkInfo && (
                      <div className="wb-directory-remark">
                        <span>备注</span>
                        <ExpandableText text={contact.remarkInfo} lines={2}/>
                      </div>
                    )}
                  </div>
                  <div className="wb-directory-meta">
                    <ContactLabels tags={contact.tags} />
                    <WechatId value={contact.wxid} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="wb-directory-table">
            <table>
              <thead className="table-header">
                <tr>
                  <th aria-label="选择" />
                  <th>联系人</th><th>微信号</th>
                  <th>最新进展</th><th>业务信息</th><th>跟进状态</th><th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredContacts.map(contact => {
                  const selected = selectedIds.has(contact.id);
                  const latest = latestNote(contact);
                  const name = contact.remarkName || contact.nickname || '未命名客户';
                  return (
                    <tr key={contact.id} className="table-row" data-selected={selected}
                      onClick={event => { if (isCardClick(event)) handleCard(contact); }}>
                      <td>{selectContact(contact,selected)}</td>
                      <td>
                        <Button variant="plain" className="wb-directory-name" title={name} onClick={() => handleCard(contact)}>
                          <WorkbenchAvatar name={name} />
                          <span className="truncate">{name}
                            {contact.remarkName && contact.nickname && contact.remarkName !== contact.nickname &&
                              <small className="truncate">{contact.nickname}</small>}
                          </span>
                        </Button>
                      </td>
                      <td>{contact.wxid ? <WechatId value={contact.wxid}/> : '—'}</td>
                      <td>
                        {latest ? <>
                          <ExpandableText text={latest.content} lines={2}/>
                          {latest.date && <time dateTime={latest.date}>{latest.date}</time>}
                        </> : <span>无记录</span>}
                      </td>
                      <td>{contact.dealProducts?.length || contact.intentProducts?.length
                        ? <ContactProducts contact={contact}/> : '—'}</td>
                      <td><FollowStatus contact={contact}/></td>
                      <td>{deleteContact(contact)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
