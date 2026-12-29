import GlobalNotifications from './components/GlobalNotifications';
import CategoryDeleteDialog from './components/CategoryDeleteDialog';
import {notify} from './services/notifications';
import AiSettingsDialog from "./components/AiSettingsDialog";
import CustomerDetailDialog, {
  type CustomerRequest,
} from "./components/CustomerDetailDialog";
import FollowupWorkspace from "./components/FollowupWorkspace";
import { saveFollowupBundle } from "./services/followupWorkspaceStorage";
import Button, { IconButton } from "./components/ui/Button";
import WorkspaceDialog from "./components/WorkspaceDialog";
import {
  categoryIds,
  contactKey,
  contactNameKey,
} from "./services/contactIdentity";
import { excludedPolicyImport } from "./services/policyImportRules";
import {
  saveFollowup,
  saveCustomerProfile,
  saveContactCategory,
} from "./services/followupStorage";
import { profileWritePayload } from "./services/customerProfileMutation";
import { patchPolicyContacts, type SavedPolicyPatch } from "./services/renewalReminderActions";
import { getRenewalSnapshot, rememberRenewalSnapshot, loadRenewalSnapshot } from "./services/renewalCache";
import { readAnalysisPolicies, analysisSpace } from "./services/analysisPolicySnapshot";
import { useCustomerAnalysisRefresh } from "./services/useCustomerAnalysisRefresh";
import { useFollowupEvidence } from "./services/useFollowupEvidence";
import { revision as analysisRevision } from "./services/followupDomain";
import {
  emptyData,
  migrate,
  projectContacts,
  mergePolicies,
  seedFirstFwdPayment,
} from "./services/renewal";
import {
  createPreviewCategories,
  createPreviewContacts,
  isPreviewDataMode,
} from "./services/previewData";
import RenewalWorkspace from "./components/RenewalWorkspace";
import React, { useState, useEffect, useRef } from "react";
import Sidebar from "./components/Sidebar";
import { ContactDirectory } from "./components/ui/ClientPicker";
import { allTagNames, emptyDirectory, remapTags, retagContacts, updateDirectory, type TagChange } from "./services/tagDirectory";
import { loadTagDirectory, saveTagDirectory } from "./services/tagDirectoryStorage";
import AuthGate from "./components/AuthGate";
import { parseInviteCode } from "./services/inviteLinks";
import AccountDialog, {
  AccountMenu,
  type AccountMode,
} from "./components/AccountDialog";
import {
  bootstrap,
  onAuthStateChange,
  signOut,
} from "./services/authService";
import {
  Menu,
  Plus,
  Users,
  UserRound,
  ClipboardList,
  FileText,
  Cloud,
  CloudOff,
} from "lucide-react";
import { ContactList } from "./components/ContactList";
import FollowUpDashboard from "./components/FollowUpDashboard";
import type { PolicyTab } from "./components/PolicyDashboard";
import ImportModal from "./components/ImportModal";
import MingyaImportModal from "./components/MingyaImportModal";
import MingyaCaptureDialog, {RESUME_KEY as MINGYA_CAPTURE_RESUME_KEY} from "./components/MingyaCaptureDialog";
import { KCB_RESUME } from "./components/KachabaoBridgePanel";
import KachabaoImportModal, { type KachaPlan } from "./components/KachabaoImportModal";
import {CollectorGuideDemo} from "./components/PolicyCaptureUI";
import { KachaScopeGuard, type KachaScope } from "./services/kachabaoAuthScope";
import { getBoundSpaceIdentity } from "./services/appSpace";
import FwdImportModal from "./components/FwdImportModal";
import FwdCaptureDialog from "./components/FwdCaptureDialog";
import {
  parseMingyaPayload,
  canonicalContactData,
  type ImportPlan,
  type MingyaPayload,
} from "./services/mingyaImport";
import {
  parseFwdPayload,
  ensureImportedPolicies,
  type ImportPlan as FwdImportPlan,
  type FwdPayload,
} from "./services/fwdImport";
import BatchTagModal from "./components/BatchTagModal";
import ConfirmModal from "./components/ConfirmModal";
import QuickFollowUpModal from "./components/QuickFollowUpModal";
import ChatFollowUpDialog from "./components/ChatFollowUpDialog";
import AudioFollowUpDialog from "./components/AudioFollowUpDialog";
import ManualPolicyModal from "./components/ManualPolicyModal";
import CategoryBoard from "./components/CategoryBoard";
import CategoryManager from "./components/CategoryManager";
import { MobileHeaderActionsContext } from "./components/MobileHeaderActions";
import {
  Contact,
  NewContact,
  ProgressRecord,
  ExtractedTableData,
  Policy,
  Category,
} from "./types";
import {
  saveToCloud,
  loadFromCloud,
  isSupabaseConfigured,
  loadLegacyContactsTable,
  subscribeToDataChanges,
  broadcastDataChange,
  readContactImportSnapshot,
  readKachaAuthority, commitKachaScopedImport, supabase,
  commitContactImport,
  archiveMingyaCapture,
  archiveFwdCapture,
  type ContactImportSnapshot,
} from "./services/supabaseService";

const CATEGORIES_STORAGE_KEY = "wechat-categories";

type MainView = "contacts" | "followups" | "policies";

function isMobileLayout() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px)").matches
  );
}

function readAppLocation(): {
  policyTab: PolicyTab;
  view: MainView;
  customer: CustomerRequest | null;
  policyId?: string;
} {
  const url = new URL(window.location.href);
  const viewParam = url.searchParams.get("view");
  const view: MainView =
    viewParam === "followups" || viewParam === "policies"
      ? viewParam
      : "contacts";
  const validId = (v:string|null) => v && v.length <= 160 && !/[\x00-\x1f\x7f]/.test(v) ? v : null;
  const customerId = validId(url.searchParams.get("customer"));
  const policyId = view === "policies" ? validId(url.searchParams.get("policyId")) : null;
  const tabParam = url.searchParams.get("tab");
  const tab: CustomerRequest["tab"] =
    tabParam === "profile" || tabParam === "policies"
      ? tabParam
      : "followup";
  return {
    view,
    policyTab: view === "policies" && url.searchParams.get("policyTab") === "renewals" ? "renewals" : "all",
    customer: customerId && !policyId ? { id: customerId, tab } : null,
    policyId: policyId || undefined,
  };
}

function appUrl(view: MainView, customer: CustomerRequest | null, policyTab: PolicyTab, policyId?: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  if (view === "policies" && policyTab === "renewals") url.searchParams.set("policyTab", "renewals");
  else url.searchParams.delete("policyTab");
  if (customer) {
    url.searchParams.set("customer", customer.id);
    url.searchParams.set("tab", customer.tab);
  } else {
    url.searchParams.delete("customer");
    url.searchParams.delete("tab");
  }
  if (view === "policies" && policyId) url.searchParams.set("policyId", policyId);
  else url.searchParams.delete("policyId");
  return `${url.pathname}${url.search}${url.hash}`;
}

function mobileHistoryState(
  view: MainView,
  customer: CustomerRequest | null,
  pushed: boolean,
) {
  const current = window.history.state;
  return {
    ...(current && typeof current === "object"
      ? current
      : Object.create(null)),
    __mobileApp: true,
    __mobilePushed: pushed,
    mobileView: view,
    mobileCustomer: customer,
    __mobileDialogStack: [],
  };
}

