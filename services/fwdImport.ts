import { policyNumberKey } from './policyIdentity';
import { excludedPolicyImport, fwdStatusLabel } from './policyImportRules';
import type { Contact, Policy, FwdPolicyData, FwdPerson } from '../types';

type Json = Record<string, any>;

export interface FwdPayload {
  version: 1;
  status: { complete?: boolean; count?: number; total?: number; finishedAt?: string };
  records: { key?: string; customer: Json; coverage: Json; detail: Json | null }[];
  failures?: Json[];
}
export interface IncomingPolicy { key: string; personKey: string; policy: Policy; applicant: FwdPerson; hasDetail: boolean; }
export interface ImportIssue { key: string; name: string; reason: string; candidates: { id:string; name:string; phone:string }[]; allowNew: boolean; }
export interface ImportPlan {
  contacts: Contact[]; addedContacts: number; updatedContacts: number; addedPolicies: number; updatedPolicies: number;
  unchangedPolicies: number; skippedPolicies: number; filteredPolicies: number; duplicateRows: number; fieldConflicts: number;
  conflicts: { number:string; field:string; existing:string; incoming:string }[];
  issues: ImportIssue[]; rows: { key:string; name:string; number:string; product:string; action:string; contact:string }[];
}
export type Resolutions = Record<string, string>;
export type MergeMode = 'fill' | 'source';

