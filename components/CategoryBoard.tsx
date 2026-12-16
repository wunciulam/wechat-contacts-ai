import { SearchInput } from './ui/Input';
import { AddMissingContact, ContactDirectory, personMatches } from './ui/ClientPicker';
import { reminderItems, reminderGroups } from './RenewalReminderPanel';
import { getRenewalSnapshot, subscribeRenewalSnapshot } from '../services/renewalCache';
import { mergePolicies, migrate } from '../services/renewal';
import { isPreviewDataMode } from '../services/previewData';
import type { ProgressRecord } from '../types';
import Button, {IconButton} from './ui/Button';
import {PageHeader} from './PageHeader';
import {categoryIds,parseBoardCardId,contactNameKey} from '../services/contactIdentity';
import React, { useState, useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Category, Contact } from '../types';
import CategoryColumn from './CategoryColumn';
import ContactCard, { type BoardReminder } from './ContactCard';
import { Rows3, Settings } from 'lucide-react';

// A category moves over slots in the grid. A customer moves between categories,
// not between other people's cards. Keep all empty lanes valid drop targets.
const boardCollision: CollisionDetection = (args) => {
  const movingCategory = String(args.active.id).startsWith('category-sort-');
  const lanes = args.droppableContainers.filter(({ id }) =>
    movingCategory ? String(id).startsWith('category-sort-')
      : String(id).startsWith('category-sort-') || id === '__uncategorized__',
  );
  const targets = { ...args, droppableContainers: lanes };
  return args.pointerCoordinates ? pointerWithin(targets) : closestCorners(targets);
};

interface CategoryBoardProps {
  embedded?: boolean;
  contacts: Contact[];
  categories: Category[];
  filterTags: Set<string>;
  followUpFilter: 'idle' | 'following' | null;
  categoryFilter: string | null;
  onContactClick: (contact: Contact) => void;
  onStatusChange: (contactId: string, status: 'idle' | 'following') => void;
  onContactMove: (contactId: string, newCategoryId: string | null, source?:string) => void | Promise<void>;
  onRemoveFromFollowUp: (contactId: string, categoryId?:string) => void | Promise<void>;
  onAddToFollowUp: (contactId: string, categoryId: string) => void | Promise<void>;
  onQuickCreateContact: (name: string, categoryId: string) => void | Promise<void>;
  onCategoryFilter: (categoryId: string | null) => void;
  onCategoryReorder: (categories: Category[]) => void;
  onOpenCategoryManager: () => void;
  onImportChat: () => void;
  onImportAudio?: () => void;
  onCompleteChatTask: (contactId: string, record: ProgressRecord) => Promise<void>;
}

interface SortableCategoryColumnProps {
  category: Category;
  contacts: Contact[];
  count: number;
  query: string;
  reminders: ReadonlyMap<string, BoardReminder>;
  isOver?: boolean;
  isFiltered?: boolean;
  onContactClick: (contact: Contact) => void;
  onStatusChange: (contactId: string, status: 'idle' | 'following') => void;
  onRemoveFromFollowUp: (contactId: string, categoryId?:string) => void | Promise<void>;
  onAddToFollowUp: (contactId: string, categoryId: string) => void | Promise<void>;
  onQuickCreateContact: (name: string, categoryId: string) => void | Promise<void>;
  availableContacts: Contact[];
  onFilterClick: () => void;
}

const SortableCategoryColumn: React.FC<SortableCategoryColumnProps> = ({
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
  availableContacts,
  onFilterClick
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: `category-sort-${category.id}` });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`category-sortable-column ${isDragging ? 'opacity-50' : ''}`}
    >
      <CategoryColumn
        category={category}
        contacts={contacts}
        count={count}
        query={query}
        reminders={reminders}
        isOver={isOver}
        isFiltered={isFiltered}
        onContactClick={onContactClick}
        onStatusChange={onStatusChange}
        onRemoveFromFollowUp={id=>onRemoveFromFollowUp(id,category.id)}
        onAddToFollowUp={onAddToFollowUp}
        onQuickCreateContact={onQuickCreateContact}
        availableContacts={availableContacts}
        onFilterClick={onFilterClick}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
};