// 默认类目
const DEFAULT_CATEGORIES: Category[] = [
  {
    id: "cat_default_1",
    name: "潜在客户",
    color: "#F59E0B",
    icon: "UserPlus",
    order: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: "cat_default_2",
    name: "重点跟进",
    color: "#EF4444",
    icon: "Star",
    order: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: "cat_default_3",
    name: "已成交",
    color: "#10B981",
    icon: "CheckCircle",
    order: 2,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
];

const FOLLOW_UP_TAG = "跟进中";
const CLOSED_CUSTOMER_TAG = "成交客户";

// Helper function to categorize policies based on product name
const getPolicyCategory = (name: string): string | null => {
  if (!name) return null;
  const n = name;
  if (
    n.includes("重疾") ||
    n.includes("重大疾病") ||
    n.includes("癌") ||
    n.includes("百病") ||
    n.includes("恶性肿瘤")
  )
    return "重疾险";
  if (
    n.includes("年金") ||
    n.includes("养老") ||
    n.includes("退休") ||
    n.includes("教育")
  )
    return "养老金";
  if (
    n.includes("医疗") ||
    n.includes("住院") ||
    n.includes("医保") ||
    n.includes("门诊")
  )
    return "医疗险";
  if (
    n.includes("寿") ||
    n.includes("增额") ||
    n.includes("两全") ||
    n.includes("储蓄") ||
    n.includes("分红") ||
    n.includes("万能")
  )
    return "储蓄险";
  if (n.includes("意外")) return "意外险";
  if (n.includes("车")) return "车险";
  return "其他保险";
};

/**
 * Helper to automatically apply tags based on business rules:
 * Only auto-apply "成交客户" tag for contacts with policies.
 * Other tags are managed manually by users.
 */
const applyAutoTags = (contact: Contact): Contact => {
  let newTagsSet = new Set(contact.tags);
  let changed = false;

  // Only auto-apply "成交客户" tag for policy records
  const hasPolicies = contact.policies && contact.policies.length > 0;
  if (hasPolicies && !newTagsSet.has(CLOSED_CUSTOMER_TAG)) {
    newTagsSet.add(CLOSED_CUSTOMER_TAG);
    changed = true;
  }

  if (changed) {
    return {
      ...contact,
      tags: Array.from(newTagsSet),
    };
  }

  return contact;
};

const generateId = () => Math.random().toString(36).substr(2, 9);

const cacheContactsLocally = (value: Contact[]) => {
  try {
    const raw = JSON.stringify(value);
    localStorage.setItem("wechat-contacts", raw);
    localStorage.setItem("wechat-contacts-backup", raw);
  } catch {
    console.warn("本地备份不可写，继续使用数据库数据");
  }
};

const MainApp: React.FC<{ userEmail: string; onSignOut: () => void }> = ({ userEmail, onSignOut }) => {
  const previewMode = isPreviewDataMode();
  const [demoGuide,setDemoGuide]=useState<'mingya'|'fwd'|'kachabao'|null>(()=>{
    if(!import.meta.env.DEV||!previewMode)return null;
    const guide=new URLSearchParams(location.search).get('installGuide');
    return guide==='mingya'||guide==='fwd'||guide==='kachabao'?guide:null;
  });
  const [mobileHeaderActionsTarget, setMobileHeaderActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const [policyImportFiles, setPolicyImportFiles] = useState<FileList | null>(
    null,
  );
  const [contacts, setContacts] = useState<Contact[]>(() => {
    const initial = previewMode ? createPreviewContacts() : [];
    if (previewMode) {
      rememberRenewalSnapshot({
        ...emptyData,
        policies: migrate(initial),
      });
    }
    return initial;
  });
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const [contactsSyncError, setContactsSyncError] = useState("");
  const contactsWriteFailedRef = useRef(false);
  const contactsWriteRef = useRef<Promise<unknown>>(Promise.resolve());
  const skipImportSyncRef = useRef<Contact[] | null>(null);
  const importSavingRef = useRef(false);
  const [isMingyaImportOpen, setIsMingyaImportOpen] = useState(false);
  const [isMingyaCaptureOpen, setIsMingyaCaptureOpen] = useState(false);
  const [mingyaPayload, setMingyaPayload] = useState<unknown>(null);
  const [mingyaAutoCaptured, setMingyaAutoCaptured] = useState(false);
  const [kachaOpen, setKachaOpen] = useState(false);
  const [kachaTarget,setKachaTarget]=useState<{label:string;scope:KachaScope|null;generation:number}>({label:'本地预览',scope:null,generation:0});
  const kachaGuard=useRef(new KachaScopeGuard(readKachaAuthority)).current;
  const kachaOpenVersion=useRef(0);
  const kachaExpectedUid=useRef<string|null>(null);
  const kachaResume=useRef(false);
  try { if(sessionStorage.getItem(KCB_RESUME)==='1')kachaResume.current=true; }catch{}
  const kachaSnapshots=useRef(new WeakMap<ContactImportSnapshot,KachaScope>());
  const closeKacha=()=>{kachaOpenVersion.current++;kachaGuard.invalidate();kachaExpectedUid.current=null;setKachaOpen(false);setKachaTarget({label:'本地预览',scope:null,generation:kachaOpenVersion.current});};
  const openKacha=async()=>{
    closeKacha();
    const generation=kachaOpenVersion.current;
    kachaExpectedUid.current=getBoundSpaceIdentity().userId;
    if(previewMode || import.meta.env.VITE_AUTH_BYPASS==='1'){
      kachaResume.current=false;setKachaTarget({label:'本地预览',scope:null,generation});setKachaOpen(true);return;
    }
    try{
      const scope=await kachaGuard.bind();
      if(generation!==kachaOpenVersion.current)return;
      kachaResume.current=false;setKachaTarget({label:scope.label,scope,generation});setKachaOpen(true);
    }catch{
      if(generation!==kachaOpenVersion.current)return;
      notify('无法验证当前保宝账号，请重新登录后再导入。');
    }
  };
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(previewMode || import.meta.env.VITE_AUTH_BYPASS==='1')return;
      const bound=getBoundSpaceIdentity();
      if(event==='SIGNED_OUT'||event==='PASSWORD_RECOVERY'||(event!=='INITIAL_SESSION'&&(!session||(session.user.id!==bound.userId||(kachaExpectedUid.current&&session.user.id!==kachaExpectedUid.current)))))closeKacha();
    });
    try {
      if (kachaResume.current) {
        sessionStorage.removeItem(KCB_RESUME); void openKacha();
      }
    } catch { /* session storage can be disabled; direct entry remains available. */ }
    return()=>{subscription.unsubscribe();kachaOpenVersion.current++;kachaGuard.invalidate();};
  },[]);
  const [isFwdImportOpen, setIsFwdImportOpen] = useState(false);
  const [isFwdCaptureOpen, setIsFwdCaptureOpen] = useState(false);
  const [fwdPayload, setFwdPayload] = useState<unknown>(null);

  const [boardOpen, setBoardOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [isLoaded, setIsLoaded] = useState(previewMode);
  const [linkedSpaceReady, setLinkedSpaceReady] = useState(previewMode);
  const [currentView, setCurrentView] = useState<MainView>(() => readAppLocation().view);
  const [policyTab, setPolicyTab] = useState<PolicyTab>(() => readAppLocation().policyTab);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const closeOutsideMobile = () => {
      if (!media.matches) setMobileAccountOpen(false);
    };
    media.addEventListener("change", closeOutsideMobile);
    return () => media.removeEventListener("change", closeOutsideMobile);
  }, []);
  const [detailPolicyId, setDetailPolicyId] = useState<string | undefined>();
  const [linkedPolicyId, setLinkedPolicyId] = useState(() => readAppLocation().policyId);
  const [linkedCustomer, setLinkedCustomer] = useState(() => Boolean(readAppLocation().customer));
  const dismissLinkedPolicy = () => {setLinkedPolicyId(undefined);window.history.replaceState(mobileHistoryState(currentView,null,false),"",appUrl(currentView,null,policyTab));};
  const [policyScopeId, setPolicyScopeId] = useState<string | null>(null);
  const changeView = (view: MainView, tab: PolicyTab = "all") => {
    setMobileAccountOpen(false);
    if (view === currentView && tab === policyTab && !linkedPolicyId && !linkedCustomer) return;
    if(linkedPolicyId||linkedCustomer) {setLinkedPolicyId(undefined);setLinkedCustomer(false);setCustomerDetail(null);}
    setPolicyScopeId(null);
    setPolicyTab(tab);
    setCurrentView(view);
    window.history.pushState(
      mobileHistoryState(view, null, true),
      "",
      appUrl(view, null, tab),
    );
  };
  const openCustomerDetail = (detail: CustomerRequest) => {
    setLinkedCustomer(false);if(linkedPolicyId)dismissLinkedPolicy();
    setCustomerDetail(detail);
    if (isMobileLayout()) {
      // A search result replaces the open drawer, not the page beneath it.
      const replaceDrawer = isMobileSidebarOpen && window.history.state?.__mobileDialogStack?.length;
      window.history[replaceDrawer ? "replaceState" : "pushState"](
        mobileHistoryState(currentView, detail, true),
        "",
        appUrl(currentView, detail, policyTab),
      );
    }
  };
  const closeCustomerDetail = () => {
    if (linkedCustomer) {setLinkedCustomer(false);setCustomerDetail(null);window.history.replaceState(mobileHistoryState(currentView,null,false),"",appUrl(currentView,null,policyTab));return;}
    if (
      isMobileLayout() &&
      window.history.state?.__mobileApp &&
      window.history.state?.mobileCustomer
    ) {
      if (window.history.state.__mobilePushed) {
        window.history.back();
      } else {
        window.history.replaceState(
          mobileHistoryState(currentView, null, false),
          "",
          appUrl(currentView, null, policyTab),
        );
        setCustomerDetail(null);
      }
      return;
    }
    setCustomerDetail(null);
  };
  const [policyContactId, setPolicyContactId] = useState<string | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState<AccountMode | null>(null);

  // 跟进状态筛选
  const [followUpFilter, setFollowUpFilter] = useState<
    "idle" | "following" | null
  >(null);

  // 类目状态
  const [categories, setCategories] = useState<Category[]>(() =>
    previewMode ? createPreviewCategories() : [],
  );
  const categoryLive=useRef(categories);categoryLive.current=categories;
  const categoryWrites=useRef<Promise<unknown>>(Promise.resolve());
  async function ensureCategory(name:string):Promise<Category>{let result:Category|undefined;const pending=categoryWrites.current.then(async()=>{const existing=categoryLive.current.find(c=>c.name.trim()===name.trim());if(existing){result=existing;return;}const stamp=Date.now();result={id:crypto.randomUUID(),name:name.trim(),color:"#f59e0b",icon:"Tag",order:categoryLive.current.length,createdAt:stamp,updatedAt:stamp};const next=[...categoryLive.current,result];if(!await saveToCloud("categories",next))throw Error("分类未保存，请重试。");categoryLive.current=next;setCategories(next);localStorage.setItem(CATEGORIES_STORAGE_KEY,JSON.stringify(next));});categoryWrites.current=pending.catch(()=>{});await pending;return result!;}
  const [categoryDeleteIds,setCategoryDeleteIds]=useState<string[]|null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [mobileAddOpen, setMobileAddOpen] = useState(false);
  const [openContactManual, setOpenContactManual] = useState(false);
  const [aiSettingsOpen,setAiSettingsOpen]=useState(false);
  const [customerDetail, setCustomerDetail] = useState<CustomerRequest | null>(
    () => readAppLocation().customer,
  );
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  useEffect(() => {
    if (!isModalOpen) setOpenContactManual(false);
  }, [isModalOpen]);
  const [chatImport, setChatImport] = useState<{
    contactId?: string;
    restoreProfile?: boolean;
  } | null>(null);
  const [audioImport, setAudioImport] = useState<{
    contactId?: string;
    restoreProfile?: boolean;
  } | null>(null);

  // Quick Follow Up Modal
  const [isQuickFollowUpOpen, setIsQuickFollowUpOpen] = useState(false);
  const [quickFollowUpContactId, setQuickFollowUpContactId] = useState<
    string | undefined
  >(undefined);
  const [editingRecord, setEditingRecord] = useState<{
    contactId: string;
    record: ProgressRecord;
  } | null>(null);

  // Manual Policy Modal
  const [isManualPolicyOpen, setIsManualPolicyOpen] = useState(false);

  // Selection & Batch Ops
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(
    new Set(),
  );
  const [batchModalState, setBatchModalState] = useState<{
    isOpen: boolean;
    mode: "add" | "remove";
  }>({ isOpen: false, mode: "add" });

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
    onCancel: () => {},
  });

  useEffect(() => {
    const initial = readAppLocation();
    if (isMobileLayout() && !window.history.state?.__mobileApp) {
      window.history.replaceState(
        mobileHistoryState(initial.view, initial.customer, false),
        "",
        appUrl(initial.view, initial.customer, initial.policyTab, initial.policyId),
      );
    }
    const syncFromHistory = () => {
      const next = readAppLocation();
      setPolicyScopeId(null);
      setCurrentView(next.view);
      setPolicyTab(next.policyTab);
      setCustomerDetail(next.customer);
      setLinkedCustomer(Boolean(next.customer)&&!window.history.state?.__mobilePushed);setLinkedPolicyId(next.policyId);
      setIsMobileSidebarOpen(false);
      setAccountOpen(null);
    };
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, []);

  // Debug: capture runtime style system + navigation state
  useEffect(() => {
    try {
      const rootStyles = getComputedStyle(document.documentElement);
      const bodyStyles = getComputedStyle(document.body);
      const primary600 = rootStyles
        .getPropertyValue("--color-primary-600")
        ?.trim();
      const bodyBg = bodyStyles.backgroundColor;

      // Detect whether .btn/.btn-primary rules are actually active
      const probe = document.createElement("button");
      probe.className = "btn btn-primary";
      probe.style.position = "absolute";
      probe.style.left = "-9999px";
      probe.textContent = "probe";
      document.body.appendChild(probe);
      const probeStyles = getComputedStyle(probe);
      const probeBg = probeStyles.backgroundColor;
      const probeMinH = probeStyles.minHeight;
      probe.remove();

      console.log("Style system check:", {
        origin: window.location.origin,
        bodyBg,
        primary600,
        probeBg,
        probeMinH,
      });
    } catch (e) {
      console.error("Style system check failed:", e);
    }
  }, []);

  useEffect(() => {
    console.log("Navigation state:", {
      currentView,
      selectedTagsCount: selectedTags.size,
      contactsCount: contacts.length,
      selectedContactIdsCount: selectedContactIds.size,
      isLoaded,
    });
  }, [
    currentView,
    selectedTags,
    contacts.length,
    selectedContactIds,
    isLoaded,
  ]);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      if (sessionStorage.getItem(MINGYA_CAPTURE_RESUME_KEY) === "1") {
        sessionStorage.removeItem(MINGYA_CAPTURE_RESUME_KEY);
        setIsMingyaCaptureOpen(true);
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
    document.documentElement.dataset.mingyaImport = "1";
    const receive = (event: MessageEvent) => {
      if (importSavingRef.current) return;
      if (
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.type !== "MINGYA_IMPORT_PREVIEW"
      )
        return;
      try {
        const payload = parseMingyaPayload(event.data.payload);
        setMingyaPayload(payload);
        setMingyaAutoCaptured(true);
        setIsMingyaCaptureOpen(false);
        setIsMingyaImportOpen(true);
      } catch {
        /* Invalid messages cannot change customer data. */
      }
    };
    window.addEventListener("message", receive);
    return () => {
      delete document.documentElement.dataset.mingyaImport;
      window.removeEventListener("message", receive);
    };
  }, [isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    document.documentElement.dataset.fwdImport = "1";
    const receiveFwd = (event: MessageEvent) => {
      if (importSavingRef.current) return;
      if (
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.type !== "FWD_IMPORT_PREVIEW"
      )
        return;
      try {
        const payload = parseFwdPayload(event.data.payload);
        setFwdPayload(payload);
        setIsFwdCaptureOpen(false);
        setIsFwdImportOpen(true);
      } catch {
        /* Invalid messages cannot change customer data. */
      }
    };
    window.addEventListener("message", receiveFwd);
    return () => {
      delete document.documentElement.dataset.fwdImport;
      window.removeEventListener("message", receiveFwd);
    };
  }, [isLoaded]);

  const acceptSavedPolicyContacts = (saved: Contact[]) => {
    skipImportSyncRef.current = saved;
    setContacts(saved);
  };
  const acceptPolicyPatch = (patch: SavedPolicyPatch) => {
    setContacts(current => {
      const next = patchPolicyContacts(current, patch);
      if (next !== current) skipImportSyncRef.current = next;
      return next;
    });
  };
  const acceptSavedProfile = (saved: Contact, input: Contact, expected: Contact) => {
    const changed = Object.keys(profileWritePayload(input, expected).contact) as (keyof Contact)[];
    setContacts(current => {
      const next = current.map(contact => {
        if (contact.id !== saved.id) return contact;
        const patched = { ...contact };
        for (const key of changed) {
          // Validating the identity should not also roll back a concurrent identity edit.
          if (JSON.stringify(input[key]) !== JSON.stringify(expected[key]))
            Object.assign(patched, { [key]: saved[key] });
        }
        return patched;
      });
      skipImportSyncRef.current = next;
      return next;
    });
  };
  const beforePolicySave = async () => {
    await contactsWriteRef.current;
    if (contactsWriteFailedRef.current)
      throw new Error("客户资料尚未同步成功，请先重试保存。");
  };

  const adoptCloudContactsIfStale = (snapshot: Pick<ContactImportSnapshot, 'contacts'>) => {
    if (
      canonicalContactData(snapshot.contacts.map(applyAutoTags)) ===
      canonicalContactData(contactsRef.current.map(applyAutoTags))
    )
      return;
    // The open page can be behind the cloud (for example it fell back to an older
    // local cache). Pending writes were already flushed above, so the cloud copy is
    // the newest one: adopt it and continue instead of blocking the import.
    console.warn("当前页面客户资料落后于云端，已采用云端最新资料继续导入。");
    const adopted = snapshot.contacts;
    skipImportSyncRef.current = adopted;
    contactsRef.current = adopted;
    cacheContactsLocally(adopted);
    setContacts(adopted);
  };
  const loadMingyaSnapshot = async (): Promise<ContactImportSnapshot> => {
    await contactsWriteRef.current;
    const snapshot = await readContactImportSnapshot();
    adoptCloudContactsIfStale(snapshot);
    return { ...snapshot, localVersion: JSON.stringify(contactsRef.current) };
  };

  const applyMingyaImport = async (
    snapshot: ContactImportSnapshot,
    plan: ImportPlan,
    payload: MingyaPayload,
  ) => {
    if (importSavingRef.current) throw new Error("正在保存，请稍候。");
    if (JSON.stringify(contactsRef.current) !== snapshot.localVersion)
      throw new Error("客户资料已变化，请关闭后重新预览导入。");
    importSavingRef.current = true;
    try {
      const captureId = await archiveMingyaCapture(snapshot, payload);
      const importedKeys = new Set(
        plan.rows
          .filter(
            (row) => row.action === "新增保单" || row.action === "补充 / 更新",
          )
          .map((row) => row.key),
      );
      for (const contact of plan.contacts)
        for (const policy of contact.policies || []) {
          if (
            policy.mingya &&
            importedKeys.has(policy.mingya.key) &&
            !policy.mingya.captureId
          )
            policy.mingya.captureId = captureId;
        }
      if (JSON.stringify(contactsRef.current) !== snapshot.localVersion)
        throw new Error("客户资料已变化，请重新预览后导入。");
      const renewalData = {
        ...snapshot.renewalData,
        policies: seedFirstFwdPayment(mergePolicies(
          snapshot.renewalData.policies,
          migrate(plan.contacts),
        )),
      };
      const contacts = projectContacts(plan.contacts, renewalData.policies);
      ensureImportedPolicies(contacts, plan.contacts, importedKeys, renewalData.policies);
      await withSaveTimeout(commitContactImport(snapshot, contacts, renewalData), 30000, "写入客户资料超时，请检查网络后重试");
      const saved = await withSaveTimeout(readContactImportSnapshot(), 20000, "保存后读取云端超时");
      const missing: string[] = [];
      for (const contact of plan.contacts) {
        const savedContact = saved.contacts.find((item) => item.id === contact.id);
        for (const policy of contact.policies || []) {
          const key = policy.fwd?.key;
          if (!key || !importedKeys.has(key)) continue;
          if (!savedContact || !(savedContact.policies || []).some((item) => item.fwd?.key === key || item.id === policy.id)) {
            missing.push(`${contact.remarkName || contact.nickname || "客户"} ${policy.policyNumber}`);
          }
        }
      }
      if (missing.length) throw new Error(`云端校验失败：${missing.slice(0, 3).join("、")} 未保存到客户，请重试。`);
      rememberRenewalSnapshot(saved.renewalData);
      skipImportSyncRef.current = saved.contacts;
      setContacts(saved.contacts);
      changeView("policies");
    } finally {
      importSavingRef.current = false;
    }
  };

  const loadFwdSnapshot = async (): Promise<ContactImportSnapshot> => {
    await contactsWriteRef.current;
    const snapshot = await readContactImportSnapshot();
    adoptCloudContactsIfStale(snapshot);
    return { ...snapshot, localVersion: JSON.stringify(contactsRef.current) };
  };

  const loadKachaSnapshot = async (): Promise<ContactImportSnapshot> => {
    await beforePolicySave();
    if (!previewMode && import.meta.env.VITE_AUTH_BYPASS!=='1') {
      const scope=kachaTarget.scope;if(!scope)throw Error('当前保宝账号未完成验证。');
      await kachaGuard.verify(scope);
      const snapshot=await readContactImportSnapshot();
      await kachaGuard.verify(scope);
      if(snapshot.appId!==scope.appId)throw Error('当前保宝数据空间已变化。');
      adoptCloudContactsIfStale(snapshot);
      const result={...snapshot,localVersion:JSON.stringify(contactsRef.current)};
      kachaSnapshots.current.set(result,scope);return result;
    }
    const current=contactsRef.current,renewalData=getRenewalSnapshot() || {...emptyData, policies:migrate(current)};
    return { id:"local",appId:"local",revision:"local",contacts:current,localVersion:JSON.stringify(current),renewalRevision:null,renewalData };
  };
  const applyKacha = async (snapshot:ContactImportSnapshot, plan:KachaPlan, verifySource?:()=>Promise<void>) => {
    if(previewMode||import.meta.env.VITE_AUTH_BYPASS==='1')throw Error('本地预览仅供核对，不可保存真实订单。');
    const scope=kachaSnapshots.current.get(snapshot);
    if(!scope||scope!==kachaTarget.scope)throw Error('当前保宝账号已变化，请重新预览。');
    if (importSavingRef.current||plan.unresolved||!plan.changed) throw Error("请先完成核对。");
    importSavingRef.current=true;
    try {
      await kachaGuard.verify(scope);
      await beforePolicySave();
      if (JSON.stringify(contactsRef.current)!==snapshot.localVersion || (previewMode && snapshot.renewalData!==getRenewalSnapshot())) throw Error("资料已变化，请重新预览。");
      const changedKeys=new Set(plan.items.filter(item=>item.action==="新增"||item.action==="补充").map(item=>item.key));
      const expected=plan.renewalData.policies.filter(p=>p.kachabao&&changedKeys.has(JSON.stringify([p.kachabao.orderId.trim(),p.policyNumber.trim().toUpperCase(),p.effectiveDate.trim()])));
      if(expected.length!==plan.changed) throw Error("导入预览数据不一致，请重新采集。");
      await kachaGuard.commit(scope,verifySource||(()=>Promise.resolve()),authority=>commitKachaScopedImport(authority,snapshot,plan.contacts,plan.renewalData));
      const saved=await readContactImportSnapshot();
      await kachaGuard.verify(scope);
      if(saved.appId!==scope.appId)throw Error('保存后账号已切换，请重新查看。');
      const managed=new Map(saved.renewalData.policies.map(p=>[p.id,p]));
      const owners=new Map(saved.contacts.map(c=>[c.id,c]));
      if(expected.some(p=>managed.get(p.id)?.kachabao?.orderId!==p.kachabao?.orderId||managed.get(p.id)?.applicantId!==p.applicantId||!p.applicantId||!owners.get(p.applicantId)?.policies?.some(x=>x.id===p.id&&x.kachabao?.orderId===p.kachabao?.orderId))) throw Error("保存后校验未通过，请重新预览，不要重复提交。");
      rememberRenewalSnapshot(saved.renewalData);skipImportSyncRef.current=saved.contacts;
      contactsRef.current=saved.contacts;setContacts(saved.contacts);changeView("policies");
    } finally {importSavingRef.current=false;}
  };

  const withSaveTimeout = <T,>(promise: Promise<T>, ms: number, message: string): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => { if (timer) clearTimeout(timer); });
  };
  const applyFwdImport = async (
    snapshot: ContactImportSnapshot,
    plan: FwdImportPlan,
    payload: FwdPayload,
  ) => {
    if (importSavingRef.current) throw new Error("正在保存，请稍候。");
    if (JSON.stringify(contactsRef.current) !== snapshot.localVersion)
      throw new Error("客户资料已变化，请关闭后重新预览导入。");
    importSavingRef.current = true;
    try {
      // The raw capture archive is an audit copy, not the import itself. A large or slow
      // upload must never block saving the customer policies.
      let captureId = "";
      try {
        captureId = await withSaveTimeout(archiveFwdCapture(snapshot, payload), 25000, "原始采集备份上传超时");
      } catch (error) {
        console.warn("FWD 原始采集备份未保存，继续写入客户资料", error);
      }
      const importedKeys = new Set(
        plan.rows
          .filter(
            (row) => row.action === "新增保单" || row.action === "补充 / 更新",
          )
          .map((row) => row.key),
      );
      for (const contact of plan.contacts)
        for (const policy of contact.policies || []) {
          if (
            policy.fwd &&
            importedKeys.has(policy.fwd.key) &&
            !policy.fwd.captureId
          )
            policy.fwd.captureId = captureId;
        }
      if (JSON.stringify(contactsRef.current) !== snapshot.localVersion)
        throw new Error("客户资料已变化，请重新预览后导入。");
      const renewalData = {
        ...snapshot.renewalData,
        policies: seedFirstFwdPayment(mergePolicies(
          snapshot.renewalData.policies,
          migrate(plan.contacts),
        )),
      };
      const contacts = projectContacts(plan.contacts, renewalData.policies);
      ensureImportedPolicies(contacts, plan.contacts, importedKeys, renewalData.policies);
      await withSaveTimeout(commitContactImport(snapshot, contacts, renewalData), 30000, "写入客户资料超时，请检查网络后重试");
      const saved = await withSaveTimeout(readContactImportSnapshot(), 20000, "保存后读取云端超时");
      const missing: string[] = [];
      for (const contact of plan.contacts) {
        const savedContact = saved.contacts.find((item) => item.id === contact.id);
        for (const policy of contact.policies || []) {
          const key = policy.fwd?.key;
          if (!key || !importedKeys.has(key)) continue;
          if (!savedContact || !(savedContact.policies || []).some((item) => item.fwd?.key === key || item.id === policy.id)) {
            missing.push(`${contact.remarkName || contact.nickname || "客户"} ${policy.policyNumber}`);
          }
        }
      }
      if (missing.length) throw new Error(`云端校验失败：${missing.slice(0, 3).join("、")} 未保存到客户，请重试。`);
      rememberRenewalSnapshot(saved.renewalData);
      skipImportSyncRef.current = saved.contacts;
      setContacts(saved.contacts);
      changeView("policies");
    } finally {
      importSavingRef.current = false;
    }
  };

  // 1. Load Data - 优先从云端加载
  useEffect(() => {
    const loadData = async () => {
      if (previewMode) return;
      console.log("Supabase配置状态:", isSupabaseConfigured());

      // 优先从云端加载
      if (isSupabaseConfigured()) {
        try {
          console.log("正在从云端加载数据...");
          const cloudData = await loadFromCloud("contacts");
          if (cloudData && Array.isArray(cloudData)) {
            console.log("从云端加载成功，联系人数量:", cloudData.length);
            const migratedData = cloudData.map((c) => {
              const baseContact: Contact = {
                ...c,
                dealProducts: Array.isArray(c.dealProducts)
                  ? c.dealProducts
                  : c.dealProducts
                    ? [c.dealProducts]
                    : [],
                intentProducts: Array.isArray(c.intentProducts)
                  ? c.intentProducts
                  : [],
                policies: c.policies || [],
              };
              return applyAutoTags(baseContact);
            });
            skipImportSyncRef.current = migratedData;
            setContacts(migratedData);
            cacheContactsLocally(migratedData);
            setLinkedSpaceReady(true);
            setIsLoaded(true);
            console.log("从云端加载成功，联系人数量:", cloudData.length);
            return;
          } else {
            console.log("云端没有数据");
          }

          // 兼容旧版：如果 app_data 没数据，尝试从 contacts 表恢复
          console.log("尝试从旧版 contacts 表恢复...");
          const legacyRows = await loadLegacyContactsTable();
          if (
            legacyRows &&
            Array.isArray(legacyRows) &&
            legacyRows.length > 0
          ) {
            const migratedData = legacyRows.map((r: any) => {
              const baseContact: Contact = {
                id: String(r.id),
                wxid: r.wxid || "",
                nickname: r.nickname || "",
                remarkName: r.remark_name || r.remarkName || r.nickname || "",
                remarkInfo: r.remark_info || r.remarkInfo || "",
                tags: Array.isArray(r.tags)
                  ? r.tags
                  : r.tags
                    ? Array.isArray(r.tags)
                      ? r.tags
                      : []
                    : [],
                avatarUrl: r.avatar_url || r.avatarUrl,
                addedAt: Number(r.added_at || r.addedAt || Date.now()),
                lastDate: r.last_date || r.lastDate,
                progressHistory: Array.isArray(r.progress_history)
                  ? r.progress_history
                  : r.progressHistory || [],
                progress: r.progress || undefined,
                dealProducts: Array.isArray(r.deal_products)
                  ? r.deal_products
                  : r.dealProducts
                    ? Array.isArray(r.dealProducts)
                      ? r.dealProducts
                      : [r.dealProducts]
                    : [],
                intentProducts: Array.isArray(r.intent_products)
                  ? r.intent_products
                  : r.intentProducts || [],
                followUpStatus: r.follow_up_status || r.followUpStatus,
                policies: [],
              };
              return applyAutoTags(baseContact);
            });

            console.log(
              "旧版 contacts 表恢复成功，联系人数量:",
              migratedData.length,
            );
            setContacts(migratedData);
            cacheContactsLocally(migratedData);

            // 写回新同步表，避免下次再丢
            await saveToCloud("contacts", migratedData);
            setLinkedSpaceReady(true);
            setIsLoaded(true);
            console.log(
              "旧版 contacts 表恢复成功，联系人数量:",
              migratedData.length,
            );
            return;
          } else {
            console.log("旧版 contacts 表也没有数据");
          }
        } catch (e) {
          console.error("从云端加载失败:", e);
        }
      }

      // 云端没有数据，从本地存储加载
      const saved = localStorage.getItem("wechat-contacts");
      if (saved) {
        try {
          const parsedData = JSON.parse(saved);
          if (Array.isArray(parsedData) && parsedData.length > 0) {
            console.log("从本地存储加载，联系人数量:", parsedData.length);
            const migratedData = parsedData.map((c) => {
              const baseContact: Contact = {
                ...c,
                dealProducts: Array.isArray(c.dealProducts)
                  ? c.dealProducts
                  : c.dealProducts
                    ? [c.dealProducts]
                    : [],
                intentProducts: Array.isArray(c.intentProducts)
                  ? c.intentProducts
                  : [],
                policies: c.policies || [],
              };
              return applyAutoTags(baseContact);
            });
            setContacts(migratedData);

            // 同步到云端备份
            if (isSupabaseConfigured() && migratedData.length > 0) {
              console.log("正在同步到云端...");
              await saveToCloud("contacts", migratedData);
            }
            setIsLoaded(true);
            console.log("从本地存储加载，联系人数量:", parsedData.length);
            return;
          }
        } catch (e) {
          console.error("本地数据解析失败:", e);
        }
      }

      // 尝试从备份恢复
      const backup = localStorage.getItem("wechat-contacts-backup");
      if (backup) {
        try {
          const parsedData = JSON.parse(backup);
          if (Array.isArray(parsedData) && parsedData.length > 0) {
            console.log("从备份恢复数据...");
            setContacts(parsedData);
            cacheContactsLocally(parsedData);
            setIsLoaded(true);
            console.log("从备份恢复数据...");
            return;
          }
        } catch (e) {
          console.error("备份恢复失败:", e);
        }
      }

      setIsLoaded(true);
      console.log("没有找到任何数据");
    };

    loadData();
  }, []);

  // 2. Save Data - 强制保存到云端
  useEffect(() => {
    if (previewMode) return;
    if (isLoaded && contacts.length > 0) {
      cacheContactsLocally(contacts);
      if (skipImportSyncRef.current === contacts) {
        skipImportSyncRef.current = null;
        return;
      }
      if (isSupabaseConfigured()) {
        contactsWriteRef.current = contactsWriteRef.current
          .catch(() => {})
          .then(async () => {
            const success = await saveToCloud("contacts", contacts);
            contactsWriteFailedRef.current = !success;
            setContactsSyncError(
              success ? "" : "客户资料未保存到数据库，请重试。",
            );
          })
          .catch(() => {
            contactsWriteFailedRef.current = true;
            setContactsSyncError("客户资料未保存到数据库，请重试。");
          });
      }
    }
  }, [contacts, isLoaded]);

  // 3. 订阅实时数据变化（暂时禁用，调试用）
  useEffect(() => {
    // console.log('⏸️ 实时订阅已禁用');
    return () => {};
  }, []);

  // 4. 加载类目数据 - 优先从云端加载
  useEffect(() => {
    const loadCategories = async () => {
      if (previewMode) return;
      // 优先从云端加载
      if (isSupabaseConfigured()) {
        try {
          const cloudData = await loadFromCloud("categories");
          if (cloudData && Array.isArray(cloudData) && cloudData.length > 0) {
            console.log("从云端加载类目成功:", cloudData.length);
            setCategories(cloudData);
            localStorage.setItem(
              CATEGORIES_STORAGE_KEY,
              JSON.stringify(cloudData),
            );
            return;
          }
        } catch (e) {
          console.error("从云端加载类目失败:", e);
        }
      }

      // 云端没有，从本地存储加载
      const saved = localStorage.getItem(CATEGORIES_STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setCategories(parsed);
            return;
          }
        } catch (e) {
          console.error("类目数据解析失败:", e);
        }
      }
      setCategories(DEFAULT_CATEGORIES);
    };
    loadCategories();
  }, []);

  // 5. 保存类目数据 - 同时保存到云端
  useEffect(() => {
    if (previewMode) return;
    if (categories.length > 0) {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
      if (isSupabaseConfigured()) {
        saveToCloud("categories", categories).then((success) => {
          console.log("类目云端保存结果:", success ? "成功" : "失败");
        });
      }
    }
  }, [categories]);

  const [tagDirectory, setTagDirectory] = useState(emptyDirectory);
  const [tagState, setTagState] = useState<"loading" | "failed" | "ready">("loading");
  const [tagRetry, setTagRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setTagState("loading");
    loadTagDirectory().then(directory => {
      if (!cancelled) {
        setTagDirectory(directory);
        setTagState("ready");
      }
    }).catch(() => { if (!cancelled) setTagState("failed"); });
    return () => { cancelled = true; };
  }, [tagRetry]);
  useEffect(() => { if (currentView !== "followups") setBoardOpen(false); }, [currentView]);
  const allTags = React.useMemo(() => allTagNames(tagDirectory, contacts), [tagDirectory, contacts]);
  const tagCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const contact of contacts) for (const name of new Set<string>(contact.tags))
      counts.set(name, (counts.get(name) || 0) + 1);
    return counts;
  }, [contacts]);

  // --- Actions ---

  const handleToggleTag = (tag: string | null) => {
    if (tag === null) {
      setSelectedTags(new Set());
      return;
    }

    setSelectedTags((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(tag)) {
        newSet.delete(tag);
      } else {
        newSet.add(tag);
      }
      return newSet;
    });
  };

  const handleToggleAllTags = (select: boolean) => {
    if (select) {
      setSelectedTags(new Set(allTags));
    } else {
      setSelectedTags(new Set());
    }
  };

  const handleSaveContact = async (
    newContactDataArray: NewContact[],
    requestId?: string,
  ) => {
    for (const [index, data] of newContactDataArray.entries()) {
      const previous =
        editingContact && newContactDataArray.length === 1
          ? editingContact
          : undefined;
      const input: Contact = previous
        ? { ...previous, ...data, id: previous.id }
        : applyAutoTags({
            ...data,
            id: requestId ? `${requestId}-${index}` : crypto.randomUUID(),
            addedAt: Date.now(),
            tags: data.tags?.length ? data.tags : ["潜在客户"],
            followUpStatus: "following",
            policies: data.policies || [],
          });
      if (
        contactsRef.current.some(
          (c) => c.id !== input.id && contactKey(c) === contactKey(input),
        )
      )
        throw new Error(
          "同名联系人已存在，请编辑已有联系人；跟进分类可在工作台中添加。",
        );
      const saved = await saveCustomerProfile(input, previous);
      if (previous) acceptSavedProfile(saved, input, previous);
      else acceptSavedFollowup(saved);
    }
    setEditingContact(null);
  };

  const handleManualAddPolicy = (contactId: string, policy: Policy) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id === contactId) {
          const currentPolicies = [...(c.policies || []), policy];
          const currentTags = new Set(c.tags);
          const currentDealProducts = new Set(c.dealProducts);

          // Auto-tagging based on category
          const category = getPolicyCategory(policy.productName);
          if (category) currentTags.add(category);
          currentDealProducts.add(policy.productName);

          const updatedContact: Contact = {
            ...c,
            policies: currentPolicies,
            tags: Array.from(currentTags),
            dealProducts: Array.from(currentDealProducts),
          };

          return applyAutoTags(updatedContact);
        }
        return c;
      }),
    );
  };

  const handleDeletePolicy = (contactId: string, policyId: string) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id === contactId) {
          const deletedPolicy = (c.policies || []).find(
            (p) => p.id === policyId,
          );
          const updatedPolicies = (c.policies || []).filter(
            (p) => p.id !== policyId,
          );

          // 同步更新 dealProducts - 检查删除的保单产品是否还有其他保单在使用
          const updatedDealProducts = deletedPolicy?.productName
            ? c.dealProducts?.filter((product) => {
                // 如果还有其他保单使用这个产品名称，保留它
                return updatedPolicies.some((p) => p.productName === product);
              })
            : c.dealProducts;

          const updatedContact: Contact = {
            ...c,
            policies: updatedPolicies,
            dealProducts: updatedDealProducts || [],
          };
          return applyAutoTags(updatedContact);
        }
        return c;
      }),
    );
  };

  const handleTableDataSave = (data: ExtractedTableData) => {
    let updatedContacts = [...contacts];
    let newContactsCount = 0;
    let updatedContactsCount = 0;
    let newPoliciesCount = 0;

    const processCustomerItem = (item: any) => {
      if (!item.customerName && !item.idCard) return;

      // 按证件号优先匹配，其次手机号，最后姓名
      const existingIndex = updatedContacts.findIndex(
        (c) =>
          (item.idCard && c.idCard === item.idCard) ||
          (item.phoneNumber && c.phoneNumber === item.phoneNumber) ||
          (item.customerName &&
            (c.remarkName === item.customerName ||
              c.nickname === item.customerName)),
      );

      if (existingIndex >= 0) {
        // 存在则增量更新（保留已有数据，仅补充空字段）
        const existing = updatedContacts[existingIndex];
        updatedContacts[existingIndex] = {
          ...existing,
          phoneNumber: item.phoneNumber || existing.phoneNumber,
          idCard: item.idCard || existing.idCard,
          address: item.address || existing.address,
          bankAccount: item.bankAccount || existing.bankAccount,
        };
        if (item.phoneNumber || item.idCard) {
          updatedContactsCount++;
        }
      } else {
        // 不存在则新增
        updatedContacts.push({
          id: generateId(),
          wxid: "",
          nickname: item.customerName || "",
          remarkName: item.customerName || "未知客户",
          remarkInfo: "Excel表格导入客户",
          tags: ["表格导入"],
          addedAt: Date.now(),
          dealProducts: [],
          intentProducts: [],
          policies: [],
          phoneNumber: item.phoneNumber || "",
          idCard: item.idCard || "",
          address: item.address || "",
          bankAccount: item.bankAccount || "",
        });
        newContactsCount++;
      }
    };

    const processPolicyItem = (item: any) => {
      if (excludedPolicyImport(item.status)) return;
      if (!item.policyNumber && !item.applicantName) return;

      // 按证件号或手机号匹配客户
      let ownerIndex = updatedContacts.findIndex(
        (c) =>
          (item.phoneNumber && c.phoneNumber === item.phoneNumber) ||
          (c.idCard && item.idCard && c.idCard === item.idCard) ||
          c.remarkName === item.applicantName ||
          c.nickname === item.applicantName,
      );

      const newPolicy: Policy = {
        id: generateId(),
        policyNumber: String(item.policyNumber || ""),
        productName: String(item.productName || "未知产品"),
        company: String(item.company || ""),
        premium: String(item.premium || "0"),
        effectiveDate: String(item.effectiveDate || ""),
        status: String(item.status || "有效"),
        applicant: String(item.applicantName || ""),
        insured: String(item.insuredName || ""),
        paymentYears: String(item.paymentYears || ""),
        insuranceType: String(item.insuranceType || ""),
        coverage: String(item.coverage || ""),
      };

      if (ownerIndex >= 0) {
        const contact = updatedContacts[ownerIndex];
        const policies = contact.policies || [];
        // 按保单号去重
        const policyExists = policies.some(
          (p) => p.policyNumber === newPolicy.policyNumber,
        );

        const currentTags = new Set(contact.tags);
        const currentDealProducts = new Set(contact.dealProducts);

        if (newPolicy.productName && newPolicy.productName !== "未知产品") {
          const category = getPolicyCategory(newPolicy.productName);
          if (category) currentTags.add(category);
          currentDealProducts.add(newPolicy.productName);
        }

        if (!policyExists && newPolicy.policyNumber) {
          updatedContacts[ownerIndex] = {
            ...contact,
            policies: [...policies, newPolicy],
            tags: Array.from(currentTags),
            dealProducts: Array.from(currentDealProducts),
          };
          newPoliciesCount++;
        } else if (!policyExists && !newPolicy.policyNumber) {
          // 无保单号但有关联客户，也添加
          updatedContacts[ownerIndex] = {
            ...contact,
            policies: [...policies, newPolicy],
            tags: Array.from(currentTags),
            dealProducts: Array.from(currentDealProducts),
          };
          newPoliciesCount++;
        }
      } else {
        // 未找到对应客户，创建新客户+保单
        const category = getPolicyCategory(item.productName);
        const newTags = [CLOSED_CUSTOMER_TAG];
        if (category) newTags.push(category);

        updatedContacts.push({
          id: generateId(),
          wxid: "",
          nickname: item.applicantName || "未知投保人",
          remarkName: item.applicantName || "未知投保人",
          remarkInfo: "Excel表格导入-保单自动创建",
          tags: newTags,
          addedAt: Date.now(),
          dealProducts:
            item.productName && item.productName !== "未知产品"
              ? [item.productName]
              : [],
          intentProducts: [],
          policies: [newPolicy],
          phoneNumber: item.phoneNumber || "",
          idCard: item.idCard || "",
        });
        newContactsCount++;
        newPoliciesCount++;
      }
    };

    if (data.type === "customer") {
      data.items.forEach(processCustomerItem);
    } else if (data.type === "policy") {
      data.items.forEach(processPolicyItem);
    } else if (data.type === "mixed") {
      data.items.forEach((item) => {
        if (item._rowType === "customer") {
          processCustomerItem(item);
        } else if (item._rowType === "policy") {
          processPolicyItem(item);
        } else {
          if (item.policyNumber) {
            processPolicyItem(item);
          } else if (item.customerName) {
            processCustomerItem(item);
          }
        }
      });
    }

    setContacts(updatedContacts.map(applyAutoTags));
    notify(
      `导入完成！\n新增联系人: ${newContactsCount}\n更新联系人: ${updatedContactsCount}\n新增保单: ${newPoliciesCount}`,
    );
  };

  const acceptSavedFollowup = (contact: Contact) => {
    // Only confirmed note writes trigger this path; merely loading an address
    // book does not enqueue a paid analysis for every customer.
    const noteContent = (c?:Contact) => JSON.stringify((c?.progressHistory||[]).filter(r=>r.kind!=="task").slice().sort((a,b)=>a.id.localeCompare(b.id)));
    if (noteContent(contactsRef.current.find(c=>c.id===contact.id))!==noteContent(contact) && !previewMode)
      customerAnalysis.schedule(contact.id);
    setContacts((current) => {
      const next = current.some((c) => c.id === contact.id)
        ? current.map((c) => (c.id === contact.id ? contact : c))
        : [contact, ...current];
      skipImportSyncRef.current = next;
      return next;
    });
  };
  // A request can succeed on the server while its response is lost. Keep the
  // same identity for retries, and never expose an optimistic person as saved.
  const pendingPeople = useRef(new Map<string, Contact>());
  const createPerson = async (input: string): Promise<Contact> => {
    if (!isLoaded) throw Error("请等待联系人加载完成。");
    const name = input.trim();
    const key = contactNameKey(name);
    if (!key) throw Error("请输入联系人姓名。");
    await beforePolicySave();
    if (contactsRef.current.some(c => contactKey(c) === key))
      throw Error("已有同名联系人，请从列表中选择。");
    const draft: Contact = pendingPeople.current.get(key) || {
      id: crypto.randomUUID(), addedAt: Date.now(), nickname: name, remarkName: name,
      wxid: "", remarkInfo: "", tags: ["潜在客户"], dealProducts: [],
      intentProducts: [], policies: [], progressHistory: [], followUpStatus: "following",
    };
    pendingPeople.current.set(key, draft);
    const saved = previewMode ? draft : await saveCustomerProfile(draft);
    if (saved.id !== draft.id || contactKey(saved) !== key)
      throw Error("未能核对新联系人，请刷新后重试。");
    pendingPeople.current.delete(key);
    acceptSavedFollowup(saved);
    return saved;
  };
  const openChatImport = (contactId?: string) => {
    if (contactId) setIsModalOpen(false);
    setChatImport({ contactId, restoreProfile: isModalOpen });
  };
  const openAudioImport = (contactId?: string) => {
    if (contactId) setIsModalOpen(false);
    setAudioImport({ contactId, restoreProfile: isModalOpen });
  };
  const closeChatImport = (saved?: Contact) => {
    const original = chatImport?.contactId;
    setChatImport(null);
    if (original && chatImport?.restoreProfile) {
      const contact =
        saved || contactsRef.current.find((item) => item.id === original);
      if (contact) {
        setEditingContact(contact);
        setIsModalOpen(true);
      }
    }
  };
  const saveChatFollowup = async (
    contactId: string,
    writes: import("./services/followupMutation").FollowupWrite[],
  ) => {
    await beforePolicySave();
    const saved = await saveFollowupBundle(contactId, { writes });
    acceptSavedFollowup(saved);
    closeChatImport(saved);
  };
  const closeAudioImport = (saved?: Contact) => {
    const original = audioImport?.contactId;
    setAudioImport(null);
    if (original && audioImport?.restoreProfile) {
      const contact =
        saved || contactsRef.current.find((item) => item.id === original);
      if (contact) {
        setEditingContact(contact);
        setIsModalOpen(true);
      }
    }
  };
  const saveAudioFollowup = async (
    contactId: string,
    writes: import("./services/followupMutation").FollowupWrite[],
  ) => {
    await beforePolicySave();
    const saved = await saveFollowupBundle(contactId, { writes });
    acceptSavedFollowup(saved);
    closeAudioImport(saved);
  };
  const completeChatTask = async (
    contactId: string,
    record: ProgressRecord,
  ) => {
    const saved = await saveFollowup(
      contactId,
      "edit",
      { ...record, completed: true },
      record,
    );
    acceptSavedFollowup(saved);
  };
  const handleQuickAddProgress: import("./types").FollowUpSave = async (
    contactId,
    date,
    content,
    newStatus,
    newContactName,
    existingRecordId,
    completed,
    requestId,
    newContactId,
  ) => {
    const existingByName =
      !contactId && newContactName
        ? contactsRef.current.find(
            (c) => contactKey(c) === contactNameKey(newContactName),
          )
        : undefined;
    const id =
      contactId || existingByName?.id || newContactId || crypto.randomUUID();
    const current = contactsRef.current.find((c) => c.id === id);
    const expected = existingRecordId
      ? current?.progressHistory?.find((r) => r.id === existingRecordId)
      : undefined;
    if (existingRecordId && !expected)
      throw new Error("原记录已变化，请刷新后重试。");
    const record: ProgressRecord = {
      ...expected,
      id: existingRecordId || requestId || crypto.randomUUID(),
      date,
      content,
      completed: completed ?? expected?.completed ?? false,
    };
    const newContact: Contact | undefined =
      !current && newContactName
        ? {
            id,
            addedAt: Date.now(),
            wxid: "",
            nickname: newContactName,
            remarkName: newContactName,
            remarkInfo: "快速创建",
            tags: [],
            dealProducts: [],
            intentProducts: [],
            policies: [],
            progressHistory: [],
            followUpStatus: "following",
          }
        : undefined;
    const saved = await saveFollowup(
      id,
      existingRecordId ? "edit" : "add",
      record,
      expected,
      newContact,
    );
    acceptSavedFollowup(saved);
    return saved.id;
  };

  const changeProgress = async (
    contactId: string,
    progressId: string,
    remove: boolean,
  ) => {
    const record = contactsRef.current
      .find((c) => c.id === contactId)
      ?.progressHistory?.find((r) => r.id === progressId);
    if (!record) return;
    try {
      const saved = await saveFollowup(
        contactId,
        remove ? "delete" : "edit",
        remove ? record : { ...record, completed: !record.completed },
        record,
      );
      acceptSavedFollowup(saved);
    } catch (e) {
      notify(e instanceof Error ? e.message : "跟进记录未保存，请重试。",{tone:"error"});
    }
  };
  const handleToggleProgress = (contactId: string, progressId: string) => {
    void changeProgress(contactId, progressId, false);
  };
  const handleDeleteProgress = (contactId: string, progressId: string) => {
    void changeProgress(contactId, progressId, true);
  };

  const handleDeleteContact = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: "删除联系人",
      message: "确定要删除这位联系人吗？此操作无法撤销。",
      isDestructive: true,
      onConfirm: () => {
        const updatedContacts = contacts.filter((c) => c.id !== id);
        setContacts(updatedContacts);
        localStorage.setItem(
          "wechat-contacts",
          JSON.stringify(updatedContacts),
        );
        localStorage.setItem(
          "wechat-contacts-backup",
          JSON.stringify(updatedContacts),
        );
        if (isSupabaseConfigured() && updatedContacts.length > 0) {
        }
        if (selectedContactIds.has(id)) {
          const newSet = new Set(selectedContactIds);
          newSet.delete(id);
          setSelectedContactIds(newSet);
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
    });
  };

  const saveTagChange = async (change: TagChange) => {
    if (tagState !== "ready" || !isLoaded) throw Error("请等待标签加载完成。");
    const next = updateDirectory(tagDirectory, allTags, change);
    const updated = retagContacts(contacts, change);
    if (updated !== contacts) await beforePolicySave();
    await saveTagDirectory(tagDirectory, next, contacts, updated, applyAutoTags, () => contactsRef.current === contacts);
    if (updated !== contacts) {
      skipImportSyncRef.current = updated;
      setContacts(updated);
    }
    setTagDirectory(next);
    setSelectedTags(old => new Set(remapTags([...old], change)));
  };

  const handleRemoveTagFromContact = (contactId: string, tag: string) => {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? { ...c, tags: c.tags.filter((t) => t !== tag) }
          : c,
      ),
    );
  };

  const handleToggleSelect = (id: string) => {
    setSelectedContactIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleSelectAll = (ids: string[]) => {
    setSelectedContactIds(new Set(ids));
  };

  const handleDeselectAll = () => {
    setSelectedContactIds(new Set());
  };

  const handleBatchConfirm = (tags: string[]) => {
    setContacts((prev) =>
      prev.map((contact) => {
        if (selectedContactIds.has(contact.id)) {
          const currentTags = new Set(contact.tags);
          if (batchModalState.mode === "add") {
            tags.forEach((t) => currentTags.add(t));
          } else {
            tags.forEach((t) => currentTags.delete(t));
          }
          return { ...contact, tags: Array.from(currentTags) };
        }
        return contact;
      }),
    );
    handleDeselectAll();
  };

  const handleBatchDelete = () => {
    setConfirmModal({
      isOpen: true,
      title: "批量删除",
      message: `确定要删除选中的 ${selectedContactIds.size} 位联系人吗？此操作无法撤销。`,
      isDestructive: true,
      onConfirm: () => {
        const updatedContacts = contacts.filter(
          (c) => !selectedContactIds.has(c.id),
        );
        setContacts(updatedContacts);
        localStorage.setItem(
          "wechat-contacts",
          JSON.stringify(updatedContacts),
        );
        localStorage.setItem(
          "wechat-contacts-backup",
          JSON.stringify(updatedContacts),
        );
        if (isSupabaseConfigured() && updatedContacts.length > 0) {
        }
        handleDeselectAll();
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
    });
  };

  const handleUpdateStatus = (
    contactId: string,
    newStatus: "idle" | "following",
  ) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (c.id === contactId) {
          const updatedContact = { ...c, followUpStatus: newStatus };
          return applyAutoTags(updatedContact);
        }
        return c;
      }),
    );
  };

  const handleBatchUpdateStatus = (
    ids: string[],
    newStatus: "idle" | "following",
  ) => {
    setContacts((prev) =>
      prev.map((c) => {
        if (ids.includes(c.id)) {
          const updatedContact = { ...c, followUpStatus: newStatus };
          return applyAutoTags(updatedContact);
        }
        return c;
      }),
    );
  };

  const categoryWriteRef = useRef<Promise<void>>(Promise.resolve());
  const updateContactCategory = (
    contactId: string | null,
    name: string | null,
    target: string | null,
    source?: string,
    remove = false,
  ) => {
    const task = categoryWriteRef.current
      .catch(() => {})
      .then(async () => {
        await beforePolicySave();
        acceptSavedFollowup(
          await saveContactCategory(contactId, name, target, source, remove),
        );
      });
    categoryWriteRef.current = task;
    return task;
  };
  const handleRemoveFromFollowUp = (contactId: string, source?: string) =>
    updateContactCategory(contactId, null, null, source, true);
  const handleAddToFollowUp = (contactId: string, target: string) =>
    updateContactCategory(contactId, null, target);
  const handleQuickCreateContact = (name: string, target: string) =>
    updateContactCategory(null, name, target);

  // 类目相关处理函数
  const handleAddCategory = (
    category: Omit<Category, "id" | "createdAt" | "updatedAt">,
  ) => {
    const newCategory: Category = {
      ...category,
      id: generateId(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setCategories((prev) => [...prev, newCategory]);
  };

  const handleUpdateCategory = (id: string, updates: Partial<Category>) => {
    setCategories((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, ...updates, updatedAt: Date.now() } : c,
      ),
    );
  };

  const handleReorderCategories = (reorderedCategories: Category[]) => {
    const now = Date.now();
    setCategories(
      reorderedCategories.map((category, index) => ({
        ...category,
        order: index,
        updatedAt: now,
      })),
    );
  };

  const handleDeleteCategory=(id:string)=>setCategoryDeleteIds([id]);
  async function deleteCategories(ids:string[]){
    for(const c of contactsRef.current){if(!categoryIds(c).some(id=>ids.includes(id)))continue;const next=categoryIds(c).filter(id=>!ids.includes(id));const saved=await saveCustomerProfile({...c,categoryIds:next,categoryId:next[0]||''},c);acceptSavedFollowup(saved);}
    const next=categoryLive.current.filter(c=>!ids.includes(c.id));if(!await saveToCloud("categories",next))throw Error("分类未删除，请重试。");categoryLive.current=next;setCategories(next);localStorage.setItem(CATEGORIES_STORAGE_KEY,JSON.stringify(next));notify("已删除 "+ids.length+" 个分类");
  }

  const handleMoveContactToCategory = (
    contactId: string,
    target: string | null,
    source?: string,
  ) => updateContactCategory(contactId, null, target, source);

  const filteredByCustomer = selectedTags.size ? contacts.filter(c => c.tags.some(tag => selectedTags.has(tag))) : contacts;
  const analysisContext = useFollowupEvidence(contacts, isLoaded && (currentView === "followups" || Boolean(customerDetail)), previewMode);
  const readAnalysisContact = async (id:string) => {
    const scope = analysisSpace();
    const policies = previewMode ? getRenewalSnapshot()?.policies || [] : await readAnalysisPolicies();
    if (scope!==analysisSpace()) throw Error("账号已切换，请重新打开客户。");
    const c=contactsRef.current.find(c=>c.id===id);
    if (!c) throw Error("找不到这位客户，请刷新后重试。");
    analysisContext.acceptPolicies(policies);
    return projectContacts([c],policies,true)[0];
  };
  const saveAnalyzedBundle = async (id:string, bundle:import("./services/followupMutation").FollowupBundle) => {
    const scope=analysisSpace();
    await beforePolicySave();
    if (bundle.analysis) {
      if (scope!==analysisSpace()) throw Error("账号已切换，请重新打开客户。");
      const current = await readAnalysisContact(id);
      if (scope!==analysisSpace() || analysisRevision(current)!==bundle.analysis.revision)
        throw Error("分析期间资料或关联保单已变化，请重新更新。");
    }
    const saved = await saveFollowupBundle(id, bundle);
    if(scope!==analysisSpace()) throw Error("账号已切换，请重新打开客户。");
    // The database RPC writes just the analysis (and its history guard). Do
    // not replace a locally newer profile or policy with the older returned
    // contact snapshot while another save completes.
    if (bundle.analysis && !bundle.writes.length && bundle.snoozedUntil === undefined) {
      setContacts(current => {
        const next = current.map(c=>c.id===id ? {...c, followupAnalysis:saved.followupAnalysis} : c);
        skipImportSyncRef.current = next;
        return next;
      });
    } else acceptSavedFollowup(saved);
    return saved;
  };
  const customerAnalysis=useCustomerAnalysisRefresh({
    resolve:readAnalysisContact,
    save:(c,analysis)=>saveAnalyzedBundle(c.id,{writes:[],analysis,sourceHistory:c.progressHistory||[]}),
  });
  const deleteTask=async(id:string,task:ProgressRecord)=>{const saved=await saveFollowup(id,"delete",task,task);acceptSavedFollowup(saved);return saved;};
  const renderContent = () => {
    if (mobileAccountOpen) {
      return (
        <div className="mobile-account-page">
          <AccountMenu
            userEmail={userEmail}
            onModeChange={setAccountOpen}
            onSignOut={onSignOut}
          />
        </div>
      );
    }
    switch (currentView) {
      case "contacts":
        return (
          <ContactList
            contacts={filteredByCustomer}
            onEdit={(contact) =>
              openCustomerDetail({ id: contact.id, tab: "profile" })
            }
            onDelete={handleDeleteContact}
            filterTags={selectedTags}
            followUpFilter={followUpFilter}
            selectedIds={selectedContactIds}
            onToggleSelect={handleToggleSelect}
            onSelectAll={handleSelectAll}
            onDeselectAll={handleDeselectAll}
            onBatchAddTag={() =>
              setBatchModalState({ isOpen: true, mode: "add" })
            }
            onBatchRemoveTag={() =>
              setBatchModalState({ isOpen: true, mode: "remove" })
            }
            onBatchDelete={handleBatchDelete}
            onRemoveTagFromContact={handleRemoveTagFromContact}
            onClearTags={() => setSelectedTags(new Set())}
            onUpdateStatus={handleUpdateStatus}
            onBatchUpdateStatus={handleBatchUpdateStatus}
          />
        );
      case "followups":
        return (
          <FollowupWorkspace
            boardOpen={boardOpen}
            onBoardChange={setBoardOpen}
            onDeleteTask={deleteTask}
            onOpenMenu={() => setIsMobileSidebarOpen(true)}
            mobileTitle={`跟进记录 (${contacts.filter((c) => (c.progressHistory && c.progressHistory.length > 0) || c.progress).length})`}
            onOpenAiSettings={()=>setAiSettingsOpen(true)}
            onOpenCustomer={(c, evidenceId) =>
              openCustomerDetail({ id: c.id, tab: "followup", evidenceId })
            }
            onManageCategories={() => setIsCategoryManagerOpen(true)}
            contacts={filteredByCustomer}
            analysisContacts={analysisContext.analysisContacts}
            customerAnalysis={customerAnalysis}
            analysisContextReady={analysisContext.ready}
            allContacts={contacts}
            onOpenRenewals={() => changeView("policies", "renewals")}
            onPolicyPatch={acceptPolicyPatch}
            beforePolicySave={beforePolicySave}
            onImport={openChatImport}
            onImportAudio={openAudioImport}
            onEdit={(contact) => {
              setEditingContact(contact);
              setIsModalOpen(true);
            }}
            onSave={saveAnalyzedBundle}
            renderCategories={(open, compact) => (
              <CategoryBoard
                compact={compact}
                embedded
                contacts={filteredByCustomer}
                categories={categories}
                filterTags={selectedTags}
                followUpFilter={followUpFilter}
                categoryFilter={categoryFilter}
                onContactClick={open}
                onStatusChange={handleUpdateStatus}
                onContactMove={handleMoveContactToCategory}
                onRemoveFromFollowUp={handleRemoveFromFollowUp}
                onAddToFollowUp={handleAddToFollowUp}
                onQuickCreateContact={handleQuickCreateContact}
                onCategoryFilter={setCategoryFilter}
                onCategoryReorder={handleReorderCategories}
                onOpenCategoryManager={() => setIsCategoryManagerOpen(true)}
                onImportChat={() => openChatImport()}
                onImportAudio={() => openAudioImport()}
                onCompleteChatTask={completeChatTask}
              />
            )}
          />
        );
      case "policies":
        return (
          <RenewalWorkspace
            policyTab={policyTab}
            onPolicyTab={(tab) => changeView("policies", tab)}
            scopeContactId={policyScopeId}
            onClearScope={() => setPolicyScopeId(null)}
            importFiles={policyImportFiles}
            onImportConsumed={() => setPolicyImportFiles(null)}
            onContacts={acceptSavedPolicyContacts}
            onPolicyPatch={acceptPolicyPatch}
            beforeSave={beforePolicySave}
            contacts={contacts}
            visibleCustomerIds={new Set(filteredByCustomer.map(c=>c.id))}
            filterTags={selectedTags}
            followUpFilter={followUpFilter}
            onOpenCustomer={(contact) =>
              openCustomerDetail({ id: contact.id, tab: "policies" })
            }
            onEditContact={(contact) =>
              openCustomerDetail({ id: contact.id, tab: "profile" })
            }
            onAddPolicy={() => setIsManualPolicyOpen(true)}
            onBatchDeleteContacts={(ids) => {
              setContacts((prev) => prev.filter((c) => !ids.includes(c.id)));
            }}
            onDeletePolicy={handleDeletePolicy}
          />
        );
      default:
        return null;
    }
  };

  return (
    <ContactDirectory.Provider value={{ contacts, create: createPerson }}>
    <div className="buddy-app flex flex-col md:flex-row h-screen w-full bg-white overflow-hidden font-sans">
      <GlobalNotifications/>
      {categoryDeleteIds&&<CategoryDeleteDialog categories={categories.filter(c=>categoryDeleteIds.includes(c.id))} count={contacts.filter(c=>categoryIds(c).some(id=>categoryDeleteIds.includes(id))).length} onClose={()=>setCategoryDeleteIds(null)} onDelete={()=>deleteCategories(categoryDeleteIds)}/>}
      <Sidebar
        onOpenPerson={id => openCustomerDetail({ id, tab: "profile" })}
        tags={allTags}
        selectedTags={selectedTags}
        onSelectTag={handleToggleTag}
        followUpFilter={followUpFilter}
        onFollowUpFilter={setFollowUpFilter}
        onAddNew={() => {
          setEditingContact(null);
          setIsModalOpen(true);
        }}
        tagDirectory={tagDirectory}
        tagCounts={tagCounts}
        tagState={tagState}
        onSaveTagChange={saveTagChange}
        onRetryTags={() => setTagRetry(n => n + 1)}
        onToggleAllTags={handleToggleAllTags}
        totalContacts={contacts.length}
        followUpCount={
          contacts.filter((c) => c.followUpStatus === "following").length
        }
        policyCount={
          contacts.filter((c) =>
            c.policies?.some((p) => !excludedPolicyImport(p.status)),
          ).length
        }
        currentView={currentView}
        onChangeView={(view) => { setBoardOpen(false); changeView(view); }}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        userEmail={userEmail}
        onSignOut={onSignOut}
        onOpenAccount={(mode) => { setIsMobileSidebarOpen(false); setAccountOpen(mode); }}
      />

      <MobileHeaderActionsContext.Provider value={mobileHeaderActionsTarget}>
      <div className="buddy-content flex-1 min-w-0 min-h-0 h-full overflow-hidden relative flex flex-col">
        {/* Mobile Header */}
        {(mobileAccountOpen || currentView !== "followups") && <div className="mobile-app-header md:hidden h-14 bg-white border-b border-gray-100 flex items-center px-4 shrink-0 z-20">
          {!mobileAccountOpen && (
            <IconButton
              onClick={() => setIsMobileSidebarOpen(true)}
              className="-ml-2 text-gray-500 hover:text-gray-900"
              aria-label="筛选与添加"
            >
              <Menu size={22} />
            </IconButton>
          )}
          <span className={`${mobileAccountOpen ? "" : "ml-2"} flex-1 font-semibold text-gray-900`}>
            {mobileAccountOpen
              ? "我的"
              : currentView === "contacts"
              ? "全部联系人"
              : "保单管理"}
            {!mobileAccountOpen && currentView !== "policies" && (
              <span className="buddy-mobile-page-count" aria-label="客户数">
                {contacts.length}
              </span>
            )}
          </span>
          <div
            ref={setMobileHeaderActionsTarget}
            className="mobile-header-actions-slot"
          />
        </div>}

        <div className="buddy-view-content flex-1 min-h-0 overflow-hidden relative">
          {contactsSyncError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 text-sm text-danger-600"
            >
              <span>{contactsSyncError}</span>
              <Button
                className=""
                onClick={() => setContacts([...contactsRef.current])}
                variant="secondary"
                size="sm"
              >
                重试保存
              </Button>
            </div>
          )}
          {renderContent()}
        </div>

        {/* Mobile Bottom Navigation */}
        <div className="mobile-bottom-nav md:hidden h-16 bg-white border-t border-gray-100 shrink-0 z-20" role="navigation" aria-label="底部导航">
          <Button
            onClick={() => changeView("contacts")}
            aria-current={
              !mobileAccountOpen && currentView === "contacts"
                ? "page"
                : undefined
            }
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-md transition-colors ${!mobileAccountOpen && currentView === "contacts" ? "text-gray-900 bg-gray-100" : "text-gray-400"}`}
            variant="plain"
          >
            <Users size={18} />
            <span className="text-xs font-medium">联系人</span>
          </Button>
          <Button
            onClick={() => changeView("followups")}
            aria-current={
              !mobileAccountOpen && currentView === "followups"
                ? "page"
                : undefined
            }
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-md transition-colors ${!mobileAccountOpen && currentView === "followups" ? "text-gray-900 bg-gray-100" : "text-gray-400"}`}
            variant="plain"
          >
            <ClipboardList size={18} />
            <span className="text-xs font-medium">工作台</span>
          </Button>
          <Button
            onClick={() => setMobileAddOpen(true)}
            className="mobile-add-button"
            variant="primary"
            aria-label="添加"
          >
            <Plus size={24} strokeWidth={2} />
          </Button>
          <Button
            onClick={() => changeView("policies")}
            aria-current={
              !mobileAccountOpen && currentView === "policies"
                ? "page"
                : undefined
            }
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-md transition-colors ${!mobileAccountOpen && currentView === "policies" ? "text-gray-900 bg-gray-100" : "text-gray-400"}`}
            variant="plain"
          >
            <FileText size={18} />
            <span className="text-xs font-medium">保单</span>
          </Button>
          <Button
            onClick={() => {
              setAccountOpen(null);
              setMobileAccountOpen(true);
            }}
            aria-current={mobileAccountOpen ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-md transition-colors ${mobileAccountOpen ? "text-gray-900 bg-gray-100" : "text-gray-400"}`}
            variant="plain"
          >
            <UserRound size={18} />
            <span className="text-xs font-medium">我的</span>
          </Button>
        </div>
      </div>
      </MobileHeaderActionsContext.Provider>

      {linkedPolicyId && linkedSpaceReady && (
        <RenewalWorkspace key={linkedPolicyId} contacts={contacts}
          onContacts={acceptSavedPolicyContacts} onPolicyPatch={acceptPolicyPatch} beforeSave={beforePolicySave}
          initialPolicyId={linkedPolicyId} onCloseDetail={dismissLinkedPolicy} trustedLink />
      )}
      {linkedPolicyId && isLoaded && !linkedSpaceReady && (
        <WorkspaceDialog title="保单详情" onClose={dismissLinkedPolicy}><p className="p-4 text-sm">暂时无法从当前账号核实保单，请关闭后重试。</p></WorkspaceDialog>
      )}
      {linkedCustomer && isLoaded && (!linkedSpaceReady || !contacts.some(c=>c.id===customerDetail?.id)) && (
        <WorkspaceDialog title="客户详情" onClose={closeCustomerDetail}><p className="p-4 text-sm">当前账号未找到此客户，或数据尚未同步。请关闭后重试。</p></WorkspaceDialog>
      )}
      {policyContactId && detailPolicyId && !linkedPolicyId && (
        <RenewalWorkspace
          contacts={contacts}
          onContacts={acceptSavedPolicyContacts}
            onPolicyPatch={acceptPolicyPatch}
          beforeSave={beforePolicySave}
          customerId={policyContactId}
          initialPolicyId={detailPolicyId}
          onCloseDetail={() => {
            setPolicyContactId(null);
            setDetailPolicyId(undefined);
          }}
        />
      )}

      {mobileAddOpen && (
        <WorkspaceDialog
          title="添加"
          compact
          className="mobile-quick-add-dialog"
          bodyClassName="mobile-quick-add-body"
          onClose={() => setMobileAddOpen(false)}
        >
          <div className="mobile-quick-add-actions">
            <Button
              variant="plain"
              className="mobile-quick-add-action"
              onClick={() => {
                setMobileAddOpen(false);
                window.setTimeout(() => {
                  setEditingContact(null);
                  setOpenContactManual(true);
                  setIsModalOpen(true);
                }, 0);
              }}
            >
              <UserRound size={20} />
              <span>添加客户</span>
            </Button>
            <Button
              variant="plain"
              className="mobile-quick-add-action"
              onClick={() => {
                setMobileAddOpen(false);
                window.setTimeout(() => setIsManualPolicyOpen(true), 0);
              }}
            >
              <FileText size={20} />
              <span>录入保单</span>
            </Button>
            <Button
              variant="plain"
              className="mobile-quick-add-action"
              onClick={() => {
                setMobileAddOpen(false);
                window.setTimeout(() => {
                  setQuickFollowUpContactId(undefined);
                  setIsQuickFollowUpOpen(true);
                }, 0);
              }}
            >
              <ClipboardList size={20} />
              <span>记录跟进</span>
            </Button>
          </div>
        </WorkspaceDialog>
      )}
      {import.meta.env.DEV&&demoGuide&&<CollectorGuideDemo kind={demoGuide} onClose={()=>setDemoGuide(null)}/>}
      {kachaOpen && <KachabaoImportModal {...{key:kachaTarget.generation,targetAccountLabel:kachaTarget.label,previewOnly:!kachaTarget.scope}} onClose={closeKacha} onLoad={loadKachaSnapshot} onApply={applyKacha}/>}
      <FwdImportModal
        open={isFwdImportOpen}
        initialPayload={fwdPayload}
        onClose={() => {
          setIsFwdImportOpen(false);
          setFwdPayload(null);
        }}
        onLoad={loadFwdSnapshot}
        onApply={applyFwdImport}
      />
      <FwdCaptureDialog
        open={isFwdCaptureOpen}
        onClose={() => setIsFwdCaptureOpen(false)}
        onLegacyImport={() => {
          setIsFwdCaptureOpen(false);
          setFwdPayload(null);
          setIsFwdImportOpen(true);
        }}
      />
      <MingyaImportModal
        open={isMingyaImportOpen}
        initialPayload={mingyaPayload}
        autoCaptured={mingyaAutoCaptured}
        onClose={() => {
          setIsMingyaImportOpen(false);
          setMingyaPayload(null);
          setMingyaAutoCaptured(false);
        }}
        onLoad={loadMingyaSnapshot}
        onApply={applyMingyaImport}
      />
      <MingyaCaptureDialog
        open={isMingyaCaptureOpen}
        onClose={() => setIsMingyaCaptureOpen(false)}
        onLegacyImport={() => {
          setIsMingyaCaptureOpen(false);
          setMingyaPayload(null);
          setMingyaAutoCaptured(false);
          setIsMingyaImportOpen(true);
        }}
      />
      {aiSettingsOpen&&<AiSettingsDialog onClose={()=>setAiSettingsOpen(false)} onSaved={()=>window.dispatchEvent(new Event("ai-settings-changed"))}/>}
      {accountOpen&&<AccountDialog mode={accountOpen} userEmail={userEmail} onClose={()=>setAccountOpen(null)} onModeChange={setAccountOpen} onSignOut={onSignOut}/>}
      {customerDetail && (!linkedCustomer||linkedSpaceReady) && contacts.find((c) => c.id === customerDetail.id) && (
        <CustomerDetailDialog
          key={customerDetail.id}
          contact={contacts.find((c) => c.id === customerDetail.id)!}
          analysisContact={analysisContext.analysisContacts.find(c=>c.id===customerDetail.id)}
          analysisContextReady={analysisContext.ready}
          autoAnalyze={!linkedCustomer || linkedSpaceReady}
          customerAnalysis={customerAnalysis}
          contextError={analysisContext.error}
          initialTab={customerDetail.tab}
          evidenceId={customerDetail.evidenceId}
          categories={categories}
          onCreateCategory={ensureCategory}
          onClose={closeCustomerDetail}
          onEdit={() => {
            setEditingContact(
              contacts.find((c) => c.id === customerDetail.id)!,
            );
            setIsModalOpen(true);
          }}
          onImport={() => openChatImport(customerDetail.id)}
          onImportAudio={() => openAudioImport(customerDetail.id)}
          onSave={saveAnalyzedBundle}
          onMutateHistory={async(kind,record,expected)=>{const saved=await saveFollowup(customerDetail.id,kind,record,expected);acceptSavedFollowup(saved);return saved;}}
          onOpenAiSettings={()=>setAiSettingsOpen(true)}
          onSaveProfile={async(input,expected)=>{
            if(contactsRef.current.some(c=>c.id!==input.id&&contactKey(c)===contactKey(input)))throw Error('同名联系人已存在，请检查备注名。');
            const saved=await saveCustomerProfile(input,expected);acceptSavedProfile(saved,input,expected);return saved;
          }}
          renderPolicies={() => (
            <RenewalWorkspace
              embedded
              contacts={contacts}
              scopeContactId={customerDetail.id}
              onContacts={acceptSavedPolicyContacts}
            onPolicyPatch={acceptPolicyPatch}
              beforeSave={beforePolicySave}
              onEditContact={() => {
                setEditingContact(
                  contacts.find((c) => c.id === customerDetail.id)!,
                );
                setIsModalOpen(true);
              }}
              onAddPolicy={() => {
                setIsManualPolicyOpen(true);
              }}
            />
          )}
        />
      )}
      <ImportModal
        profileOnly={Boolean(customerDetail)}
        onMingyaImport={() => {
          setIsModalOpen(false);
          setMingyaPayload(null);
          setMingyaAutoCaptured(false);
          setIsMingyaCaptureOpen(true);
        }}
        onKachaImport={() => {setIsModalOpen(false);void openKacha();}}
        onFwdImport={() => {
          setIsModalOpen(false);
          setFwdPayload(null);
          setIsFwdCaptureOpen(true);
        }}
        onPolicyImport={(files) => {
          setPolicyImportFiles(files);
          setIsModalOpen(false);
          changeView("policies");
        }}
        onManagePolicies={(id) => {
          setIsModalOpen(false);
          setEditingContact(null);
          changeView("policies");
          setPolicyScopeId(id);
          setSelectedTags(new Set());
          setFollowUpFilter(null);
        }}
        relatedPolicies={
          editingContact
            ? projectContacts(contacts, migrate(contacts), true).find(
                (c) => c.id === editingContact.id,
              )?.policies
            : []
        }
        onPolicyDetail={(p) => {
          if (editingContact) {
            setDetailPolicyId(p.id);
            setPolicyContactId(editingContact.id);
          }
        }}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveContact}
        onImportChat={openChatImport}
        onImportAudio={openAudioImport}
        onPersistFollowup={async (contactId, kind, record, expected) => {
          const saved = await saveFollowup(contactId, kind, record, expected);
          acceptSavedFollowup(saved);
          return saved;
        }}
        onTableSave={handleTableDataSave}
        initialData={editingContact}
        initialTab={openContactManual ? "manual" : undefined}
        allTags={allTags}
      />

      {chatImport && (
        <ChatFollowUpDialog
          onOpenAiSettings={()=>setAiSettingsOpen(true)}
          contacts={contacts}
          initialContactId={chatImport.contactId}
          onSave={saveChatFollowup}
          onClose={() => closeChatImport()}
        />
      )}

      {audioImport && (
        <AudioFollowUpDialog
          onOpenAiSettings={() => setAiSettingsOpen(true)}
          contacts={contacts}
          initialContactId={audioImport.contactId}
          onSave={saveAudioFollowup}
          onSaveProfile={async (input, expected) => {
            const saved = await saveCustomerProfile(input, expected);
            acceptSavedProfile(saved,input,expected);
            return saved;
          }}
          onClose={() => closeAudioImport()}
        />
      )}

      <BatchTagModal
        isOpen={batchModalState.isOpen}
        mode={batchModalState.mode}
        onClose={() =>
          setBatchModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onConfirm={handleBatchConfirm}
        existingTags={allTags}
        selectedCount={selectedContactIds.size}
      />

      <ConfirmModal {...confirmModal} />

      <QuickFollowUpModal
        isOpen={isQuickFollowUpOpen}
        onClose={() => {
          setIsQuickFollowUpOpen(false);
          setEditingRecord(null);
        }}
        contacts={contacts}
        onSave={handleQuickAddProgress}
        initialContactId={quickFollowUpContactId}
        initialRecord={editingRecord?.record}
      />

      <ManualPolicyModal
        initialContactId={customerDetail?.id}
        isOpen={isManualPolicyOpen}
        onClose={() => setIsManualPolicyOpen(false)}
        contacts={contacts}
        onSave={handleManualAddPolicy}
      />

      <CategoryManager
        isOpen={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
        categories={categories}
        onAdd={handleAddCategory}
        onUpdate={handleUpdateCategory}
        onDelete={handleDeleteCategory}
        onReorder={handleReorderCategories}
      />
    </div>
    </ContactDirectory.Provider>
  );
};