const text = (v: unknown) => v == null ? '' : String(v).trim();
export const normalizeId = (v: unknown) => text(v).replace(/\s/g, '').toUpperCase();
const nameKey = (v: unknown) => text(v).replace(/\s/g, '').toLocaleLowerCase();
const phoneKey = (v: unknown) => text(v).replace(/^\+?86(?=1\d{10}$)/, '').replace(/[\s()-]/g, '');
const identity = (v: unknown) => normalizeId(text(v));
const companyKey = (v: unknown) => normalizeId(v).replace(/[（）()]/g, '');
export const dateKey = (v: unknown) => { const s=text(v),m=s.match(/^(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}` : s.slice(0,10); };
const policyKey = (p: Policy) => policyNumberKey(p.policyNumber) + '|' + companyKey(p.company);
const uuid = () => crypto.randomUUID();
const has = (v: unknown) => v !== undefined && v !== null && text(v) !== '';

// FWD portal uses traditional Chinese; the system stores simplified Chinese. When
// comparing person names for dedup, normalize the Traditional form before matching.
const T2S: Record<string, string> = {
  T2S:' Record<string',
  偉:'伟',
  國:'国',
  華:'华',
  龍:'龙',
  鳳:'凤',
  壽:'寿',
  險:'险',
  應:'应',
  儲:'储',
  蓄:'蓄',
  萬:'万',
  醫:'医',
  療:'疗',
  終:'终',
  身:'身',
  計:'计',
  劃:'划',
  債:'债',
  單:'单',
  繳:'缴',
  費:'费',
  額:'额',
  會:'会',
  員:'员',
  監:'监',
  匯:'汇',
  經:'经',
  營:'营',
  權:'权',
  產:'产',
  稅:'税',
  務:'务',
  報:'报',
  責:'责',
  證:'证',
  書:'书',
  郵:'邮',
  電:'电',
  網:'网',
  總:'总',
  為:'为',
  與:'与',
  於:'于',
  時:'时',
  後:'后',
  過:'过',
  這:'这',
  個:'个',
  來:'来',
  發:'发',
  開:'开',
  關:'关',
  動:'动',
  處:'处',
  歲:'岁',
  稱:'称',
  實:'实',
  現:'现',
  點:'点',
  頁:'页',
  無:'无',
  號:'号',
  車:'车',
  門:'门',
  銀:'银',
  錢:'钱',
  鍾:'钟',
  陳:'陈',
  劉:'刘',
  張:'张',
  黃:'黄',
  楊:'杨',
  謝:'谢',
  鄭:'郑',
  吳:'吴',
  趙:'赵',
  馬:'马',
  鄧:'邓',
  馮:'冯',
  顧:'顾',
  歐:'欧',
  歐陽:'欧阳',
  陸:'陆',
  樑:'梁',
  梁:'梁',
  葉:'叶',
  范:'范',
  蔣:'蒋',
  蔡:'蔡',
  余:'余',
  許:'许',
  傅:'傅',
  杜:'杜',
  丁:'丁',
  沈:'沈',
  任:'任',
  姜:'姜',
  崔:'崔',
  譚:'谭',
  龔:'龚',
  程:'程',
  薛:'薛',
  湯:'汤',
  潘:'潘',
  林:'林',
  田:'田',
  袁:'袁',
  董:'董',
  于:'于',
  胡:'胡',
  柯:'柯',
  盧:'卢',
  莫:'莫',
  房:'房',
  裘:'裘',
  繆:'缪',
  韓:'韩',
  紀:'纪',
  溫:'温',
  賀:'贺',
  聶:'聂',
  藍:'蓝',
  簡:'简',
  辛:'辛',
  卞:'卞',
  甄:'甄',
  吉:'吉',
  祁:'祁',
  芮:'芮',
  季:'季',
  冉:'冉',
  宰:'宰',
  郜:'郜',
  廉:'廉',
  岑:'岑',
  唐:'唐',
  梅:'梅',
  覃:'覃',
  杭:'杭',
  段:'段',
  宋:'宋',
  祝:'祝',
  殷:'殷',
  穆:'穆',
  蘇:'苏',
  鄒:'邹',
  鮑:'鲍',
  左:'左',
  葛:'葛',
  敖:'敖',
  駱:'骆',
  項:'项',
  班:'班',
  翁:'翁',
  熊:'熊',
  洪:'洪',
  冼:'冼',
  沙:'沙',
  郝:'郝',
  柳:'柳',
  武:'武',
  孔:'孔',
  陶:'陶',
  雷:'雷',
  石:'石',
  秦:'秦',
  江:'江',
  方:'方',
  金:'金',
  羅:'罗',
  邵:'邵',
  尹:'尹',
  魯:'鲁',
  嚴:'严',
  邢:'邢',
  閻:'阎',
  池:'池',
  閔:'闵',
  衛:'卫',
  邊:'边',
  藺:'蔺',
  詹:'詹',
  耿:'耿',
  焦:'焦',
  竇:'窦',
  申:'申',
  賴:'赖',
  蓋:'盖',
  廖:'廖',
  帥:'帅',
  宗:'宗',
  郁:'郁',
  孟:'孟',
  白:'白',
  桂:'桂',
  侯:'侯',
  宮:'宫',
  卓:'卓',
  黎:'黎',
  陰:'阴',
  塗:'涂',
  喬:'乔',
  匡:'匡',
  翟:'翟',
  鄔:'邬',
  莊:'庄',
  闕:'阙',
  衡:'衡',
  鞏:'巩',
  師:'师',
  鞠:'鞠',
  豐:'丰',
  冷:'冷',
  宓:'宓',
  藜:'藜',
  蓟:'蓟',
  郤:'郤',
  鈄:'钭',
  鈕:'钮',
  荀:'荀',
  羊:'羊',
  惠:'惠',
  麴:'曲',
  家:'家',
  封:'封',
  羿:'羿',
  靳:'靳',
  汲:'汲',
  邴:'邴',
  糜:'糜',
  鬆:'松',
  松:'松',
  麋:'麋',
  蘭:'兰',
  隗:'隗',
  乜:'乜',
  養:'养',
  須:'须',
  巢:'巢',
  蒯:'蒯',
  相:'相',
  查:'查',
  后:'后',
  荊:'荆',
  紅:'红',
  游:'游',
  竺:'竺',
  逯:'逯',
  益:'益',
  桓:'桓',
  公:'公',
  牟:'牟',
  哈:'哈',
  宣:'宣',
  隆:'隆',
  濮:'濮',
  慕:'慕',
  咸:'咸',
  籍:'籍',
  屠:'屠',
  蒙:'蒙',
  鬱:'郁',
  胥:'胥',
  能:'能',
  蒼:'苍',
  雙:'双',
  聞:'闻',
  莘:'莘',
  党:'党',
  貢:'贡',
  勞:'劳',
  逄:'逄',
  姬:'姬',
  扶:'扶',
  堵:'堵',
  酈:'郦',
  雍:'雍',
  卻:'却',
  璩:'璩',
  桑:'桑',
  牛:'牛',
  通:'通',
  扈:'扈',
  燕:'燕',
  冀:'冀',
  郟:'郏',
  浦:'浦',
  尚:'尚',
  農:'农',
  別:'别',
  晏:'晏',
  柴:'柴',
  瞿:'瞿',
  充:'充',
  連:'连',
  茹:'茹',
  習:'习',
  宦:'宦',
  艾:'艾',
  魚:'鱼',
  容:'容',
  向:'向',
  古:'古',
  易:'易',
  慎:'慎',
  戈:'戈',
  庾:'庾',
  暨:'暨',
  居:'居',
  步:'步',
  都:'都',
  滿:'满',
  弘:'弘',
  文:'文',
  寇:'寇',
  廣:'广',
  祿:'禄',
  東:'东',
  殳:'殳',
  沃:'沃',
  利:'利',
  蔚:'蔚',
  越:'越',
  夔:'夔',
  厙:'厍',
  晁:'晁',
  勾:'勾',
  融:'融',
  訾:'訾',
  闞:'阚',
  那:'那',
  饒:'饶',
  空:'空',
  曾:'曾',
  毋:'毋',
};
const toSimplified = (v: unknown) => text(v).split('').map(ch => T2S[ch] || ch).join('');
const personNameKey = (v: unknown) => nameKey(toSimplified(v));

const person = (input: Json = {}): FwdPerson => {
  const p = input || {};
  const nameObj = p.name || {};
  return {
    customerInternalId: text(p.customer_internal_id),
    name: text(nameObj.zh_HK || nameObj.en_US || p.name || p.print_label_name),
    phone: text(p.mobile_phone_number?.phone_number || p.home_phone_number?.phone_number || p.office_phone_number?.phone_number || p.phone_number),
    birthday: text(p.date_of_birth).slice(0, 10),
    sex: text(p.gender),
    address: text(p.policy_address || p.address || p.home_address || p.post_address),
  };
};

function compactCoverage(customer: Json, coverage: Json, capturedAt: string, key: string): FwdPolicyData {
  const name = coverage.coverage_name || coverage.policy_plan || coverage.plan || {};
  const nameText = (o: any) => text(o?.zh_HK || o?.en_US);
  const cat = (name.category || name.plan_category || {}).name || {};
  const coverages = Array.isArray(coverage.coverage) ? coverage.coverage
    : Array.isArray(coverage.coverages) ? coverage.coverages : [];
  return {
    key, capturedAt,
    policyId: text(coverage.policy_id),
    companyId: text(coverage.company_id),
    currency: text(coverage.coverage_currency || coverage.currency),
    rawStatus: text(coverage.coverage_status?.id || coverage.policy_status?.id || coverage.status?.id || ''),
    effectiveDate: dateKey(coverage.inforce_date || coverage.coverage_issue_date || coverage.issue_date),
    expiryDate: dateKey(coverage.mat_or_exp_date || coverage.coverage_term_date || coverage.expiry_date),
    nextPayDate: dateKey(coverage.next_policy_anniversary_date || coverage.next_billing_date),
    applicant: person(Array.isArray(coverage.policy_owner) ? coverage.policy_owner[0] : coverage.policy_owner || customer),
    insureds: (coverage.policy_insured || coverage.coverage_insured ? [coverage.coverage_insured || coverage.policy_insured?.[0]] : []).map(person),
    beneficiaries: (coverage.beneficiary || []).map(person),
    coverages: coverages.map((r: Json) => ({
      name: nameText(r.name || r.coverage_name),
      premium: text(r.premium || r.coverage_premium),
      coverage: text(r.sum_insured || r.coverage_sum_insured),
      paymentPeriod: text(r.payment_mode),
      insurancePeriod: text(r.insurance_period),
      effectiveDate: dateKey(r.issue_date),
      endDate: dateKey(r.term_date),
      state: text(r.status?.id || r.status),
      insureds: (r.insured || []).map((p: Json) => text(p.name?.zh_HK || p.name?.en_US || p.name)).filter(Boolean),
    })),
    rawCustomer: customer,
    rawCoverage: coverage,
    rawDetail: null,
  };
}

function fillRawDetail(fwd: FwdPolicyData, detail: Json | null): FwdPolicyData {
  if (!detail) return fwd;
  const info = detail.info || detail;
  const address = text(detail.address || info.address);
  if (address && !fwd.applicant.address) fwd.applicant.address = address;
  const next = { ...fwd, rawDetail: detail };
  const currency = text(info.currency || info.coverage_currency);
  if (currency && !next.currency) next.currency = currency;
  const effectiveDate = dateKey(info.inforce_date || info.issue_date);
  if (effectiveDate && !next.effectiveDate) next.effectiveDate = effectiveDate;
  const expiryDate = dateKey(info.mat_or_exp_date || info.expiry_date || info.coverage_term_date || info.guarantee_end_date);
  if (expiryDate) next.expiryDate = expiryDate;
  const rawStatus = text(info.status?.id || info.policy_status?.id);
  if (rawStatus && !next.rawStatus) next.rawStatus = rawStatus;
  return next;
}

export function parseFwdPayload(input: unknown): FwdPayload {
  if (!input || typeof input !== 'object') throw new Error('请选择 FWD 插件导出的原始 JSON 文件。');
  const p = input as FwdPayload;
  if (p.version !== 1 || !Array.isArray(p.records) || !p.status || p.records.length > 50000) throw new Error('文件格式不符合 FWD 采集格式。');
  if (!p.records.length) throw new Error('文件中没有保单。');
  for (const r of p.records) {
    if (!r || typeof r.customer !== 'object' || !r.customer || Array.isArray(r.customer) ||
        typeof r.coverage !== 'object' || !r.coverage || Array.isArray(r.coverage) ||
        r.detail !== null && (typeof r.detail !== 'object' || Array.isArray(r.detail))) throw new Error('保单数据结构不完整，请重新导出 JSON。');
  }
  return p;
}

export function normalizeFwd(payload: FwdPayload): { items: IncomingPolicy[]; duplicates: number } {
  const items: IncomingPolicy[] = [], seen = new Set<string>(); let duplicates = 0;
  for (const r of payload.records) {
    const customer = r.customer || {};
    const coverage = r.coverage || {};
    const number = text(coverage.policy_id || coverage.policy_number);
    const applicantRaw = Array.isArray(coverage.policy_owner) ? coverage.policy_owner[0] : coverage.policy_owner || coverage.coverage_insured || customer;
    const applicant = person(applicantRaw);
    const company = text(customer.company_id || coverage.company_id) ? 'FWD' : '';
    const key = `fwd-${encodeURIComponent(number || coverage.policy_id || applicant.customerInternalId || 'unknown')}`;
    const deDupe = policyNumberKey(number) ? policyNumberKey(number) + '|' + companyKey(company) + '|' + dateKey(coverage.inforce_date || coverage.coverage_issue_date || coverage.issue_date) : key;
    if (seen.has(key) || (deDupe !== key && seen.has(deDupe))) { duplicates++; continue; }
    seen.add(key); seen.add(deDupe);
    const capturedAt = text(payload.status.finishedAt) || new Date().toISOString();
    const source = fillRawDetail(compactCoverage(customer, coverage, capturedAt, key), r.detail);
    const productName = text(coverage.coverage_name?.name?.zh_HK || coverage.coverage_name?.name?.en_US || coverage.policy_plan?.name?.zh_HK || coverage.policy_plan?.name?.en_US || coverage.plan?.name?.zh_HK || coverage.plan?.name?.en_US || coverage.coverage_name?.name || coverage.productName);
    const coverageAmt = text(coverage.coverage_sum_insured ?? coverage.sum_insured);
    const detailInfo = (source.rawDetail as Json | null)?.info || (source.rawDetail as Json | null) || {};
    const premium = text(coverage.coverage_premium ?? coverage.modal_premium ?? coverage.total_modal_premium_with_levy ?? detailInfo.premium ?? detailInfo.modal_premium ?? detailInfo.total_modal_premium_with_levy ?? '');
    const paymentFrequency = text(coverage.payment_mode || detailInfo.payment_mode || detailInfo.payment_frequency);
    const paymentYears = [...new Set(source.coverages.map(x => x.paymentPeriod).filter(Boolean))].join('、') || text(detailInfo.payment_period || detailInfo.payment_term || detailInfo.payment_years || '');
    const coveragePeriod = [...new Set(source.coverages.map(x => x.insurancePeriod).filter(Boolean))].join('、') || text(detailInfo.coverage_period || detailInfo.insurance_period || detailInfo.insurancePeriod || '');
    const policy: Policy = {
      id: `fwd-${encodeURIComponent(key)}`,
      policyNumber: number,
      productName,
      company: 'FWD',
      premium,
      effectiveDate: source.effectiveDate,
      status: fwdStatusLabel(source.rawStatus || coverage.coverage_status?.id || coverage.policy_status?.id || coverage.status?.id),
      applicant: applicant.name,
      insured: source.insureds.map(x => x.name).join('、') || text(coverage.coverage_insured?.name?.zh_HK || coverage.coverage_insured?.name?.en_US || ''),
      paymentYears,
      insuranceType: text(coverage.coverage_name?.category?.name?.zh_HK || coverage.coverage_name?.category?.name?.en_US || coverage.policy_category || detailInfo.category?.name?.zh_HK || detailInfo.category?.name?.en_US),
      coverage: coverageAmt ? coverageAmt : '',
      paymentFrequency,
      paymentEndDate: text(detailInfo.payment_end_date || coverage.paid_to_date || ''),
      coveragePeriod,
      expiryDate: source.expiryDate,
      fwd: source,
    };
    const personKey = identity(applicant.customerInternalId) ? `id:${identity(applicant.customerInternalId)}`
      : phoneKey(applicant.phone) ? `phone:${phoneKey(applicant.phone)}:${personNameKey(applicant.name)}`
      : `name:${personNameKey(applicant.name)}`;
    items.push({ key, personKey, policy, applicant, hasDetail: !!r.detail });
  }
  return { items, duplicates };
}

function sameName(c: Contact, name: string) {
  return [c.remarkName, c.nickname, ...(c.policies || []).map(p => p.applicant)].some(n => personNameKey(n) && personNameKey(n) === personNameKey(name));
}
function conflictingId(c: Contact, p: FwdPerson) {
  return identity(c.idCard) && identity(p.customerInternalId) && identity(c.idCard) !== identity(p.customerInternalId);
}
function policyMatches(p: Policy, incoming: IncomingPolicy) {
  if (p.fwd?.key === incoming.key) return true;
  return !!policyNumberKey(p.policyNumber) && !!companyKey(p.company) &&
    policyKey(p) === policyKey(incoming.policy) &&
    (!dateKey(p.effectiveDate) || !dateKey(incoming.policy.effectiveDate) || dateKey(p.effectiveDate) === dateKey(incoming.policy.effectiveDate));
}

export function planFwdImport(existing: Contact[], payload: FwdPayload, resolutions: Resolutions = {}, mode: MergeMode = 'fill'): ImportPlan {
  const normalized = normalizeFwd(payload);
  const filtered = normalized.items.filter(x => excludedPolicyImport(x.policy.status));
  const items = normalized.items.filter(x => !excludedPolicyImport(x.policy.status)), duplicates = normalized.duplicates;
  const contacts = structuredClone(existing), touched = new Set<string>(), created = new Set<string>();
  const plan: ImportPlan = {
    contacts, addedContacts: 0, updatedContacts: 0, addedPolicies: 0, updatedPolicies: 0,
    unchangedPolicies: 0, skippedPolicies: 0, filteredPolicies: filtered.length, duplicateRows: duplicates,
    fieldConflicts: 0, conflicts: [], issues: [], rows: [],
  };
  plan.rows.push(...filtered.map(x => ({ key: x.key, name: x.applicant.name || '未提供投保人', number: x.policy.policyNumber, product: x.policy.productName, action: `已过滤（${x.policy.status}）`, contact: '' })));
  const anchors = new Map<string, Set<string>>();
  const multipleTerms = new Set(items.filter((x, _, arr) => arr.filter(y => policyKey(x.policy) === policyKey(y.policy)).length > 1).map(x => policyKey(x.policy)));
  const ambiguousTerm = (p: Policy, incoming: IncomingPolicy) => !dateKey(p.effectiveDate) && multipleTerms.has(policyKey(incoming.policy));
  for (const incoming of items) {
    const matches = [...new Map(existing.flatMap(c => (c.policies || []).filter(p => policyNumberKey(p.policyNumber) && policyKey(p) === policyKey(incoming.policy) && nameKey(p.applicant) === personNameKey(incoming.applicant.name)).map(() => c)).map(c => [c.id, c])).values()];
    if (matches.length === 1 && !conflictingId(matches[0], incoming.applicant) && identity(incoming.applicant.customerInternalId)) {
      const set = anchors.get(incoming.personKey) || new Set(); set.add(matches[0].id); anchors.set(incoming.personKey, set);
    }
  }
  const newOwners = new Map<string, string>();
  for (const incoming of items) {
    const p = incoming.policy, a = incoming.applicant, selection = resolutions[incoming.personKey];
    const row = { key: incoming.key, name: a.name || '未提供投保人', number: p.policyNumber, product: p.productName, action: '', contact: '' }; plan.rows.push(row);
    if (selection === 'skip') { plan.skippedPolicies++; row.action = '跳过'; continue; }
    const matches = contacts.flatMap(c => (c.policies || []).filter(x => policyMatches(x, incoming) && !ambiguousTerm(x, incoming)).map(x => ({ contact: c, policy: x })));
    let owner: Contact | undefined, issue = ''; let candidates: Contact[] = []; let allowNew = true;
    if (!p.policyNumber || !p.company || !a.name) { issue = '缺少保单号、保险公司或投保人'; allowNew = false; }
    else if (matches.length > 1) { issue = '这份保单已存在于多条记录，请先核对现有保单'; candidates = matches.map(x => x.contact); allowNew = false; }
    else if (matches.length === 1) {
      owner = matches[0].contact; allowNew = false;
      if (conflictingId(owner, a)) { issue = '已有保单所属客户的证件号不一致'; candidates = [owner]; owner = undefined; }
    } else {
      const ids = identity(a.customerInternalId) ? contacts.filter(c => identity(c.idCard) === identity(a.customerInternalId)) : [];
      const anchorIds = anchors.get(incoming.personKey);
      const linked = anchorIds ? [...anchorIds].map(id => contacts.find(c => c.id === id)!).filter(Boolean) : [];
      const phones = phoneKey(a.phone) ? contacts.filter(c => phoneKey(c.phoneNumber) === phoneKey(a.phone) && sameName(c, a.name) && !conflictingId(c, a)) : [];
      const strong = ids.length ? ids : linked.length ? linked : phones;
      if (strong.length === 1) owner = strong[0];
      else if (strong.length > 1) { issue = '身份信息匹配到多位客户，请选择归属'; candidates = strong; allowNew = true; }
      else if (newOwners.has(incoming.personKey)) owner = contacts.find(c => c.id === newOwners.get(incoming.personKey));
      else { candidates = contacts.filter(c => sameName(c, a.name)); if (candidates.length) { issue = '同名联系人已存在，请确认归属'; allowNew = true; } }
      const numberMatches = contacts.flatMap(c => (c.policies || []).filter(x => policyNumberKey(x.policyNumber) === policyNumberKey(p.policyNumber) && (companyKey(x.company) !== companyKey(p.company) || ambiguousTerm(x, incoming))).map(() => c));
      if (numberMatches.length) { issue = '相同保单号的保险公司不一致，或旧记录缺少年度'; candidates = numberMatches; owner = undefined; allowNew = false; }
      if (selection && selection !== 'new') {
        const selected = contacts.find(c => c.id === selection);
        if (selected && !conflictingId(selected, a) && (candidates.some(c => c.id === selection) || !numberMatches.length)) { owner = selected; issue = ''; }
      } else if (selection === 'new' && allowNew) { owner = undefined; issue = ''; }
    }
    if (issue) {
      if (!plan.issues.some(x => x.key === incoming.personKey)) plan.issues.push({ key: incoming.personKey, name: a.name, reason: issue, candidates: [...new Map(candidates.map(c => [c.id, c])).values()].map(c => ({ id: c.id, name: c.remarkName || c.nickname, phone: c.phoneNumber || '' })), allowNew });
      plan.skippedPolicies++; row.action = '待核对'; continue;
    }
    if (!owner) {
      owner = { id: uuid(), wxid: '', nickname: a.name, remarkName: a.name, remarkInfo: '', tags: ['成交客户'], addedAt: Date.now(), dealProducts: [], intentProducts: [], policies: [], followUpStatus: 'idle', progressHistory: [] };
      contacts.push(owner); created.add(owner.id); newOwners.set(incoming.personKey, owner.id); plan.addedContacts++;
    }
    row.contact = owner.remarkName || owner.nickname;
    const before = JSON.stringify(owner);
    for (const [key, value] of Object.entries({ idCard: a.customerInternalId, phoneNumber: a.phone, birthday: a.birthday, address: a.address })) {
      if (!has(owner[key as keyof Contact]) && has(value)) (owner as unknown as Json)[key] = value;
    }
    if (matches.length === 1) {
      const old = matches[0].policy; const merged = { ...old };
      if (policyNumberKey(old.policyNumber) === policyNumberKey(p.policyNumber)) merged.policyNumber = p.policyNumber;
      for (const key of ['policyNumber', 'productName', 'company', 'premium', 'effectiveDate', 'status', 'applicant', 'insured', 'paymentYears', 'paymentFrequency', 'paymentEndDate', 'coveragePeriod', 'expiryDate', 'insuranceType', 'coverage'] as const) {
        const value = p[key]; if (has(old[key]) && has(value) && text(old[key]) !== text(value)) { plan.fieldConflicts++; plan.conflicts.push({ number: p.policyNumber, field: key, existing: text(old[key]), incoming: text(value) }); }
        if (has(value) && (mode === 'source' || !has(old[key]))) merged[key] = value;
      }
      merged.fwd = p.fwd;
      if (old.fwd && JSON.stringify({ ...old.fwd, capturedAt: '', captureId: undefined }) === JSON.stringify({ ...p.fwd, capturedAt: '', captureId: undefined })) merged.fwd = old.fwd;
      if (JSON.stringify(old) !== JSON.stringify(merged)) { owner.policies = (owner.policies || []).map(x => x.id === old.id ? merged : x); plan.updatedPolicies++; row.action = '补充 / 更新'; }
      else { plan.unchangedPolicies++; row.action = '已存在'; }
    } else {
      owner.policies = [...(owner.policies || []), p]; plan.addedPolicies++; row.action = '新增保单';
    }
    if (p.productName) owner.dealProducts = [...new Set([...(owner.dealProducts || []), p.productName])];
    owner.tags = [...new Set([...(owner.tags || []), '成交客户'])];
    if (before !== JSON.stringify(owner) && !created.has(owner.id)) touched.add(owner.id);
  }
  plan.updatedContacts = touched.size;
  return plan;
}

export function canonicalContactData(value: unknown): string {
  const ordered = (node: any): any => Array.isArray(node) ? node.map(ordered) : node && typeof node === 'object'
    ? Object.fromEntries(Object.keys(node).sort().map(key => [key, ordered(node[key])])) : node;
  return JSON.stringify(ordered(value));
}
