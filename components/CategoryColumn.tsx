import Button, {IconButton} from './ui/Button';
import {SearchInput} from './ui/Input';
import {personMatches, personNamed} from './ui/ClientPicker';
import {WorkbenchAvatar} from './WorkbenchAvatar';
import {boardCardId,contactNameKey} from '../services/contactIdentity';
import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Category, Contact } from '../types';
import ContactCard, { type BoardReminder } from './ContactCard';
import { GripVertical, Plus, X, UserPlus } from 'lucide-react';

interface CategoryColumnProps {
  category: Category | null;
  contacts: Contact[];
  count: number;
  query: string;
  reminders: ReadonlyMap<string, BoardReminder>;
  isOver?: boolean;
  isFiltered?: boolean;
  onContactClick: (contact: Contact) => void | Promise<void>;
  onStatusChange: (contactId: string, status: 'idle' | 'following') => void | Promise<void>;
  onRemoveFromFollowUp: (contactId: string) => void | Promise<void>;
  onAddToFollowUp?: (contactId: string, categoryId: string) => void | Promise<void>;
  onQuickCreateContact?: (name: string, categoryId: string) => void | Promise<void>;
  availableContacts?: Contact[];
  onFilterClick: () => void | Promise<void>;
  isUncategorized?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

const CategoryColumn: React.FC<CategoryColumnProps> = ({
  category,
  contacts,
  count,
  query,
  reminders,
  isOver,
  isFiltered,
  onContactClick,
  onStatusChange,
  onRemoveFromFollowUp,
  onAddToFollowUp,
  onQuickCreateContact,
  availableContacts = [],
  onFilterClick,
  isUncategorized,
  dragHandleProps
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const droppableId = isUncategorized ? '__uncategorized__' : `category-${category?.id}`;

  const { setNodeRef, isOver: isDropOver } = useDroppable({
    id: droppableId,
  });

  const name = isUncategorized ? '未分类' : category!.name;
  // Keep the full membership for add/duplicate checks while the view is narrowed.
  const visible = query ? contacts.filter(contact => personMatches(contact, query)) : contacts;

  const targetCategoryId=isUncategorized?'__uncategorized__':category!.id;
  const perform=async(work:()=>void|Promise<void>)=>{if(saving)return;setSaving(true);setError('');try{await work();setIsAdding(false);setSearchQuery('');}catch(e){setError(e instanceof Error?e.message:'分类未保存，请重试。');}finally{setSaving(false);}};
  const handleAddContact=(id:string)=>perform(()=>onAddToFollowUp?.(id,targetCategoryId));
  const handleQuickCreate=()=>{if(searchQuery.trim())return perform(()=>onQuickCreateContact?.(searchQuery.trim(),targetCategoryId));};

  const key = contactNameKey(searchQuery);
  const members = new Set(isAdding ? contacts.map(c => c.id) : []);
  const candidates = !isAdding ? [] : availableContacts.filter(c =>
    !members.has(c.id) && personMatches(c, key)
  );
  // Keep an exact match above the ten suggestions even in a large directory.
  const exact = key ? candidates.filter(c => personNamed(c, key)) : [];
  const suggestions = exact.length ? [...exact, ...candidates.filter(c => !personNamed(c, key))] : candidates;
  const canCreate = isAdding && !!key && !!onQuickCreateContact && !exact.length &&
    !contacts.some(c => personNamed(c, key));

  return (
    <div
      style={{ "--board-accent": category?.color || "#98a2b3" } as React.CSSProperties}
      data-category-id={isUncategorized?'__uncategorized__':category?.id}
      ref={setNodeRef}
      className="wb-lane"
      data-over={Boolean(isOver || isDropOver)}
      data-filtered={!!isFiltered}
    >
      <div className="wb-lane-head">
        <Button variant="plain" className="wb-lane-label" aria-pressed={!!isFiltered}
          title={name} onClick={onFilterClick}>
          <span className="wb-dot" aria-hidden="true" />
          <span className="truncate">{name}</span>
          <span className="wb-lane-count" title="当前筛选下跟进中的客户数">{query ? visible.length : count}</span>
        </Button>
        {dragHandleProps && (
          <IconButton {...dragHandleProps} className="wb-lane-handle" title="拖拽排序栏目" aria-label="拖拽排序栏目">
            <GripVertical size={15} aria-hidden="true" />
          </IconButton>
        )}
        {onAddToFollowUp && (
          <IconButton disabled={saving} onClick={() => { setIsAdding(!isAdding); setError(''); }}
            aria-expanded={isAdding} title="添加联系人" aria-label={`添加联系人到${name}`}>
            <Plus size={16} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {/* 添加联系人面板 */}
      {isAdding && (
        <div className="wb-lane-add">
          <div className="flex gap-2 mb-2">
            <div className="relative flex-1 min-w-0">
              <SearchInput
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜索联系人…" disabled={saving}
                autoFocus
              />
            </div>
            <IconButton
              disabled={saving} aria-label="关闭添加联系人" onClick={() => { setIsAdding(false); setSearchQuery('');setError(''); }}
              className="text-gray-400 hover:text-gray-600"
            >
              <X size={14} />
            </IconButton>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1">
            {suggestions.slice(0, 10).map(contact => (
              <Button
                key={contact.id}
                disabled={saving} onClick={() => handleAddContact(contact.id)}
                className="w-full text-left px-2 py-1.5 text-xs hover:bg-gray-100 rounded transition-colors flex items-center gap-2" variant="plain"
              >
                <WorkbenchAvatar name={contact.remarkName || contact.nickname}/>
                <span className="truncate">{contact.remarkName || contact.nickname}</span>
              </Button>
            ))}
            {!suggestions.length && !canCreate && (
              <p className="text-xs text-gray-500 text-center py-2">{key ? '已在此分类' : '无更多联系人'}</p>
            )}
          </div>
          {canCreate && (
            <Button disabled={saving} onClick={handleQuickCreate}
              className="w-full text-left px-2 py-2 text-xs hover:bg-gray-100 rounded transition-colors flex items-center gap-2" variant="plain"
            >
              <UserPlus size={14} className="shrink-0" />
              <span className="min-w-0 truncate">新增联系人「{searchQuery.trim()}」</span>
            </Button>
          )}
        </div>
      )}

      {saving&&<p role="status" className="px-3 py-2 text-xs text-gray-500">正在保存…</p>}
      {error&&<p role="alert" className="px-3 py-2 text-xs text-danger-600">{error}</p>}
      <div className="wb-lane-list">
        <SortableContext
          items={visible.map(c => boardCardId(c.id,targetCategoryId))}
          strategy={verticalListSortingStrategy}
        >
          {visible.length === 0 ? (
            <p className="wb-lane-empty">{query ? '没有匹配的客户' : '暂无联系人'}</p>
          ) : (
            visible.map(contact => (
              <ContactCard
                key={contact.id}
                contact={contact}
                reminder={reminders.get(contact.id)}
                sortableId={boardCardId(contact.id,targetCategoryId)}
                removalLabel={isUncategorized?'移出工作台':'移出此分类'}
                onClick={() => onContactClick(contact)}
                onStatusChange={status => onStatusChange(contact.id, status)}
                onRemoveFromFollowUp={id=>perform(()=>onRemoveFromFollowUp(id))}
              />
            ))
          )}
        </SortableContext>
      </div>
    </div>
  );
};

export default CategoryColumn;
