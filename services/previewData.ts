import type { Category, Contact, Policy } from "../types";

const previewCategories: Category[] = [
  {
    id: "preview-key",
    name: "重点跟进",
    color: "#F59E0B",
    icon: "Star",
    order: 0,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "preview-potential",
    name: "潜在客户",
    color: "#3B82F6",
    icon: "UserPlus",
    order: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "preview-closed",
    name: "已成交",
    color: "#10B981",
    icon: "CheckCircle",
    order: 2,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "preview-renewal",
    name: "续期服务",
    color: "#8B5CF6",
    icon: "RefreshCw",
    order: 3,
    createdAt: 1,
    updatedAt: 1,
  },
];

const initialInviteRecords = [
  {
    code: "MC-7K2M9Q4X",
    createdAt: "2026-12-04T02:20:00.000Z",
    usedAt: null,
    usedEmail: null,
  },
  {
    code: "MC-4R8T2N6P",
    createdAt: "2026-12-02T06:45:00.000Z",
    usedAt: "2026-12-03T01:18:00.000Z",
    usedEmail: "friend@example.com",
  },
  {
    code: "MC-9F3H5J7L",
    createdAt: "2026-11-28T08:10:00.000Z",
    usedAt: "2026-11-29T03:26:00.000Z",
    usedEmail: "family@example.com",
  },
];

let inviteRecords = initialInviteRecords.map((item) => ({ ...item }));

function policy(
  id: string,
  contact: Pick<Contact, "remarkName">,
  productName: string,
  company: string,
  premium: string,
  dueDate: string,
  paymentStatus = "未缴费",
  bank?: { bank: string; account: string },
): Policy {
  return {
    id,
    policyNumber: `BB${id.replace(/\D/g, "").padStart(10, "0")}`,
    productName,
    company,
    premium,
    effectiveDate: "2025-08-18",
    status: "正式保单",
    applicant: contact.remarkName,
    insured: contact.remarkName,
    paymentBank: bank?.bank,
    paymentAccount: bank?.account,
    paymentYears: "20年",
    paymentFrequency: "期交-年",
    coveragePeriod: "终身",
    expiryDate: "2095-08-18",
    insuranceType: productName.includes("医疗") ? "医疗险" : "储蓄险",
    payments: [{ date: dueDate, amount: premium, status: paymentStatus }],
  } as Policy;
}

export function isPreviewDataMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const localHost = ["127.0.0.1", "localhost"].includes(
      window.location.hostname,
    );
    return (
      localHost &&
      new URLSearchParams(window.location.search).get("previewData") === "1"
    );
  } catch {
    return false;
  }
}

export function createPreviewCategories(): Category[] {
  return previewCategories.map((item) => ({ ...item }));
}

