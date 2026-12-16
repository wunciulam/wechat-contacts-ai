import {createPreviewContacts,createPreviewCategories} from '../services/previewData'
import {revision,addDays} from '../services/followupDomain'
import {chinaDate} from '../services/chatAnalysis'
import {migrate} from '../services/renewal'
import fs from 'node:fs'
const contacts=createPreviewContacts(),today=chinaDate()
const d=n=>addDays(today,n)
let queue=[0,2,0,0,4,-1]
for(let c of contacts){
 for(let e of c.progressHistory||[])if(e.kind==='task')e.date=d(queue.shift())
 if(c.id==='preview-chen'){
 let a=c.followupAnalysis
 let note=c.progressHistory[0]
 note.date=d(-1);note.content='预算可以接受，但先生担心以后每年都要交这么多。'
 a.opportunity.date=today;a.todos[0].dueDate=today;a.revision=revision(c)
 c.policies[0].payments[0].date=d(2)
 }
 if(c.id==='preview-li')c.policies[0].payments[0].date=d(-1)
 if(c.id==='preview-zhang')c.policies[0].payments[0].date=d(10)
 if(c.id==='preview-wang'){
 const note=c.progressHistory[0]; note.date=d(-3);note.content='上次说等孩子出生再聊，现在可以看看医疗方案了。'
 c.followUpStatus='following'
 c.followupAnalysis={stage:'需求确认',blocker:'新生儿的医疗保障需求还没确认',explanation:'客户想重新讨论家庭医疗预算。',nextAction:'约一次家庭医疗需求沟通',script:'这周哪天方便一起看下孩子和大人的医疗保障？',evidence:[{recordId:note.id,quote:note.content}],opportunity:{type:'reactivate',reason:note.content,trigger:'activation',evidenceIds:[note.id]},generatedAt:new Date().toISOString(),revision:revision(c)}
 }
}
fs.writeFileSync('.followup-workbench-data.local',JSON.stringify({contacts,categories:createPreviewCategories(),renewal_v1:{policies:migrate(contacts),imports:[],settings:{enabled:false,time:'09:00',email:''}}}),{flag:'wx',mode:0o600})
