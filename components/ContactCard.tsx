import React from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowUpRight, Bell, CalendarDays, Clock, GripVertical, MoreHorizontal, Trash2 } from 'lucide-react';
import { Contact } from '../types';
import { notes, tasks, daysBetween } from '../services/followupDomain';
import { today } from '../services/renewal';
import Button, { IconButton } from './ui/Button';
import CustomerTags from './CustomerTags';
import ExpandableText from './ExpandableText';
import { WorkbenchAvatar } from './WorkbenchAvatar';

export interface BoardReminder {
  type: 'payment' | 'renewal';
  date: string;
  estimated?: boolean;
}

interface ContactCardProps {
  contact: Contact;
  sortableId?: string;
  reminder?: BoardReminder;
  removalLabel?: string;
  isDragging?: boolean;
  isOverlay?: boolean;
  onClick: () => void;
  onStatusChange: (status: 'idle' | 'following') => void;
  onRemoveFromFollowUp?: (contactId: string) => void;
}

function BoardDeadline({ item }: { item: BoardReminder }) {
  const delta = daysBetween(today(), item.date);
  if (!Number.isFinite(delta)) return null;
  const payment = item.type === 'payment';
  const label = delta < 0
    ? (payment ? '缴费日已过' : '已到期') + ' ' + (-delta) + ' 天'
    : delta === 0 ? (payment ? '今天缴费' : '今天到期')
    : (payment ? '缴费还剩' : '到期还剩') + ' ' + delta + ' 天';
  return (
    <span className="wb-deadline" data-urgent={delta <= 7} title={item.date}>
      <Bell size={13} aria-hidden="true" />
      <span>{item.estimated ? '预计' : ''}{label}</span>
    </span>
  );
}

const ContactCard: React.FC<ContactCardProps> = ({
  contact, sortableId, reminder, removalLabel = '移出工作台', isDragging, isOverlay,
  onClick, onRemoveFromFollowUp,
}) => {
  const {
    attributes, listeners, setNodeRef, setActivatorNodeRef,
    transform, transition, isDragging: sorting,
  } = useSortable({ id: sortableId || contact.id, disabled: !!isOverlay });

  const name = contact.remarkName || contact.nickname || '未命名客户';
  const latest = notes(contact)[0];
  const upcoming = tasks(contact).sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999') || a.id.localeCompare(b.id)
  )[0];
  const record = upcoming || latest;
  const DateIcon = upcoming ? CalendarDays : Clock;
  const [showInfo, setShowInfo] = React.useState(false);
  const isCardSurface = (e: React.SyntheticEvent) => {
    const el = e.target as HTMLElement;
    return e.currentTarget.contains(el) && !el.closest('button, [role="dialog"]');
  };

  return (
    <div
      data-contact-id={contact.id}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="wb-tile"
      data-dragging={!!isDragging || sorting}
      data-overlay={!!isOverlay}
      onClick={e => { if (isCardSurface(e)) onClick(); }}
      onPointerDown={e => {
        // A swipe on the card scrolls normally on touch devices; only the grip
        // initiates a touch drag. Desktop users can still pick up the whole card.
        if (e.pointerType !== 'touch' && isCardSurface(e)) listeners?.onPointerDown?.(e);
      }}
    >
      <div className="wb-tile-head">
        <Button variant="plain" className="wb-tile-customer" title={name} onClick={onClick}
          onPointerDown={e => { if (e.pointerType !== 'touch') listeners?.onPointerDown?.(e); }}>
          <WorkbenchAvatar name={name} />
          <span className="truncate">{name}</span>
        </Button>
        {onRemoveFromFollowUp && !isOverlay && (
          <Popover.Root open={showInfo} onOpenChange={setShowInfo}>
            <Popover.Trigger asChild>
              <IconButton className="wb-tile-more" aria-label={name + '的更多操作'} title="客户标签与更多操作">
                <MoreHorizontal size={16} aria-hidden="true" />
              </IconButton>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content sideOffset={6} align="end" collisionPadding={16}
                className="ui-popover wb-tile-extra" aria-label={name + '的更多操作'}>
                <strong>{name}</strong>
                <CustomerTags tags={contact.tags} />
                {latest && (
                  <div className="wb-tile-note">
                    <p>最近跟进 · {latest.date}</p>
                    <ExpandableText text={latest.content} lines={3} />
                  </div>
                )}
                <Button variant="plain" className="wb-tile-remove" onClick={() => {
                  setShowInfo(false);
                  onRemoveFromFollowUp(contact.id);
                }}>
                  <Trash2 size={14} aria-hidden="true" /> {removalLabel}
                </Button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
        <IconButton ref={setActivatorNodeRef} {...attributes} {...listeners}
          aria-label={'拖动' + name + '到其他分类'} title="拖动到其他分类" className="wb-tile-grip">
          <GripVertical size={14} aria-hidden="true" />
        </IconButton>
      </div>

      <ExpandableText text={record?.content || '暂无跟进记录'} lines={1} />
      <div className="wb-tile-meta">
        <span className="wb-event-date" title={upcoming ? '待办日期' : '最近跟进'}>
          <DateIcon size={14} aria-hidden="true" />
          <span className="sr-only">{upcoming ? '待办日期' : '最近跟进'}</span>
          {record?.date ? <time dateTime={record.date}>{record.date}</time> : '待安排'}
        </span>
        {reminder ? <BoardDeadline item={reminder} /> : <ArrowUpRight size={14} aria-hidden="true" />}
      </div>
    </div>
  );
};

export default ContactCard;