type AuthPhase =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "recovery" }
  | { status: "needsInvite"; email: string }
  | { status: "signedIn"; email: string };

const App: React.FC = () => {
  const [phase, setPhase] = useState<AuthPhase>({ status: "loading" });
  const [entryRevision, setEntryRevision] = useState(0);

  useEffect(() => {
    let active = true;
    bootstrap().then((state) => {
      if (!active) return;
      if (state.status === "recovery") {
        setPhase({ status: "recovery" });
      } else if (state.status === "needsInvite") {
        setPhase({
          status: "needsInvite",
          email: state.email,
        });
      } else if (state.status === "signedIn") {
        setPhase({ status: "signedIn", email: state.email });
      } else {
        setPhase({ status: "signedOut" });
      }
    });
    const unsubscribe = onAuthStateChange((event, signedIn) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        setPhase({ status: "recovery" });
      } else if (!signedIn) {
        setPhase({ status: "signedOut" });
      }
    });
    // Opening an invitation in an already-open tab can be a same-document hash
    // navigation. Re-run entry handling and remount the form with the new link.
    const handleEntryLink = () => {
      if (parseInviteCode(window.location.href) === null && !window.location.hash.includes("type=recovery")) return;
      void bootstrap().then(state => {
        if (!active) return;
        setPhase(state);
        setEntryRevision(value => value + 1);
      });
    };
    window.addEventListener("hashchange", handleEntryLink);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("hashchange", handleEntryLink);
    };
  }, []);

  if (phase.status === "loading") {
    return (
      <div
        className="min-h-screen bg-white flex items-center justify-center text-sm text-gray-500"
        role="status"
      >
        正在检查登录状态…
      </div>
    );
  }
  if (phase.status === "signedOut") {
    return <AuthGate key={`auth-${entryRevision}`} mode="auth" onAuthenticated={setPhase} />;
  }
  if (phase.status === "needsInvite") {
    return (
      <AuthGate
        key={`invite-${entryRevision}`}
        mode="invite"
        email={phase.email}
        onAuthenticated={setPhase}
      />
    );
  }
  if (phase.status === "recovery") {
    return <AuthGate mode="recovery" onAuthenticated={setPhase} />;
  }
  return (
    <MainApp
      userEmail={phase.email}
      onSignOut={async () => {
        await signOut();
        setPhase({ status: "signedOut" });
      }}
    />
  );
};

export default App;
