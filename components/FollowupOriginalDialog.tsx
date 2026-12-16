import "../v28-intake.css";
import React from 'react';
import type {ProgressRecord} from '../types';
import WorkspaceDialog from './WorkspaceDialog';import Tag from './ui/Tag';
export default function FollowupOriginalDialog({record,onClose}:{record:ProgressRecord;onClose:()=>void}){
 const title=record.chat?.source==='audio'?'录音原文':record.chat?.source==='mixed'?'沟通原文':'聊天原话';
 return <WorkspaceDialog title={title} subtitle={record.date} size="chat" className="wb-intake intake-original" onClose={onClose}><div className="followup-original-messages">{record.chat?.messages?.length?record.chat.messages.map((m,i)=><div data-speaker={m.speaker} key={m.id+'-'+i}><header><strong>{m.speaker==='self'?'我':m.speaker==='customer'?'客户':record.chat?.source==='audio'?'未区分说话人':'待核对'}</strong>{m.time&&<time>{m.time}</time>}{m.reviewRequired&&<Tag tone="amber">原文待核对</Tag>}</header><p className="whitespace-pre-wrap break-words">{m.text}</p></div>):<p className="whitespace-pre-wrap">{record.chat?.transcript}</p>}</div></WorkspaceDialog>;
}
