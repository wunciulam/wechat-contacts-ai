import Button from './ui/Button';
import WorkspaceDialog,{WorkspaceDialogFooter} from './WorkspaceDialog';
import Field from './ui/Field';
import Input from './ui/Input';

import React, { useState } from 'react';
import { Check, Trash2, CheckCircle2, Circle } from 'lucide-react';

interface BatchTagModalProps {
  isOpen: boolean;
  mode: 'add' | 'remove';
  onClose: () => void;
  onConfirm: (tags: string[]) => void;
  existingTags: string[];
  selectedCount: number;
}

const BatchTagModal: React.FC<BatchTagModalProps> = ({
  isOpen,
  mode,
  onClose,
  onConfirm,
  existingTags,
  selectedCount
}) => {
  const [tagInput, setTagInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());

  // Canceled additions must not carry into a subsequent remove operation.
  React.useEffect(() => {
    if (isOpen) {
      setTagInput('');
      setSelectedTags(new Set());
    }
  }, [isOpen,mode]);
  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tagsToProcess = Array.from(selectedTags);
    if (mode==='add' && tagInput.trim() && !selectedTags.has(tagInput.trim())) {
      tagsToProcess.push(tagInput.trim());
    }

    if (tagsToProcess.length > 0 && selectedCount > 0) {
      onConfirm(tagsToProcess);
      setTagInput('');
      setSelectedTags(new Set());
      onClose();
    }
  };

  const toggleTag = (tag: string) => {
    const newSet = new Set(selectedTags);
    if (newSet.has(tag)) {
      newSet.delete(tag);
    } else {
      newSet.add(tag);
    }
    setSelectedTags(newSet);
  };

  return <WorkspaceDialog title={mode==='add'?'批量添加标签':'批量移除标签'} compact onClose={onClose} className="wb-contact-tags" subtitle={`已选 ${selectedCount} 位联系人`}>
        <form id="batch-tag-form" onSubmit={handleSubmit} className="space-y-4">

          {mode === 'add' && (
            <Field className="mb-4" label="新标签（可选）">

              <Input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="例如：重要客户"
                className=""
              />
            </Field>
          )}

          <div>
             <p className="text-xs font-medium text-gray-500 mb-2">选择现有标签</p>
             {existingTags.length === 0 ? (
                 <div className="wb-contact-empty">
                   <p className="text-xs text-gray-500">暂无可选标签</p>
                 </div>
             ) : (
                 <div className="wb-tag-picker">
                     {existingTags.map(tag => {
                       const isSelected = selectedTags.has(tag);
                       return (
                         <Button
                             key={tag}
                             type="button"
                             onClick={() => toggleTag(tag)}
                             aria-pressed={isSelected}
                             variant="plain"
                         >
                             {isSelected ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                             <span>{tag}</span>
                         </Button>
                       );
                     })}
                 </div>
             )}
          </div>
        </form>

        <WorkspaceDialogFooter>
           <Button
             type="button"
             onClick={onClose}
             className="" variant="secondary"
           >
             取消
           </Button>
           <Button
             type="submit" form="batch-tag-form"
             disabled={!selectedCount || (!selectedTags.size && (mode === 'remove' || !tagInput.trim()))}
             variant="primary"
           >
             {mode === 'add' ? <Check size={12} /> : <Trash2 size={12} />}
             {mode === 'add' ? '确认添加' : '确认移除'}
           </Button>
        </WorkspaceDialogFooter>
    </WorkspaceDialog>;
};

export default BatchTagModal;
