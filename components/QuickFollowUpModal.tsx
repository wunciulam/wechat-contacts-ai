import React, { useState } from 'react';
import WorkspaceDialog from './WorkspaceDialog';
import Segmented from './ui/Segmented';
import Select from './ui/Select';
import Field from './ui/Field';
import FollowupResultForm from './FollowupResultForm';
import type { Contact, ProgressRecord, FollowUpSave } from '../types';
import type { FollowupBundle } from '../services/followupMutation';
import { QuickFollowUpForm } from './QuickFollowUpForm';

type FollowUpMethod = 'audio' | 'chat' | 'manual';
type BundleSave = (id: string, bundle: FollowupBundle) => Promise<Contact>;

interface QuickFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  contacts: Contact[];
  /** 编辑既有记录时沿用原表单 */
  onSave: FollowUpSave;
  /** 新建跟进时使用与客户详情页一致的写跟进表单 */
  onSaveBundle: BundleSave;
  initialContactId?: string;
  initialRecord?: ProgressRecord;
  audioPanel?: React.ReactNode;
  chatPanel?: React.ReactNode;
}

const QuickFollowUpModal: React.FC<QuickFollowUpModalProps> = ({
  isOpen, onClose, contacts, onSave, onSaveBundle, initialContactId, initialRecord,
  audioPanel, chatPanel,
}) => {
  const [saving,setSaving]=useState(false);
  const [method,setMethod]=useState<FollowUpMethod>('manual');
  const [contactId,setContactId]=useState(initialContactId || '');
  if (!isOpen) return null;

  if (initialRecord) {
    return (
      <WorkspaceDialog title="编辑跟进记录" compact mobileFullscreen mobileBack closeDisabled={saving} onClose={()=>{if(!saving)onClose();}}>
        <QuickFollowUpForm contacts={contacts} onSave={onSave} onSaved={onClose} onSavingChange={setSaving} initialContactId={initialContactId} initialRecord={initialRecord} onCancel={onClose}/>
      </WorkspaceDialog>
    );
  }

  const contact = contacts.find((item) => item.id === contactId);

  return (
    <WorkspaceDialog title="快速记录跟进" compact mobileFullscreen mobileBack bodyClassName="min-h-0 flex-1 overflow-y-auto p-0" onClose={onClose}>
      <div className="px-5 pt-4">
      <Segmented
        fill
        kind="toggle"
        size="sm"
        ariaLabel="跟进方式"
        value={method}
        onChange={(id) => setMethod(id as FollowUpMethod)}
        options={[
          { id: 'audio', label: '导入录音' },
          { id: 'chat', label: '导入聊天' },
          { id: 'manual', label: '写跟进' },
        ]}
      />
      </div>
      <div>
        {method === 'audio' && (audioPanel || (
          <p className="text-sm text-gray-500">导入录音功能未就绪。</p>
        ))}
        {method === 'chat' && (chatPanel || (
          <p className="text-sm text-gray-500">导入聊天功能未就绪。</p>
        ))}
        {method === 'manual' && (
          <div className="px-5 py-4 space-y-5">
            {!contact && (
              <Field label="关联客户">
                <Select
                  searchable
                  placeholder="选择客户"
                  value={contactId}
                  onValueChange={(id) => setContactId(id)}
                >
                  {contacts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.remarkName || item.nickname}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {contact ? (
              <div key={contact.id}>
                <FollowupResultForm
                  contact={contact}
                  onSave={onSaveBundle}
                  onClose={onClose}
                  onSaved={() => onClose()}
                />
              </div>
            ) : (
              <p className="text-sm text-gray-500">先选择客户，再填写沟通日期、方式与结果。</p>
            )}
          </div>
        )}
      </div>
    </WorkspaceDialog>
  );
};
export default QuickFollowUpModal;
