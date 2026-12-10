import type {FollowUpSave} from '../types';
import React, {useState} from 'react';
import WorkspaceDialog from './WorkspaceDialog';
import Button from './ui/Button';
import Segmented from './ui/Segmented';
import { MessagesSquare, Mic } from 'lucide-react';
import { Contact, ProgressRecord } from '../types';
import { QuickFollowUpForm } from './QuickFollowUpForm';

type FollowUpMethod = 'manual' | 'audio' | 'chat';

interface QuickFollowUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  contacts: Contact[];
  onSave: FollowUpSave;
  initialContactId?: string;
  initialRecord?: ProgressRecord;
  /** 从快捷添加入口进入时，可切换手动/录音/聊天记录三种跟进方式 */
  allowMethodSwitch?: boolean;
  onImportAudio?: (contactId?: string) => void;
  onImportChat?: (contactId?: string) => void;
}

const QuickFollowUpModal: React.FC<QuickFollowUpModalProps> = ({
  isOpen, onClose, contacts, onSave, initialContactId, initialRecord,
  allowMethodSwitch, onImportAudio, onImportChat,
}) => {
  const [saving,setSaving]=useState(false);
  const [method,setMethod]=useState<FollowUpMethod>('manual');
  if (!isOpen) return null;
  const switchable = Boolean(allowMethodSwitch && !initialRecord);
  const startImport = (kind: FollowUpMethod) => {
    onClose();
    const openImport = kind === 'audio' ? onImportAudio : onImportChat;
    window.setTimeout(() => openImport?.(initialContactId), 0);
  };
  return <WorkspaceDialog title={initialRecord?'编辑跟进记录':'快速记录跟进'} compact mobileFullscreen mobileBack closeDisabled={saving} className={switchable && method !== 'manual' ? 'quick-followup-import-mode' : ''} onClose={()=>{if(!saving)onClose();}}>
    {switchable && (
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
    )}
    <div className={switchable && method !== 'manual' ? 'hidden' : ''}>
      <QuickFollowUpForm contacts={contacts} onSave={onSave} onSaved={onClose} onSavingChange={setSaving} initialContactId={initialContactId} initialRecord={initialRecord} onCancel={onClose}/>
    </div>
    {switchable && method !== 'manual' && (
      <div className="mt-4 space-y-4">
        <div className="surface-inset p-4 text-sm leading-6 text-gray-600">
          {method === 'audio'
            ? '上传这次沟通的录音，AI 会整理出跟进结论和待办。'
            : '导入聊天记录，AI 会整理出跟进结论和待办。'}
        </div>
        <Button variant="primary" className="w-full" onClick={() => startImport(method)}>
          {method === 'audio' ? <><Mic size={18}/>选择录音文件</> : <><MessagesSquare size={18}/>选择聊天记录</>}
        </Button>
      </div>
    )}
  </WorkspaceDialog>;
};
export default QuickFollowUpModal;
