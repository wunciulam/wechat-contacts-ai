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
// Local fixtures exercise the reference density, multiple policies and the undated queue.
// Never patch a saved account, and never pad real lists with sample rows.
const customer = id => contacts.find(c=>c.id === 'preview-' + id)!
const demoTask = (id, date, content) => customer(id).progressHistory.push({
  id:'demo-'+id+'-'+date, kind:'task',date,content,completed:false
})
demoTask('zhang', today, '核对缴费账户信息')
demoTask('zhao', today, '确认教育金领取时间')
demoTask('zhao', '', '整理教育金补充资料')
const second = customer('chen').policies[1]
second.payments[0] = { ...second.payments[0], date:d(3), status:'未缴费' }
const zhou=customer('zhou')
zhou.policies.push({...customer('li').policies[0], id:'policy-zhou-5',policyNumber:'BB0000000005',
  applicant:zhou.remarkName, insured:zhou.remarkName, productName:'康宁定期寿险',premium:'5800',
  payments:[{date:d(12),amount:'5800',status:'未缴费'}],paymentBank:'',paymentAccount:''})
const tones=['#517ce1','#a37ad6','#24ae90','#D99648']
const categories=createPreviewCategories().map((c,i)=>({...c,color:tones[i] || c.color}))
const tag_groups_v1 = {
  groups: [{ id: 'needs', name: '保障需求' }, { id: 'relation', name: '客户关系' }],
  tags: [
    ...['医疗险','重疾险','家庭保障','养老金','教育金','储蓄险'].map(name => ({name, groupId: 'needs'})),
    ...['转介绍','高潜客户'].map(name => ({name, groupId: 'relation'})),
  ],
}
fs.writeFileSync('.followup-workbench-data.local',JSON.stringify({contacts,categories,tag_groups_v1,renewal_v1:{policies:migrate(contacts),imports:[],settings:{enabled:false,time:'09:00',email:''}}}),{flag:'wx',mode:0o600})