export function createPreviewContacts(): Contact[] {
  return [
    {
      id: "preview-chen",
      wxid: "chen_wechat",
      nickname: "陈女士",
      remarkName: "陈女士",
      remarkInfo:
        "已确认家庭年预算 6 万元，优先补齐医疗和重疾保障。先生对长期缴费仍有顾虑。",
      phoneNumber: "138 0013 8000",
      birthday: "1988-06-12",
      address: "上海市徐汇区",
      tags: ["高潜客户", "医疗险", "重疾险", "家庭保障"],
      addedAt: 1767000000000,
      lastDate: "2026-12-05",
      followUpStatus: "following",
      categoryId: "preview-key",
      categoryIds: ["preview-key"],
      intentProducts: ["百万医疗", "重疾保障", "教育金"],
      dealProducts: ["百万医疗", "重疾保障"],
      policies: [
        policy(
          "policy-chen-1",
          { remarkName: "陈女士" },
          "安心百万医疗保险（家庭版）",
          "示例人寿",
          "12800",
          "2026-12-18",
        ),
        policy(
          "policy-chen-2",
          { remarkName: "陈女士" },
          "守护终身重大疾病保险",
          "示例人寿",
          "8600",
          "2027-03-08",
          "已缴费",
        ),
      ],
      followupAnalysis: {
        stage: "方案确认",
        blocker: "先生担心长期缴费压力",
        explanation:
          "客户已经接受保障缺口判断，当前需要把缴费压力拆到每年并说明可调整空间。",
        nextAction: "发送两档预算方案，并约周五电话确认",
        script:
          "我把长期缴费拆成两档，先保证医疗和重疾，再根据明年收入调整教育金。",
        evidence: [
          {
            recordId: "chen-record-1",
            quote: "预算可以接受，但先生担心以后每年都要交这么多。",
          },
        ],
        opportunity: {
          type: "follow",
          reason: "客户主动确认了预算和下一次沟通时间",
          trigger: "appointment",
          date: "2026-12-05",
          evidenceIds: ["chen-record-1"],
        },
        todos: [
          {
            content: "发送两档预算方案",
            dueDate: "2026-12-05",
            evidence: [
              {
                recordId: "chen-record-1",
                quote: "预算可以接受，但先生担心以后每年都要交这么多。",
              },
            ],
          },
        ],
        generatedAt: "2026-12-05T01:20:00.000Z",
        revision: "preview-1",
      },
      progressHistory: [
        {
          id: "chen-record-1",
          kind: "communication",
          channel: "wechat",
          date: "2026-12-05",
          content: "客户确认预算可以接受，约周五晚上确认两档缴费方案。",
          completed: true,
        },
        {
          id: "chen-task-1",
          kind: "task",
          date: "2026-12-05",
          content: "发送两档预算方案",
          completed: false,
        },
        {
          id: "chen-record-2",
          kind: "communication",
          channel: "meeting",
          date: "2026-12-03",
          content: "核对家庭现有保障，医疗和重疾保额明显不足。",
          completed: true,
        },
        {
          id: "chen-task-2",
          kind: "task",
          date: "2026-12-08",
          content: "周五电话确认方案",
          completed: false,
        },
      ],
    },
    {
      id: "preview-li",
      wxid: "li_wechat",
      nickname: "李先生",
      remarkName: "李先生",
      phoneNumber: "139 1766 2088",
      birthday: "1979-11-03",
      remarkInfo: "关注养老现金流，计划明年开始领取。",
      tags: ["养老金", "待续期"],
      addedAt: 1766000000000,
      lastDate: "2026-12-04",
      followUpStatus: "following",
      categoryId: "preview-renewal",
      categoryIds: ["preview-renewal"],
      intentProducts: ["年金险"],
      dealProducts: ["年金险"],
      policies: [
        policy(
          "policy-li-1",
          { remarkName: "李先生" },
          "悦享养老年金保险",
          "示例养老",
          "30000",
          "2026-12-10",
          "未缴费",
          { bank: "招商银行", account: "6222 8800 1234 5678" },
        ),
      ],
      progressHistory: [
        {
          id: "li-record-1",
          kind: "communication",
          channel: "phone",
          date: "2026-12-04",
          content: "客户确认续期银行卡余额充足，提醒领取日。",
          completed: true,
        },
        {
          id: "li-task-1",
          kind: "task",
          date: "2026-12-10",
          content: "确认年金续期到账",
          completed: false,
        },
      ],
    },
    {
      id: "preview-wang",
      wxid: "wang_wechat",
      nickname: "王先生",
      remarkName: "王先生",
      phoneNumber: "186 0218 9090",
      birthday: "1991-02-16",
      remarkInfo: "刚组建家庭，关注孩子出生后的保障配置。",
      tags: ["潜在客户", "家庭保障"],
      addedAt: 1765000000000,
      lastDate: "2026-12-01",
      followUpStatus: "idle",
      categoryId: "preview-potential",
      categoryIds: ["preview-potential"],
      intentProducts: ["医疗险", "意外险"],
      dealProducts: [],
      policies: [],
      progressHistory: [
        {
          id: "wang-record-1",
          kind: "communication",
          channel: "wechat",
          date: "2026-12-01",
          content: "客户希望先看家庭医疗和意外保障的基础组合。",
          completed: true,
        },
        {
          id: "wang-task-1",
          kind: "task",
          date: "2026-12-06",
          content: "补充家庭保障基础方案",
          completed: false,
        },
      ],
    },
    {
      id: "preview-zhang",
      wxid: "zhang_wechat",
      nickname: "张女士",
      remarkName: "张女士",
      phoneNumber: "137 6100 5220",
      birthday: "1985-09-24",
      remarkInfo: "已成交客户，当前进入续期服务阶段。",
      tags: ["成交客户", "续期服务", "储蓄险"],
      addedAt: 1764000000000,
      lastDate: "2026-11-29",
      followUpStatus: "following",
      categoryId: "preview-closed",
      categoryIds: ["preview-closed", "preview-renewal"],
      intentProducts: [],
      dealProducts: ["增额终身寿"],
      policies: [
        policy(
          "policy-zhang-1",
          { remarkName: "张女士" },
          "稳享增额终身寿险",
          "示例人寿",
          "50000",
          "2026-12-20",
        ),
      ],
      progressHistory: [
        {
          id: "zhang-record-1",
          kind: "communication",
          channel: "phone",
          date: "2026-11-29",
          content: "客户确认年底前完成续期缴费。",
          completed: true,
        },
        {
          id: "zhang-task-1",
          kind: "task",
          date: "2026-12-18",
          content: "续期缴费前提醒",
          completed: false,
        },
      ],
    },
    {
      id: "preview-zhao",
      wxid: "zhao_wechat",
      nickname: "赵女士",
      remarkName: "赵女士",
      phoneNumber: "158 2188 6104",
      birthday: "1982-04-09",
      remarkInfo: "上次沟通后暂缓，明年再讨论教育金。",
      tags: ["暂缓", "教育金"],
      addedAt: 1763000000000,
      lastDate: "2026-11-18",
      followUpStatus: "idle",
      categoryId: "preview-potential",
      categoryIds: ["preview-potential"],
      intentProducts: ["教育金"],
      dealProducts: [],
      policies: [],
      progressHistory: [
        {
          id: "zhao-record-1",
          kind: "communication",
          channel: "wechat",
          date: "2026-11-18",
          content: "客户计划明年结合收入变化再讨论教育金。",
          completed: true,
        },
      ],
    },
    {
      id: "preview-zhou",
      wxid: "zhou_wechat",
      nickname: "周先生",
      remarkName: "周先生",
      phoneNumber: "136 0181 7742",
      birthday: "1975-07-30",
      remarkInfo: "高净值转介绍客户，关注资产传承。",
      tags: ["转介绍", "高潜客户"],
      addedAt: 1762000000000,
      lastDate: "2026-12-02",
      followUpStatus: "following",
      categoryId: "preview-key",
      categoryIds: ["preview-key"],
      intentProducts: ["终身寿险", "保险金信托"],
      dealProducts: [],
      policies: [],
      progressHistory: [
        {
          id: "zhou-record-1",
          kind: "communication",
          channel: "meeting",
          date: "2026-12-02",
          content: "客户希望先梳理家庭成员和传承目标，再讨论方案。",
          completed: true,
        },
        {
          id: "zhou-task-1",
          kind: "task",
          date: "2026-12-04",
          content: "整理家庭关系图",
          completed: false,
        },
      ],
    },
  ];
}

export function createPreviewInviteCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "MC-";
  for (let index = 0; index < 10; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  inviteRecords = [
    {
      code,
      createdAt: new Date().toISOString(),
      usedAt: null,
      usedEmail: null,
    },
    ...inviteRecords,
  ];
  return code;
}

export function getPreviewInviteRecords() {
  return inviteRecords.map((item) => ({ ...item }));
}
