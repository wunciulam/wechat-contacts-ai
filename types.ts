import type {MingyaFinancial} from './services/mingyaFinancial';

export interface ChatMessage {
  id: string; date: string; time: string; speaker: 'customer' | 'self' | 'unknown'; text: string; confidence?: number; source?: number; reviewRequired?:boolean; dateLabel?:string; dateInferred?:boolean; timeInferred?:boolean;
}

export interface FollowupAnalysis {
  stage: string; blocker: string; explanation: string; nextAction: string; script: string;
  evidence: { recordId: string; quote: string }[];
  opportunity?: { type: 'follow' | 'reactivate'; reason: string; trigger?: 'question' | 'material' | 'appointment' | 'activation'; date?: string; evidenceIds: string[] };
  todos?: FollowupTodo[];
  doNotContact?: boolean; generatedAt: string; revision: string;
}

export interface FollowupTodo {
  content: string;
  dueDate?: string;
  evidence: { recordId: string; quote: string }[];
}

export interface FollowupRules { unanswered: number; following: number; paused: number }

export interface ChatFollowup {
  transcript: string;
  messages?: ChatMessage[];
  source?: 'chat' | 'audio' | 'mixed';
  note?: string;
  analysis?: {
    stage: string;
    blocker: string;
    evidence: number[];
  };
  nextAction?: { text: string; dueDate?: string };
}

export interface ProgressRecord {
  kind?: 'communication' | 'task';
  channel?: 'wechat' | 'phone' | 'meeting' | 'attempt' | 'internal';
  taskId?: string;
  sourceRecordId?: string;
  completedAt?: string;
  id: string;
  date: string;
  content: string;
  completed?: boolean;
  updatedAt?: string;
  chat?: ChatFollowup;
}

export type FollowUpSave = (contactId:string|null,date:string,content:string,status:'following'|'idle',newContactName?:string,existingRecordId?:string,completed?:boolean,requestId?:string,newContactId?:string)=>Promise<string>;

export interface MingyaPerson {
  name: string; idCard: string; phone: string; birthday: string; sex: string; address: string; share: string; order: string;
}
export interface MingyaPolicyData extends Partial<MingyaFinancial> {
  coveragePeriod?: string; expiryDate?: string; insuranceType?: string;
  paymentBank?: string; paymentAccount?: string;
  key: string; captureId?: string; capturedAt: string; policyId: string; policyIndexId: string; companyId: string;
  currency: string; rawStatus: string; endDate: string; nextPayDate: string; nextPremium: string;
  applicant: MingyaPerson; insureds: MingyaPerson[]; beneficiaries: MingyaPerson[];
  risks: { name:string; premium:string; coverage:string; main:boolean; paymentPeriod:string; insurancePeriod:string; effectiveDate:string; endDate:string; state:string; insureds:string[] }[];
}

export interface NonRenewalDecision { note: string; at: string }

export interface Policy {
  nonRenewal?: NonRenewalDecision | null;
  renewedAtExpiryDate?: string | null;
  renewalConfirmedAt?: string | null;
  renewalHistory?: { date: string; at?: string }[];
  id: string;
  policyNumber: string;
  applicationNumber?: string;
  productName: string;
  company: string;
  premium: string;
  effectiveDate: string;
  status: string;
  applicant: string;
  insured: string;
  paymentYears?: string;
  paymentFrequency?: string;
  insuranceLevy?: string;
  paymentEndDate?: string;
  nextPayDate?: string;
  coveragePeriod?: string;
  expiryDate?: string;
  insuranceType?: string;
  paymentBank?: string;
  paymentAccount?: string;
  coverage?: string;
  mingya?: MingyaPolicyData;
  fwd?: FwdPolicyData;
  kachabao?: { orderId: string; rawStatus: string };
}

export interface FwdPerson {
  customerInternalId: string;
  name: string;
  phone: string;
  birthday: string;
  sex: string;
  address: string;
}

export interface FwdPolicyData {
  key: string;
  captureId?: string;
  capturedAt: string;
  policyId: string;
  companyId: string;
  currency: string;
  rawStatus: string;
  effectiveDate: string;
  expiryDate: string;
  nextPayDate: string;
  levy?: string;
  applicant: FwdPerson;
  insureds: FwdPerson[];
  beneficiaries: FwdPerson[];
  coverages: { name: string; premium: string; coverage: string; paymentPeriod: string; insurancePeriod: string; effectiveDate: string; endDate: string; state: string; insureds: string[] }[];
  rawCustomer: Record<string, unknown>;
  rawCoverage: Record<string, unknown>;
  rawDetail: Record<string, unknown> | null;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Contact {
  id: string;
  wxid: string;
  nickname: string;
  remarkName: string;
  remarkInfo: string;
  tags: string[];
  avatarUrl?: string;
  addedAt: number;

  phoneNumber?: string;
  idCard?: string;
  address?: string;
  bankAccount?: string;
  birthday?: string;

  lastDate?: string;
  progressHistory?: ProgressRecord[];
  followupAnalysis?: FollowupAnalysis;
  followupSnoozedUntil?: string;
  doNotContact?: boolean;
  progress?: string;

  dealProducts: string[];
  intentProducts: string[];

  policies?: Policy[];

  followUpStatus?: 'idle' | 'following';
  categoryId?: string;
  categoryIds?: string[];
}

// 跟进状态标签映射
export const FOLLOW_UP_STATUS_LABELS: Record<NonNullable<Contact['followUpStatus']>, string> = {
  idle: '暂未跟进',
  following: '跟进中'
};

export type NewContact = Omit<Contact, 'id' | 'addedAt'>;

export interface ExtractedData {
  wxid?: string;
  nickname?: string;
  remarkName?: string;
  remarkInfo?: string;
  tags?: string[]; 
  lastDate?: string;
  progress?: string;
  dealProducts?: string[];
  intentProducts?: string[];
}

export interface ExtractedTableData {
  type: 'customer' | 'policy' | 'mixed';
  items: any[];
}

export interface ExcelCustomerRow {
  序号?: number;
  '客户姓名'?: string;
  '证件号'?: string;
  '出生日期'?: string;
  '手机号'?: string;
  '地址'?: string;
  '银行账号'?: string;
  '保单数量'?: number;
  '首期保费合计'?: number;
}

export interface ExcelPolicyRow {
  '险种管理部门'?: string;
  '产品名称'?: string;
  '生效日期'?: string;
  '投保人姓名'?: string;
  '被保人'?: string;
  '保单状态'?: string;
  '保费'?: string;
  '保险公司'?: string;
  '保单号'?: string;
  '投保单号'?: string;
  '分拣号'?: string;
  '产品编码'?: string;
  '交单日期'?: string;
  '回执日期'?: string;
  '回执操作方式'?: string;
  '手机号'?: string;
  '有无照会记录'?: string;
  '有无委托协议号'?: string;
  '保费过期未付后续处理方式'?: string;
  '缴费年限'?: string;
  '险种类型'?: string;
  '保额'?: string;
}