const CategoryBoard: React.FC<CategoryBoardProps> = ({ embedded = false,
  contacts,
  categories,
  filterTags,
  followUpFilter,
  categoryFilter,
  onContactClick,
  onStatusChange,
  onContactMove,
  onRemoveFromFollowUp,
  onAddToFollowUp,
  onQuickCreateContact,
  onCategoryFilter,
  onCategoryReorder,
  onOpenCategoryManager,
  onImportChat,
  onImportAudio,
  onCompleteChatTask,
}) => {
  const [query, setQuery] = useState('');
  const [compact, setCompact] = useState(false);
  const term = contactNameKey(query);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [moveError,setMoveError]=useState('');
  const [movePending,setMovePending]=useState(false);
  // 自动显示所有跟进中的联系人（不需要 categoryId）
  const filteredContacts = useMemo(() => {
    return contacts.filter(c => {
      // 只显示跟进中的联系人
      const isFollowing = c.followUpStatus === 'following';
      const matchesTags = filterTags.size === 0 || c.tags.some(tag => filterTags.has(tag));
      return isFollowing && matchesTags;
    });
  }, [contacts, filterTags]);

  // Reuse the workbench's read-only policy projection. Do not infer a
  // relationship by name, and never issue a request for a second snapshot.
  const [snapshot, setSnapshot] = useState(() => isPreviewDataMode() ? undefined : getRenewalSnapshot());
  React.useEffect(() => {
    if (isPreviewDataMode()) return;
    const unsubscribe = subscribeRenewalSnapshot(setSnapshot);
    setSnapshot(getRenewalSnapshot());
    return unsubscribe;
  }, []);
  const reminders = useMemo(() => {
    const visible = new Set(contacts.map(c => c.id));
    const existing = (snapshot?.policies || []).filter(p =>
      visible.has(p.applicantId || '') || visible.has(p.insuredId || '')
    );
    const data = mergePolicies(existing, migrate(contacts));
    const groups = reminderGroups(reminderItems(data), contacts);
    const byContact = new Map<string, BoardReminder>();
    for (const { contact, items } of groups) {
      if (contact && items.length) byContact.set(contact.id, items[0]);
    }
    return byContact;
  }, [snapshot, contacts]);

  // Resolve against all real people, including those hidden by a tag filter.
  const availableContacts = React.useContext(ContactDirectory)?.contacts ?? contacts;

  const contactsByCategory = useMemo(() => {
    const groups: Record<string, Contact[]> = {};
    categories.forEach(cat => {
      groups[cat.id] = [];
    });
    groups['__uncategorized__'] = [];
    filteredContacts.forEach(contact => {
      const ids=categoryIds(contact).filter(id=>categories.some(c=>c.id===id));
      for(const key of ids.length?ids:['__uncategorized__'])groups[key].push(contact);
    });
    return groups;
  }, [filteredContacts, categories]);

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    categories.forEach(cat => {
      result[cat.id] = contactsByCategory[cat.id]?.length || 0;
    });
    result['__uncategorized__'] = contactsByCategory['__uncategorized__']?.length || 0;
    return result;
  }, [categories, contactsByCategory]);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const activeId = String(active.id);
    if (activeId.startsWith('category-sort-')) {
      const categoryId = activeId.replace('category-sort-', '');
      setActiveCategory(categories.find(c => c.id === categoryId) || null);
      return;
    }

    const contact = filteredContacts.find(c => c.id === parseBoardCardId(activeId)?.contactId);
    if (contact) {
      setActiveContact(contact);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event;
    setOverId(over?.id as string || null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveContact(null);
    setActiveCategory(null);
    setOverId(null);

    if (!over) return;

    const activeId = String(active.id);
    const overId = over.id as string;

    if (activeId.startsWith('category-sort-') && overId.startsWith('category-sort-')) {
      const activeCategoryId = activeId.replace('category-sort-', '');
      const overCategoryId = overId.replace('category-sort-', '');
      const oldIndex = categories.findIndex(c => c.id === activeCategoryId);
      const newIndex = categories.findIndex(c => c.id === overCategoryId);

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        onCategoryReorder(arrayMove(categories, oldIndex, newIndex));
      }
      return;
    }

    if (activeId.startsWith('category-sort-')) return;

    const card=parseBoardCardId(activeId);if(!card)return;
    const contactId=card.contactId;
    let newCategoryId: string | null = null;

    if (overId === '__uncategorized__') {
      newCategoryId = null;
    } else if(overId.startsWith('category-sort-')) {
      newCategoryId=overId.replace('category-sort-','');
    } else if (overId.startsWith('category-')) {
      newCategoryId = overId.replace('category-', '');
    } else {
      const target=parseBoardCardId(overId);if(!target)return;newCategoryId=target.category==='__uncategorized__'?null:target.category;
    }
    setMoveError('');
    if(card.category!==(newCategoryId||'__uncategorized__')){setMovePending(true);Promise.resolve(onContactMove(contactId,newCategoryId,card.category)).catch(e=>setMoveError(e instanceof Error?e.message:'分类未保存，请重试。')).finally(()=>setMovePending(false));}

  };

  return (
    <div className="wb-board flex-1 h-full min-h-0 flex flex-col overflow-hidden" data-compact={compact}>
      {movePending&&<p role="status" className="px-5 py-3 text-sm text-gray-500">正在保存分类…</p>}
      {moveError&&<p role="alert" className="px-5 py-3 text-sm text-danger-600">{moveError}</p>}
      {!embedded && <div className="shrink-0 border-b border-gray-100 bg-white"><PageHeader compactActions title="跟进工作台" count={filteredContacts.length} actionButton={<div className="flex items-center gap-2">{onImportAudio&&<Button variant="secondary" size="sm" onClick={onImportAudio}>导入录音</Button>}<Button variant="secondary" size="sm" onClick={onImportChat}>导入聊天</Button><IconButton onClick={onOpenCategoryManager} className="" aria-label="管理分类" title="管理分类"><Settings size={20}/></IconButton></div>}/></div>}


      <DndContext
        sensors={sensors}
        collisionDetection={boardCollision}
        onDragCancel={() => { setActiveCategory(null); setActiveContact(null); setOverId(null); }}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="category-board-scroll">
          <div className="wb-board-tools">
            <SearchInput aria-label="搜索客户" placeholder="搜索客户" value={query}
              onChange={e => setQuery(e.target.value)} />
            <Button variant="plain" className="wb-density" aria-pressed={compact}
              onClick={() => setCompact(value => !value)}>
              <Rows3 size={14} aria-hidden="true" />
              {compact ? '标准显示' : '紧凑显示'}
            </Button>
          </div>
          {term && !filteredContacts.some(c => personMatches(c, term)) && (
            <div className="px-4 pb-4">
              <AddMissingContact query={query} onSelect={person => {
                setQuery("");
                onContactClick(person);
              }} />
            </div>
          )}
          <div className="category-board-columns">
            <SortableContext
              items={categories.map(category => `category-sort-${category.id}`)}
              strategy={rectSortingStrategy}
            >
              {categories.map(category => (
                <SortableCategoryColumn
                  key={category.id}
                  category={category}
                  contacts={contactsByCategory[category.id] || []}
                  count={counts[category.id]}
                  query={term}
                  reminders={reminders}
                  isOver={overId === `category-sort-${category.id}`}
                  isFiltered={categoryFilter === category.id}
                  onContactClick={onContactClick}
                  onStatusChange={onStatusChange}
                  onRemoveFromFollowUp={onRemoveFromFollowUp}
                  onAddToFollowUp={onAddToFollowUp}
                  onQuickCreateContact={onQuickCreateContact}
                  availableContacts={availableContacts}
                  onFilterClick={() => onCategoryFilter(categoryFilter === category.id ? null : category.id)}
                />
              ))}
            </SortableContext>

            <CategoryColumn
              key="__uncategorized__"
              category={null}
              contacts={contactsByCategory['__uncategorized__'] || []}
              count={counts['__uncategorized__']}
              query={term}
              reminders={reminders}
              isOver={overId === '__uncategorized__'}
              isFiltered={categoryFilter === '__uncategorized__'}
              onContactClick={onContactClick}
              onStatusChange={onStatusChange}
              onRemoveFromFollowUp={id=>onRemoveFromFollowUp(id,'__uncategorized__')}
              onAddToFollowUp={onAddToFollowUp}
              onQuickCreateContact={onQuickCreateContact}
              availableContacts={availableContacts}
              onFilterClick={() => onCategoryFilter(categoryFilter === '__uncategorized__' ? null : '__uncategorized__')}
              isUncategorized
            />
          </div>
        </div>

        <DragOverlay>
          {activeContact && (
            <ContactCard
              contact={activeContact}
              reminder={reminders.get(activeContact.id)}
              isOverlay
              onClick={() => {}}
              onStatusChange={() => {}}
              onRemoveFromFollowUp={() => {}}
            />
          )}
          {activeCategory && (
            <div className="wb-category-preview">
              <span style={{ background: activeCategory.color }} />
              {activeCategory.name} · {counts[activeCategory.id]}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
};

export default CategoryBoard;
