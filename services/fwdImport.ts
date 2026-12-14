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
export interface ImportIssue { key: string; name: string; reason: string; candidates: { id:string; name:string; phone:string }[]; allowNew: boolean; auto?: boolean; }
export interface ImportPlan {
  contacts: Contact[]; addedContacts: number; updatedContacts: number; addedPolicies: number; updatedPolicies: number;
  unchangedPolicies: number; skippedPolicies: number; filteredPolicies: number; duplicateRows: number; fieldConflicts: number;
  conflicts: { number:string; field:string; existing:string; incoming:string }[];
  issues: ImportIssue[]; rows: { key:string; name:string; number:string; product:string; action:string; contact:string; reason?:string; policy?:Policy }[];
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

// FWD mixes currency codes, symbols and Chinese names, and returns policy terms in
// English ("5 Pay") or Traditional Chinese ("5年供"). Normalise both onto the single
// field the app already uses so the same fact is never stored twice.
const fieldToken = (v: string) => v.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
const compactKey = (v: unknown) => fieldToken(text(v));

export function currencyCode(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  const compact = raw.replace(/\s/g, '').toUpperCase();
  if (/^(USD|US\$|USDOLLAR|USDOLLARS|美元|美金)/.test(compact)) return 'USD';
  if (/^(HKD|HK\$|HONGKONGDOLLAR|HONGKONGDOLLARS|港幣|港币|港元)/.test(compact)) return 'HKD';
  if (/^(CNY|RMB|RENMINBI|人民币|人民幣|￥|¥)/.test(compact)) return 'CNY';
  if (/^(MOP|MOP\$|澳门元|澳門元|葡币|葡幣)/.test(compact)) return 'MOP';
  return /^[A-Z]{3}$/.test(compact) ? compact : raw;
}

export function paymentFrequencyLabel(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  if (/^(期交-(?:年|半年|季|月)|趸交)$/.test(raw)) return raw;
  const key = compactKey(raw);
  if (/^(singlepremium|singlepay|lumpsum|oneoff|oneoffpremium|整付|一次繳|一次缴|一次性|趸交|躉交|趸缴|躉繳)$/.test(key)) return '趸交';
  if (/(semiannual|halfyear|半年|半年繳|半年缴)/.test(key)) return '期交-半年';
  if (/(quarter|季繳|季缴|按季)/.test(key)) return '期交-季';
  if (/(monthly|month|月繳|月缴|按月)/.test(key)) return '期交-月';
  if (/(annually|annual|yearly|year|年繳|年缴|按年)/.test(key)) return '期交-年';
  return raw;
}

const NUMBER_WORDS: Record<string, number> = { 一:1, 二:2, 三:3, 四:4, 五:5, 六:6, 七:7, 八:8, 九:9 };
function chineseNumber(value: string): number {
  if (!value) return 0;
  if (value === '十') return 10;
  if (value.includes('十')) {
    const [tensRaw, onesRaw] = value.split('十');
    return (tensRaw ? NUMBER_WORDS[tensRaw] : 1) * 10 + (onesRaw ? NUMBER_WORDS[onesRaw] : 0);
  }
  return NUMBER_WORDS[value] || 0;
}
const numberText = (value: string) => {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : value;
};

export function paymentTermLabel(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  if (/^(?:n\/?a|nil|none|-+|—|不適用|不适用|未提供)$/i.test(raw)) return '';
  if (/(?:終身|lifetime|whole\s*life)/i.test(raw) && /(?:供|繳|缴|交|付|pay|premium)/i.test(raw)) return '终身';
  const direct = raw.match(/(\d{1,3}(?:\.\d+)?)\s*(?:年|years?|yrs?|yr|payments?|pays?|pay|期)/i);
  if (direct) { const n = Number(direct[1]); if (n >= 1 && n <= 100) return `${numberText(direct[1])}年`; }
  if (/^\d{1,3}(?:\.\d+)?$/.test(raw)) { const n = Number(raw); if (n >= 1 && n <= 100) return `${numberText(raw)}年`; }
  const chinese = raw.match(/([一二三四五六七八九十]+)\s*年/);
  if (chinese) { const n = chineseNumber(chinese[1]); if (n >= 1 && n <= 100) return `${n}年`; }
  return raw;
}

// Product names carry the payment term too ("... - 5 Pay" / "... – 5年供"); use it
// only when the detail page does not expose a dedicated term field.
export function paymentTermFromName(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  const match = raw.match(/(\d{1,3})\s*(?:pay|年\s*供|年\s*繳|年\s*缴)/i) || raw.match(/([一二三四五六七八九十]+)\s*年\s*供/);
  return match ? paymentTermLabel(match[0]) : '';
}

export function coveragePeriodLabel(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  if (/(?:終身|lifetime|whole\s*life)/i.test(raw)) return '终身';
  const years = raw.match(/(\d{1,3})\s*(?:年|years?|yrs?)/i);
  if (years) return `${Number(years[1])}年`;
  if (/^\d{1,3}$/.test(raw)) return `${Number(raw)}年`;
  return raw;
}

function addMonthsDate(value: string, months: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const [year, month, day] = value.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

// The detail endpoint nests the same information under different section names per
// product, so read it by field alias instead of assuming one fixed shape.
const CURRENCY_FIELDS = ['currency','coveragecurrency','policycurrency','currencycode','coin','幣種','幣別','保单货币','保單貨幣','货币'] as const;
const PAYMENT_TERM_FIELDS = ['paymentterm','paymentterms','paymentperiod','paymentperiods','premiumterm','premiumterms','premiumpaymentterm','paymentyears','numberofpremium','noofpremium','instalmentterm','payterm','繳費年期','缴费年限','交费年限','供款年期','供款期','繳費期','缴费期间','交费期间'] as const;
const PAYMENT_MODE_FIELDS = ['paymentmode','paymentfrequency','premiumfrequency','premiummode','modeofpayment','繳費方式','缴费方式','交費方式'] as const;
const PAYMENT_END_FIELDS = ['paymentenddate','premiumenddate','paymenttermdate','premiumtermdate','lastpremiumdate','繳費完結日','繳費終期','繳費至','缴费至','缴费结束日期','缴费完结日'] as const;
const NEXT_PAY_FIELDS = ['paidtodate','premiumduedate','nextpremiumduedate','premiumdue','nextpremiumdue','premiumduedatecurrent','nextpolicyanniversarydate','nextbillingdate','paiddate','nextpremiumdate','nextduedate','保費到期日','保费到期日','下次繳費日','下次缴费日','應繳日期','应缴日期'] as const;
const EFFECTIVE_DATE_FIELDS = ['coverageissuedate','policyissuedate','issuedate','coverageeffectivedate','riskstartdate','policyeffectivedate','coverageinforcedate','riskinforcedate','effective date','保障生效日期','保單生效日期','保单生效日期','生效日期'] as const;
const APPLICATION_NUMBER_FIELDS = ['applicationnumber','applicationno','application_no','proposalnumber','proposalno','proposal_no','policynumber','policyapplicationnumber','投保單號','投保单号','保單申請編號','保单申请编号'] as const;
const COVERAGE_PERIOD_FIELDS = ['coverageperiod','insuranceperiod','policytterm','policyterm','coverageterm','insuranceterm','保障年期','保險年期','保障期間','保障期间','保险期间','保险年期','保障期限'] as const;
const LEVY_FIELDS = ['insurancelevy','insurancelevyamount','levy','levyamount','premiumlevy','premiumlevyamount','currentpremiumlevy','currentpremiumlevyamount','currentlevy','currentlevyamount','currentpremiumlevyfee','ialevey','ia_levy','levyfee','保險徵費','保险征费','徵費','征费','保費徵費','保费征费','當前保費徵費','当前保费征费','當期保費徵費','当期保费征费'] as const;
const LEVY_LABELS = ['當前保費徵費','当前保费征费','當期保費徵費','当期保费征费','保險徵費','保险征费','保費徵費','保费征费','徵費','征费','Current Premium Levy','Insurance Levy','Premium Levy','Levy'] as const;
const PAYMENT_TERM_LABELS = ['繳費年期','缴费年期','繳費期限','缴费期限','保費繳付年期','保费缴付年期','供款年期','供款期限','繳費期','缴费期','交費年期','交费年期','交费年限','缴费年限','Premium Payment Term','Payment Term','Premium Term'] as const;
const PREMIUM_FIELDS = ['premium','modalpremium','coveragepremium','periodicpremium','annualpremium','regularpremium','singlepremium','currentpremium','單期保費','单期保费','保費','保费','當前保費','当前保费'] as const;
const TOTAL_PREMIUM_FIELDS = ['totalmodalpremiumwithlevy','totalmodalpremium','totalpremiumwithlevy','premiumwithlevy','totalpremium','保費總額','保费总额','含徵費保費','含征费保费'] as const;
const LABEL_FIELDS = ['label','name','title','text','displayname','displaylabel','fieldlabel','fieldname','caption','labeltext','fieldtitle'] as const;
const VALUE_FIELDS = ['value','amount','displayvalue','formattedvalue','text','content','fieldvalue','result','displaytext'] as const;

function findNested(root: unknown, aliases: readonly string[], maxDepth = 8): unknown {
  const wanted = new Set(aliases.map(fieldToken));
  const walk = (node: unknown, depth: number): unknown => {
    if (!node || typeof node !== 'object' || depth > maxDepth) return undefined;
    if (Array.isArray(node)) {
      for (const item of node) { const hit = walk(item, depth + 1); if (hit !== undefined) return hit; }
      return undefined;
    }
    for (const [key, value] of Object.entries(node)) {
      if (wanted.has(fieldToken(key)) && value != null && typeof value !== 'object' && text(value) !== '') return value;
    }
    for (const value of Object.values(node)) { const hit = walk(value, depth + 1); if (hit !== undefined) return hit; }
    return undefined;
  };
  return walk(root, 0);
}

// FWD detail pages often expose premium components as { label, value } rows.
// Match the visible Traditional Chinese label and take the sibling value.
function findLabeledValue(root: unknown, labels: readonly string[], maxDepth = 8): unknown {
  const wanted = new Set(labels.map(fieldToken));
  const labelKeys = new Set(LABEL_FIELDS.map(fieldToken));
  const valueKeys = new Set(VALUE_FIELDS.map(fieldToken));
  const walk = (node: unknown, depth: number): unknown => {
    if (!node || typeof node !== 'object' || depth > maxDepth) return undefined;
    if (Array.isArray(node)) {
      for (const item of node) { const hit = walk(item, depth + 1); if (hit !== undefined) return hit; }
      return undefined;
    }
    const labelText = (value: unknown): string => {
      if (typeof value === 'string') return value;
      if (value && typeof value === 'object') return text((value as Json).zh_HK || (value as Json).en_US || (value as Json).name);
      return '';
    };
    const entries = Object.entries(node);
    const labeled = entries.some(([, value]) => wanted.has(fieldToken(labelText(value))));
    if (labeled) {
      for (const [key, value] of entries) {
        if (value == null || typeof value === 'object') continue;
        if (valueKeys.has(fieldToken(key)) && text(value) !== '') return value;
      }
      for (const [key, value] of entries) {
        if (value == null || typeof value === 'object' || text(value) === '') continue;
        if (labelKeys.has(fieldToken(key)) || wanted.has(fieldToken(labelText(value)))) continue;
        return value;
      }
    }
    for (const value of Object.values(node)) { const hit = walk(value, depth + 1); if (hit !== undefined) return hit; }
    return undefined;
  };
  return walk(root, 0);
}

const numeric = (v: unknown): number | undefined => {
  const raw = text(v);
  if (!raw || !/\d/.test(raw)) return undefined;
  const n = Number(raw.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

// Prefer an explicit levy field. Older FWD detail payloads only expose the premium
// with levy, in which case the levy is the difference between the two amounts.
function extractLevy(detail: unknown, coverage: Json): string {
  const explicit = findLabeledValue(detail, LEVY_LABELS) ?? findNested(detail, LEVY_FIELDS) ?? findNested(coverage, LEVY_FIELDS);
  if (has(explicit)) return text(explicit);
  const total = numeric(findNested(detail, TOTAL_PREMIUM_FIELDS) ?? coverage.total_modal_premium_with_levy ?? coverage.total_modal_premium_with_levies ?? coverage.premium_with_levy);
  const premium = numeric(coverage.coverage_premium ?? coverage.modal_premium ?? findNested(detail, PREMIUM_FIELDS));
  if (total === undefined || premium === undefined || total <= premium) return '';
  return String(Math.round((total - premium) * 100) / 100);
}

// FWD portal uses traditional Chinese; the system stores simplified Chinese. When
// comparing person names for dedup, normalize the Traditional form before matching.
const T2S: Record<string, string> = {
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
    currency: currencyCode(coverage.coverage_currency || coverage.currency),
    rawStatus: text(coverage.coverage_status?.id || coverage.policy_status?.id || coverage.status?.id || ''),
    // In the FWD portal payload issue_date is the coverage effective date and
    // inforce_date is the policy issue (sign) date, despite the names.
    effectiveDate: dateKey(coverage.coverage_issue_date || coverage.issue_date || coverage.coverage_inforce_date || coverage.risk_inforce_date || coverage.coverage_effective_date || coverage.effective_date || coverage.policy_effective_date || coverage.inforce_date),
    expiryDate: dateKey(coverage.mat_or_exp_date || coverage.coverage_term_date || coverage.expiry_date),
    nextPayDate: dateKey(coverage.paid_to_date || coverage.premium_due_date || coverage.next_premium_due_date || coverage.next_billing_date || coverage.next_policy_anniversary_date),
    applicant: person(Array.isArray(coverage.policy_owner) ? coverage.policy_owner[0] : coverage.policy_owner || customer),
    insureds: (coverage.policy_insured || coverage.coverage_insured ? [coverage.coverage_insured || coverage.policy_insured?.[0]] : []).map(person),
    beneficiaries: (coverage.beneficiary || []).map(person),
    coverages: coverages.map((r: Json) => ({
      name: nameText(r.name || r.coverage_name),
      premium: text(r.premium || r.coverage_premium),
      coverage: text(r.sum_insured || r.coverage_sum_insured),
      // payment_mode is the frequency (Annually/Quarterly), not the payment term.
      paymentPeriod: text(r.payment_period || r.payment_term || r.payment_years || r.premium_term || r.premium_payment_term || r.number_of_premium || r.no_of_premium || findLabeledValue(r, PAYMENT_TERM_LABELS) || ''),
      insurancePeriod: text(r.insurance_period || r.coverage_period || r.policy_term),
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
  const next = { ...fwd, rawDetail: detail, levy: '' };
  const currency = currencyCode(info.currency || info.coverage_currency || findNested(detail, CURRENCY_FIELDS));
  if (currency) next.currency = currency;
  // Same inversion as the list payload: issue_date carries 保障生效日期, while
  // inforce_date carries 保單簽發日期.
  const explicitEffective = dateKey(info.issue_date || info.coverage_issue_date || findNested(detail, EFFECTIVE_DATE_FIELDS));
  const effectiveDate = explicitEffective || dateKey(info.inforce_date || findNested(detail, ['inforcedate']));
  if (explicitEffective) next.effectiveDate = explicitEffective;
  else if (effectiveDate && !next.effectiveDate) next.effectiveDate = effectiveDate;
  const expiryDate = dateKey(info.mat_or_exp_date || info.expiry_date || info.coverage_term_date || info.guarantee_end_date || findNested(detail, ['matorexpdate','expirydate','coveragetermdate','coverageenddate','保障到期日','保單到期日']));
  if (expiryDate) next.expiryDate = expiryDate;
  const rawStatus = text(info.status?.id || info.policy_status?.id);
  if (rawStatus && !next.rawStatus) next.rawStatus = rawStatus;
  next.levy = extractLevy(detail, fwd.rawCoverage || {});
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
    const detail = source.rawDetail;
    const detailInfo = (detail as Json | null)?.info || (detail as Json | null) || {};
    const currency = currencyCode(source.currency || coverage.coverage_currency || coverage.currency || findNested(detail, CURRENCY_FIELDS) || detailInfo.currency);
    if (currency) source.currency = currency;
    const premium = text(coverage.coverage_premium ?? coverage.modal_premium ?? coverage.premium ?? findNested(detail, PREMIUM_FIELDS) ?? detailInfo.premium ?? detailInfo.modal_premium ?? coverage.total_modal_premium_with_levy ?? '');
    const paymentFrequency = paymentFrequencyLabel(coverage.payment_mode || findNested(detail, PAYMENT_MODE_FIELDS) || detailInfo.payment_mode || detailInfo.payment_frequency);
    // A policy may carry the term in the list row, the detail page or only the product
    // name. Normalise all sources to one "N年" value instead of keeping both languages.
    const rowTerms = [...new Set(source.coverages.map(x => x.paymentPeriod).filter(Boolean))];
    const detailTerm = findLabeledValue(detail, PAYMENT_TERM_LABELS) ?? findNested(detail, PAYMENT_TERM_FIELDS) ?? detailInfo.payment_period ?? detailInfo.payment_term ?? detailInfo.payment_years;
    const terms = [...new Set((rowTerms.length ? rowTerms : detailTerm ? [detailTerm] : []).map(paymentTermLabel).filter(Boolean))];
    const paymentYears = terms.join('、') || paymentTermFromName(productName);
    const detailCoveragePeriod = findNested(detail, COVERAGE_PERIOD_FIELDS) ?? findLabeledValue(detail, ['保障期間','保障期间','保障年期','保險年期','保险年期','保障期限','Coverage Period','Insurance Period','Policy Term']) ?? detailInfo.coverage_period ?? detailInfo.insurance_period ?? detailInfo.insurancePeriod;
    const coveragePeriod = coveragePeriodLabel([...new Set(source.coverages.map(x => x.insurancePeriod).filter(Boolean))].join('、') || detailCoveragePeriod) || (source.expiryDate ? `至 ${source.expiryDate}` : '');
    // paid_to_date / next anniversary are the next billing date, never the term end.
    let paymentEndDate = text(findNested(detail, PAYMENT_END_FIELDS) ?? detailInfo.payment_end_date ?? '');
    if (!paymentEndDate) {
      const years = /^(\d+)年$/.exec(paymentYears);
      if (years && source.effectiveDate) paymentEndDate = addMonthsDate(source.effectiveDate, Number(years[1]) * 12);
    }
    const nextPayDate = dateKey(coverage.paid_to_date || findNested(detail, NEXT_PAY_FIELDS) || coverage.premium_due_date || coverage.next_premium_due_date || source.nextPayDate || coverage.next_billing_date || coverage.next_policy_anniversary_date || '');
    const applicationNumber = text(coverage.application_number || coverage.application_no || coverage.proposal_no || coverage.proposal_number || findNested(detail, APPLICATION_NUMBER_FIELDS) || '');
    const levy = source.levy || extractLevy(detail, coverage);
    if (levy) source.levy = levy;
    const policy: Policy = {
      id: `fwd-${encodeURIComponent(key)}`,
      policyNumber: number,
      applicationNumber,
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
      insuranceLevy: levy,
      paymentEndDate,
      nextPayDate,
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

// Resolve every issue that has exactly one same-name candidate; optionally skip the rest.
// Used by the bulk button and by "skip remaining and import" so a click never imports nothing.
export function resolveImportIssues(plan: ImportPlan, current: Resolutions, skipRemaining = false): Resolutions {
  const next = {...current};
  for (const issue of plan.issues) {
    if (next[issue.key]) continue;
    // Same rule as an explicit choice: one same-name candidate is merged even when the
    // stored ID card differs (the FWD customer id is not the ID card number).
    if (issue.candidates.length === 1 && issue.allowNew) next[issue.key] = issue.candidates[0].id;
    else if (skipRemaining) next[issue.key] = 'skip';
  }
  return next;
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
  plan.rows.push(...filtered.map(x => ({ key: x.key, name: x.applicant.name || '未提供投保人', number: x.policy.policyNumber, product: x.policy.productName, action: `已过滤（${x.policy.status}）`, contact: '', policy: x.policy })));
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
    const row: ImportPlan['rows'][number] = { key: incoming.key, name: a.name || '未提供投保人', number: p.policyNumber, product: p.productName, action: '', contact: '', policy: p }; plan.rows.push(row);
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
        // An explicit user choice wins over a differing document number: the FWD customer
        // id is not the same identifier as the stored ID card.
        if (selected && (candidates.some(c => c.id === selection) || !numberMatches.length)) { owner = selected; issue = ''; }
      } else if (selection === 'new' && allowNew) { owner = undefined; issue = ''; }
    }
    if (issue) {
      if (!plan.issues.some(x => x.key === incoming.personKey)) plan.issues.push({ key: incoming.personKey, name: a.name, reason: issue, candidates: [...new Map(candidates.map(c => [c.id, c])).values()].map(c => ({ id: c.id, name: c.remarkName || c.nickname, phone: c.phoneNumber || '' })), allowNew, auto: candidates.length === 1 && allowNew && !conflictingId(candidates[0], a) });
      plan.skippedPolicies++; row.action = '待核对'; row.reason = issue; continue;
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
      // Earlier versions stored FWD paid_to_date as the payment end date; that value is
      // really the next due date. Drop it so the corrected import can fill it properly.
      const oldPaidToDate = dateKey((old.fwd?.rawCoverage as Json | undefined)?.paid_to_date);
      if (old.paymentEndDate && oldPaidToDate && dateKey(old.paymentEndDate) === oldPaidToDate) delete (merged as Json).paymentEndDate;
      for (const key of ['policyNumber', 'applicationNumber', 'productName', 'company', 'premium', 'effectiveDate', 'status', 'applicant', 'insured', 'paymentYears', 'paymentFrequency', 'insuranceLevy', 'paymentEndDate', 'nextPayDate', 'coveragePeriod', 'expiryDate', 'insuranceType', 'coverage'] as const) {
        const value = p[key];
        const canonical = (v: unknown) => key === 'paymentFrequency' ? paymentFrequencyLabel(v) : key === 'paymentYears' ? paymentTermLabel(v) : text(v);
        const oldText = text(old[key]), newText = text(value), oldCanonical = canonical(old[key]), newCanonical = canonical(value);
        if (has(old[key]) && has(value) && oldCanonical !== newCanonical) { plan.fieldConflicts++; plan.conflicts.push({ number: p.policyNumber, field: key, existing: oldText, incoming: newText }); }
        if (has(value)) {
          const fwdDateCorrection = !!old.fwd && !!p.fwd && ['effectiveDate', 'nextPayDate', 'paymentEndDate', 'expiryDate'].includes(key);
          if (fwdDateCorrection) { merged[key] = value; continue; }
          if (mode === 'source' || !has(old[key])) merged[key] = value;
          // English "Annually" and Chinese "期交-年" mean the same thing: keep one Chinese value.
          else if (oldCanonical && newCanonical && oldCanonical === newCanonical && oldText !== newText) merged[key] = newCanonical as Policy[typeof key];
        }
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

// The save path projects contacts through renewal policies; a stale/orphan duplicate in
// that projection can drop a freshly imported policy. Re-attach every imported policy to
// its planned owner before writing, so the preview and the saved record always agree.
export function ensureImportedPolicies(targets: Contact[], planned: Contact[], importedKeys: Set<string>, mergedPolicies: Policy[]): number {
  let attached = 0;
  const byId = new Map(targets.map(contact => [contact.id, contact]));
  for (const contact of planned) {
    const target = byId.get(contact.id);
    if (!target) continue;
    for (const policy of contact.policies || []) {
      const key = policy.fwd?.key;
      if (!key || !importedKeys.has(key)) continue;
      if ((target.policies || []).some(item => item.id === policy.id || item.fwd?.key === key)) continue;
      const merged = mergedPolicies.find(item => item.id === policy.id || item.fwd?.key === key) || policy;
      target.policies = [...(target.policies || []), merged];
      attached++;
    }
  }
  return attached;
}

export function canonicalContactData(value: unknown): string {
  const ordered = (node: any): any => Array.isArray(node) ? node.map(ordered) : node && typeof node === 'object'
    ? Object.fromEntries(Object.keys(node).sort().map(key => [key, ordered(node[key])])) : node;
  return JSON.stringify(ordered(value));
}
