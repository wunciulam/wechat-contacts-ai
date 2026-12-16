import "../v28-policies.css";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import Button, { IconButton } from "./ui/Button";
import Input, { SearchInput } from "./ui/Input";
import { excludedPolicyImport } from "../services/policyImportRules";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import PolicyStatus from "./PolicyStatus";
import CustomerTags from "./CustomerTags";
import PolicyPaymentSummary, { formatMoney, policyCurrency, PaymentDate } from "./PolicyPaymentSummary";
import {
  ManagedPolicy,
  reminderItems,
} from "../services/renewal";

import React, { useState, useMemo } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Contact, Policy } from "../types";
import {
  ArrowLeft,
  UserRound,
  Shield,
  ChevronDown,
  Edit2,
  Plus,
  Trash2,
  CheckSquare,
  X,
  Bell,
  MoreHorizontal,
  Settings, History, Search as SearchGlyph,
} from "lucide-react";
import { PageHeader } from "./PageHeader";

export type PolicyTab = "all" | "renewals";
interface PolicyDashboardProps {
  policyTab?: PolicyTab;
  onPolicyTab?: (tab: PolicyTab, contact?: Contact) => void;
  renewalContent?: React.ReactNode;
  renewalSearch?: string;
  onRenewalSearch?: (value: string) => void;
  onHistory?: () => void;
  onSettings?: () => void;
  contacts: Contact[];
  embedded?: boolean;
  customerReminders?: React.ReactNode;
  onOpenCustomer?: (contact: Contact) => void;
  scopeContactId?: string | null;
  onClearScope?: () => void;
  onPolicyDetail?: (policy: Policy) => void;
  onImport?: () => void;
  reminderCount?: number;
  filterTags: Set<string>;
  followUpFilter: "idle" | "following" | null;
  onEditContact: (contact: Contact) => void;
  onAddPolicy: () => void;
  onBatchDeleteContacts?: (ids: string[]) => void;
  onDeletePolicy?: (contactId: string, policyId: string) => void;
  onDeletePolicies?: (
    contactId: string,
    policyIds: string[],
    requestId: string,
  ) => Promise<void>;
}

const PolicyDashboard: React.FC<PolicyDashboardProps> = ({
  embedded = false,
  customerReminders,
  onOpenCustomer,
  contacts,
  scopeContactId,
  onClearScope,
  filterTags,
  followUpFilter,
  onEditContact,
  onAddPolicy,
  onBatchDeleteContacts,
  onDeletePolicy,
  onDeletePolicies,
  onPolicyDetail,
  policyTab = "all",
  onPolicyTab,
  renewalContent,
  onHistory,
  onSettings,
  renewalSearch = "",
  onRenewalSearch,
  onImport,
  reminderCount = 0,
}) => {
  const showRenewals = !embedded && policyTab === "renewals";
  const panelId = React.useId();
  const allTab = React.useRef<HTMLButtonElement>(null);
  const dueTab = React.useRef<HTMLButtonElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectionMode, setSelectionMode] = useState(false);
  const [contactMenu, setContactMenu] = useState<Contact | null>(null);
  const [expandedContactIds, setExpandedContactIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  React.useEffect(() => {
    if (scopeContactId) setExpandedContactIds(new Set([scopeContactId]));
  }, [scopeContactId]);

  const [selectedPolicies, setSelectedPolicies] = useState<
    Record<string, Set<string>>
  >({});
  const [deleteTarget, setDeleteTarget] = useState<{
    contactId: string;
    policies: Policy[];
    requestId: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false),
    [deleteError, setDeleteError] = useState("");
  const [compactTable, setCompactTable] = useState(
    () => window.innerWidth < 640,
  );
  React.useEffect(() => {
    const update = () => setCompactTable(window.innerWidth < 640);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const widthKey = "insurance-policy-actions-width";
  const clampWidth = (value: number, max = 360) =>
    Math.min(max, Math.max(112, value));
  const [actionWidth, setActionWidth] = useState(() => {
    try {
      const n = Number(localStorage.getItem(widthKey));
      return Number.isFinite(n) && n >= 112 ? clampWidth(n) : 128;
    } catch {
      return 128;
    }
  });
  const widthRef = React.useRef(actionWidth),
    drag = React.useRef<{ x: number; width: number } | null>(null);
  const resize = (width: number, save = false) => {
    const n = clampWidth(width, compactTable ? 160 : 360);
    widthRef.current = n;
    setActionWidth(n);
    if (save)
      try {
        localStorage.setItem(widthKey, String(n));
      } catch {}
  };
  const visibleActionWidth = compactTable
    ? Math.min(actionWidth, 160)
    : actionWidth;
  const columns = [
    44,
    224,
    226,
    148,
    152,
    152,
    148,
    128,
    116,
    visibleActionWidth,
  ];
  const togglePolicy = (contactId: string, id: string) =>
    setSelectedPolicies((prev) => {
      const ids = new Set(prev[contactId] || []);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ...prev, [contactId]: ids };
    });
  const askDelete = (contactId: string, policies: Policy[]) => {
    if (!policies.length || deleting) return;
    setDeleteError("");
    setDeleteTarget({ contactId, policies, requestId: crypto.randomUUID() });
  };
  const confirmDelete = async () => {
    if (!deleteTarget || !onDeletePolicies || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const ids = deleteTarget.policies.map((p) => p.id);
      await onDeletePolicies(
        deleteTarget.contactId,
        ids,
        deleteTarget.requestId,
      );
      const removed = new Set(ids);
      setSelectedPolicies((prev) =>
        Object.fromEntries(
          (Object.entries(prev) as [string, Set<string>][]).map(
            ([contactId, selected]) => [
              contactId,
              new Set([...selected].filter((id) => !removed.has(id))),
            ],
          ),
        ),
      );
      setDeleteTarget(null);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "删除未保存，请重试。");
    } finally {
      setDeleting(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedContactIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const toggleSelect = (
    id: string,
    e?: { stopPropagation: () => void },
  ) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const customersWithPolicies = useMemo(() => {
    let result = contacts
      .map((c) => ({
        ...c,
        policies: c.policies?.filter((p) => !excludedPolicyImport(p.status)),
      }))
      .filter((c) => c.policies && c.policies.length > 0);
    if (scopeContactId) result = result.filter((c) => c.id === scopeContactId);

    if (filterTags.size > 0) {
      result = result.filter((c) => c.tags.some((tag) => filterTags.has(tag)));
    }

    if (followUpFilter !== null) {
      result = result.filter((c) => (c.followUpStatus === "following" ? "following" : "idle") === followUpFilter);
    }

    return result;
  }, [contacts, filterTags, followUpFilter, scopeContactId]);

  const filteredContactsWithPolicies = useMemo(() => {
    let result = customersWithPolicies;
    if (searchTerm && searchTerm.trim()) {
      const lower = searchTerm.trim().toLowerCase();
      result = result.filter((c) => {
        const matchesPolicy = c.policies?.some(
          (p) =>
            (p.policyNumber && String(p.policyNumber).toLowerCase().includes(lower)) ||
            (p.productName && String(p.productName).toLowerCase().includes(lower)),
        );
        return matchesPolicy;
      });
    }

    return result;
  }, [customersWithPolicies, searchTerm]);

  const allSelected =
    filteredContactsWithPolicies.length > 0 &&
    filteredContactsWithPolicies.every((c) => selectedIds.has(c.id));

  const handleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filteredContactsWithPolicies.map((c) => c.id)));
  };

  const handleBatchDelete = () => {
    if (
      selectedIds.size > 0 &&
      confirm(
        `确定要删除选中的 ${selectedIds.size} 位投保客户吗？此操作将彻底移除他们的所有资料。`,
      )
    ) {
      onBatchDeleteContacts?.(Array.from(selectedIds));
      setSelectedIds(new Set());
    }
  };

  const getTotals = (policies: Policy[]) => {
    const count = policies.length;
    const totals: Record<string, number> = {};
    policies.forEach((p) => {
      // 只计算生效的保单（status 包含"有效"或"正式"，排除"终止"、"退保"、"撤单"）
      const status = p.status || "";
      const isActive =
        (status.includes("有效") || status.includes("正式")) &&
        !status.includes("终止") &&
        !status.includes("退保") &&
        !status.includes("撤单");

      if (isActive) {
        const premiumStr = String(p.premium || "0");
        const val = parseFloat(premiumStr.replace(/[^0-9.]/g, ""));
        if (!isNaN(val)) {
          const currency = policyCurrency(p);
          totals[currency] = (totals[currency] || 0) + val;
        }
      }
    });
    return {
      count,
      totalPremium:
        Object.entries(totals)
          .map(([currency, amount]) => formatMoney(amount, currency))
          .join(" / ") || formatMoney(0),
    };
  };

  const activePolicySearch = showRenewals ? renewalSearch : searchTerm;
  const setActivePolicySearch = (value: string) => showRenewals ? onRenewalSearch?.(value) : setSearchTerm(value);
  const canSearchPolicies = Boolean(activePolicySearch || (showRenewals ? reminderCount : customersWithPolicies.length));
  const policySearchButton = () => canSearchPolicies && (
    <Popover.Root key={policyTab}>
      <Popover.Trigger asChild>
        <IconButton aria-label="搜索保单" title={activePolicySearch ? "搜索保单（已筛选）" : "搜索保单"}
          className={activePolicySearch ? "bg-gray-100 text-gray-900" : ""}>
          <SearchGlyph size={18} />
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label="搜索保单" align="end" sideOffset={8} collisionPadding={12}
          className="ui-popover z-[60] flex w-[min(320px,calc(100vw-24px))] items-center gap-2 rounded-lg border border-gray-200 bg-white p-2 shadow-lg"
          onOpenAutoFocus={event => {
            const input = event.currentTarget instanceof HTMLElement ? event.currentTarget.querySelector("input") : null;
            if (input) { event.preventDefault(); input.focus(); }
          }}>
          <SearchInput type="text" aria-label="搜索保单号、险种" placeholder="搜索保单号、险种…"
            value={activePolicySearch} onChange={event => setActivePolicySearch(event.target.value)} />
          {activePolicySearch && <IconButton aria-label="清除保单搜索" title="清除保单搜索" onClick={event => {
            setActivePolicySearch("");
            event.currentTarget.closest("[role=dialog]")?.querySelector("input")?.focus();
          }}><X size={16} /></IconButton>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );

  return (
    <div className={`flex-1 h-full w-full overflow-hidden flex flex-col bg-white relative ${embedded ? "wb-policy-embedded" : "wb-policy-page"}`}>
      {!embedded && (
        <div className={`policy-dashboard-page-header sticky top-0 z-20 shrink-0 bg-white border-b border-gray-100 ${filteredContactsWithPolicies.length === 0 && !searchTerm.trim() && !renewalSearch.trim() && reminderCount === 0 ? "policy-dashboard-page-header-empty" : ""}`}>
          <PageHeader
            className="wb-policies-toolbar"
            compactMobile
            mobileShowSelect={!showRenewals && filteredContactsWithPolicies.length > 0}
            title="保单管理"
            selectedCount={showRenewals ? 0 : selectedIds.size}
            allSelected={allSelected}
            onSelectAll={showRenewals ? undefined : handleSelectAll}
            actionButton={
              <div className="wb-policy-actions flex gap-2 flex-wrap">
                {policySearchButton()}
                {scopeContactId && onClearScope && (
                  <Button
                    className=""
                    onClick={onClearScope}
                    variant="secondary"
                  >
                    取消客户限定
                  </Button>
                )}
                <Button onClick={onHistory} variant="ghost"><History size={15} />导入记录</Button>
                {showRenewals && <Button onClick={onSettings} variant="secondary">
                  <Settings size={15} />通知设置
                </Button>}
                <Button aria-label="录入保单" onClick={onAddPolicy} className="max-sm:!hidden" variant="primary">
                  <Plus size={16} />
                  <span className="max-sm:hidden">录入保单</span>
                </Button>
              </div>
            }
            mobileActions={
              <>
                {policySearchButton()}
                {scopeContactId && onClearScope && (
                  <IconButton aria-label="取消客户限定" onClick={onClearScope}><ArrowLeft size={20} /></IconButton>
                )}
                <IconButton aria-label="导入记录" onClick={onHistory}><History size={19}/></IconButton>
                {showRenewals && <IconButton aria-label="通知设置" onClick={onSettings}>
                  <Settings size={19} />
                </IconButton>}
                {!showRenewals && filteredContactsWithPolicies.length > 0 && (
                  <IconButton
                    aria-label={
                      selectionMode ? "退出批量选择" : "批量选择"
                    }
                    aria-pressed={selectionMode}
                    onClick={() => {
                      if (selectionMode) {
                        setSelectedIds(new Set());
                        setSelectionMode(false);
                      } else {
                        setSelectionMode(true);
                      }
                    }}
                  >
                    {selectionMode ? (
                      <X size={20} />
                    ) : (
                      <CheckSquare size={20} />
                    )}
                  </IconButton>
                )}
                <IconButton
                  aria-label="录入保单"
                  className="mobile-header-policy-add"
                  onClick={onAddPolicy}
                >
                  <Plus size={20} />
                </IconButton>
              </>
            }
          />
        </div>
      )}
      {!embedded && (
        <div className="wb-policy-tabs" role="tablist" aria-label="保单管理"
          onKeyDown={event => {
            const key = event.key;
            if (!["Home", "End", "ArrowLeft", "ArrowRight"].includes(key)) return;
            event.preventDefault();
            const target = key === "Home" ? "renewals" : key === "End" ? "all" :
              showRenewals ? "all" : "renewals";
            (target === "all" ? allTab : dueTab).current?.focus();
            if (target !== policyTab) onPolicyTab?.(target);
          }}>
          <Button role="tab" variant="plain" ref={dueTab} id={panelId + "-renewals"}
            aria-label="待续期保单" aria-selected={showRenewals} aria-controls={panelId}
            tabIndex={showRenewals ? 0 : -1} onClick={() => !showRenewals && onPolicyTab?.("renewals")}>
            待续期保单 <span>{reminderCount} 份</span>
          </Button>
          <Button role="tab" variant="plain" ref={allTab} id={panelId + "-all"}
            aria-label="全部保单" aria-selected={!showRenewals} aria-controls={panelId}
            tabIndex={showRenewals ? -1 : 0} onClick={() => showRenewals && onPolicyTab?.("all")}>
            全部保单 <span>{customersWithPolicies.length} 人</span>
          </Button>
        </div>
      )}
      {embedded && (
        <div className="case-policy-heading flex flex-wrap items-center gap-3 p-5">
          <h3><Shield size={16} />关联保单</h3>
          <span className="mr-auto text-sm text-gray-600">
            共{" "}
            {filteredContactsWithPolicies.reduce(
              (n, c) => n + (c.policies?.length || 0),
              0,
            )}{" "}
            份保单
          </span>
          <Button size="sm" onClick={onImport}>
            导入保单
          </Button>
          <Button size="sm" onClick={onAddPolicy}>
            录入保单
          </Button>
        </div>
      )}
      {showRenewals ? (
        <div id={panelId} role="tabpanel" aria-labelledby={panelId + "-renewals"}
          className="wb-renewals flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          {renewalContent}
        </div>
      ) : (
      <div {...(!embedded ? { id: panelId, role: "tabpanel", "aria-labelledby": panelId + "-all" } : {})}
        className="policy-dashboard-list flex-1 overflow-y-auto p-4 md:p-6 pb-20 custom-scrollbar space-y-4 md:space-y-6">
        {embedded && filteredContactsWithPolicies.length > 0 && customerReminders}
        {selectionMode && (
          <div className="policy-batch-mobile md:hidden">
            <span>{selectedIds.size} 位客户</span>
            <Button variant="text" onClick={handleSelectAll}>
              {allSelected ? "取消全选" : "全选"}
            </Button>
            <IconButton
              aria-label="批量删除客户"
              disabled={selectedIds.size === 0}
              onClick={handleBatchDelete}
            >
              <Trash2 size={18} />
            </IconButton>
            <IconButton
              aria-label="退出选择"
              onClick={() => {
                setSelectedIds(new Set());
                setSelectionMode(false);
              }}
            >
              <X size={18} />
            </IconButton>
          </div>
        )}
        {filteredContactsWithPolicies.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <Shield size={40} className="mb-4 opacity-50" />
            <p className="text-sm">
              {scopeContactId ? "该客户暂无可展示保单" : "暂无符合条件的保单"}
            </p>
          </div>
        ) : (
          <div className={embedded ? "wb-policy-case-list" : "wb-policy-register"}>
          {!embedded && <div className="wb-policy-legend" aria-hidden="true">
            <span>客户</span><span>保单及近期提醒</span><span>份数</span><span>单期保费合计</span>
          </div>}
          {filteredContactsWithPolicies.map((contact) => {
            const { count, totalPremium } = getTotals(contact.policies || []);
            const policyIds = new Set(
              (contact.policies || []).map((p) => p.id),
            );
            const checkedPolicies = new Set(
              [...(selectedPolicies[contact.id] || [])].filter((id) =>
                policyIds.has(id),
              ),
            );
            const policyAllSelected =
              policyIds.size > 0 && checkedPolicies.size === policyIds.size;
            const isExpanded = embedded || expandedContactIds.has(contact.id);
            const name = contact.remarkName || contact.nickname || "未命名客户";
            const policies = contact.policies || [];
            const reminders = reminderItems(policies.map((p) => ({
              ...p, payments: (p as ManagedPolicy).payments || [],
            })));
            // Keep the first true reminder per policy in chronological order. A
            // search hit must stay visible even if it is not among the first two.
            const firstDue = new Map(reminders.map(item => [item.policy.id, item]));
            const needle = searchTerm.trim().toLowerCase();
            const matches = needle ? policies.filter(p =>
              [p.policyNumber, p.productName].some(value => String(value ?? "").toLowerCase().includes(needle))
            ) : [];
            const highlights = Array.from(new Set([
              ...matches.map(p=>p.id), ...reminders.map(item=>item.policy.id), ...policies.map(p=>p.id),
            ])).slice(0,2).map(id=>policies.find(p=>p.id===id)!);
            const contactReminders = firstDue.size;
            const isSelected = selectedIds.has(contact.id);
            const cardsId = panelId + "-policies-" + contact.id;
            const selectAllPolicies = onDeletePolicies && (
              <input
                type="checkbox"
                aria-label={`全选${name}的保单`}
                disabled={deleting}
                checked={policyAllSelected}
                ref={(e) => {
                  if (e)
                    e.indeterminate =
                      checkedPolicies.size > 0 &&
                      !policyAllSelected;
                }}
                onChange={() =>
                  setSelectedPolicies((prev) => ({
                    ...prev,
                    [contact.id]: policyAllSelected
                      ? new Set()
                      : new Set(policyIds),
                  }))
                }
              />
            );
            return (
              <div
                key={contact.id}
                className="wb-policy-record"
                data-selected={isSelected}
                data-expanded={isExpanded}
              >
                {!embedded && (
                  <div
                    className={`policy-mobile-contact-summary ${selectionMode ? "selection-mode" : ""}`}
                    onClick={() => {
                      if (!selectionMode) toggleExpand(contact.id);
                    }}
                  >
                    {selectionMode ? (
                      <label
                        className="policy-mobile-contact-select"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`选择${contact.remarkName || contact.nickname}`}
                          onChange={() => toggleSelect(contact.id)}
                        />
                      </label>
                    ) : (
                      <IconButton
                        className="policy-mobile-contact-more"
                        aria-label={`${contact.remarkName || contact.nickname}的更多操作`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setContactMenu(contact);
                        }}
                      >
                        <MoreHorizontal size={20} />
                      </IconButton>
                    )}
                    <div className="policy-mobile-contact-main">
                      <Button
                        variant="plain"
                        aria-label={`选择${name}`}
                        aria-pressed={isSelected}
                        className="wb-policy-select-avatar"
                        onClick={(e) => toggleSelect(contact.id, e)}
                      >
                        {isSelected ? <CheckSquare size={18} /> : <WorkbenchAvatar name={name} size={32} />}
                      </Button>
                      <WorkbenchAvatar name={name} size={32} className="wb-policy-touch-avatar" />
                      <div className="policy-mobile-contact-copy min-w-0">
                        <div className="policy-mobile-contact-title">
                          <Button variant="plain" className="policy-mobile-contact-name"
                            onClick={(e) => {e.stopPropagation(); onOpenCustomer?.(contact);}}>
                            {name}
                          </Button>
                          <span className="wb-policy-phone">{contact.phoneNumber || "无手机号"}</span>
                          <IconButton
                            aria-label="修改标签" title="修改标签"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditContact(contacts.find((c) => c.id === contact.id) || contact);
                            }}
                            className="policy-mobile-edit-tags">
                            <Edit2 size={13} />
                          </IconButton>
                        </div>
                        {!!contact.tags.length && <div className="wb-policy-tags"><CustomerTags tags={contact.tags} /></div>}
                      </div>
                    </div>
                    <div className="wb-policy-highlights">
                      {!isExpanded && highlights.map(policy=>{
                        const item = firstDue.get(policy.id);
                        return <Button key={policy.id} variant="plain" className="wb-policy-product"
                          title={policy.productName || policy.policyNumber}
                          onClick={e=>{e.stopPropagation();onPolicyDetail?.(policy)}}>
                          <span>{policy.productName || policy.policyNumber || "未命名保单"}</span>
                          {item && <PaymentDate date={item.date} estimated={item.estimated} kind={item.type} showKind/>}
                        </Button>;
                      })}
                      {((!isExpanded && policies.length>highlights.length) || contactReminders>0 || (isExpanded && onDeletePolicies)) && (
                        <div className="wb-policy-links">
                          {isExpanded && selectAllPolicies && (
                            <label className="wb-policy-all" onClick={event => event.stopPropagation()}>
                              {selectAllPolicies}全选保单
                            </label>
                          )}
                          {!isExpanded && policies.length>highlights.length && <Button variant="plain" aria-expanded={false}
                            onClick={e=>{e.stopPropagation();toggleExpand(contact.id)}}>
                            另有 {policies.length-highlights.length} 份
                          </Button>}
                          {contactReminders>0 && <Button variant="plain" className="policy-mobile-reminder"
                            onClick={e=>{e.stopPropagation();onPolicyTab?.("renewals", contact)}}>
                            <Bell size={12}/>{contactReminders} 份保单待处理
                          </Button>}
                        </div>
                      )}
                    </div>
                    <div className="policy-mobile-summary-stats">
                      <div className="wb-policy-qty"><small>保单数量</small><span>{count} 份</span></div>
                      <div className="wb-policy-total"><small>单期保费合计</small><span>{totalPremium}</span></div>
                      <IconButton
                        className="wb-policy-expander"
                        aria-controls={isExpanded ? cardsId : undefined}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? "收起" : "展开"}${name}的保单`}
                        onClick={(e) => {e.stopPropagation();toggleExpand(contact.id);}}>
                        <ChevronDown size={17} />
                      </IconButton>
                    </div>
                  </div>
                )}
                {isExpanded && (
                  <div id={cardsId} role="group" aria-label={`${name}的保单明细`} className="policy-mobile-expanded">
                    {onDeletePolicies && checkedPolicies.size > 0 && (
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                        <span className="mr-auto text-gray-600">
                          已选 {checkedPolicies.size} 份保单
                        </span>
                        <Button
                          disabled={deleting}
                          className=""
                          onClick={() =>
                            setSelectedPolicies((prev) => ({
                              ...prev,
                              [contact.id]: new Set(),
                            }))
                          }
                          variant="secondary"
                        >
                          取消选择
                        </Button>
                        <Button
                          disabled={deleting}
                          className=""
                          onClick={() =>
                            askDelete(
                              contact.id,
                              (contact.policies || []).filter((p) =>
                                checkedPolicies.has(p.id),
                              ),
                            )
                          }
                          variant="primary"
                        >
                          删除所选
                        </Button>
                      </div>
                    )}
                    <div className={embedded ? "policy-mobile-cards md:hidden" : "policy-mobile-cards wb-register-cards"}>
                      {contact.policies?.map((policy) => (
                        <article
                          key={policy.id}
                          className="policy-mobile-card"
                          data-selected={checkedPolicies.has(policy.id)}
                        >
                          <header className="policy-mobile-card-header">
                            {onDeletePolicies && (
                              <label className="policy-mobile-card-check">
                                <input
                                  type="checkbox"
                                  aria-label={`选择保单${policy.policyNumber || policy.productName}`}
                                  checked={checkedPolicies.has(policy.id)}
                                  disabled={deleting}
                                  onChange={() =>
                                    togglePolicy(contact.id, policy.id)
                                  }
                                />
                              </label>
                            )}
                            <Button
                              className="policy-mobile-card-title"
                              onClick={() => onPolicyDetail?.(policy)}
                              variant="plain"
                            >
                              {policy.productName || "未命名保单"}
                            </Button>
                            {embedded ? <PolicyStatus status={policy.status} /> : (
                              <span className="wb-register-status"><PolicyStatus status={policy.status} /></span>
                            )}
                          </header>
                          {!embedded ? (
                            <RegisterPolicyFacts policy={policy} reminder={firstDue.get(policy.id)} />
                          ) : (
                            <dl className="policy-mobile-card-fields">
                              <div>
                                <dt>保单号</dt>
                                <dd>{policy.policyNumber || "待补充"}</dd>
                              </div>
                              <div>
                                <dt>单期保费</dt>
                                <dd>
                                  {formatMoney(
                                    policy.premium,
                                    policyCurrency(policy),
                                  )}
                                  {policy.insuranceLevy ? <span className="mt-1 block text-xs text-gray-500">保险征费 {formatMoney(policy.insuranceLevy, policyCurrency(policy))}</span> : null}
                                </dd>
                              </div>
                              <div className="policy-mobile-card-wide">
                                <dt>下次缴费</dt>
                                <dd>
                                  <PolicyPaymentSummary
                                    policy={{
                                      ...policy,
                                      payments:
                                        (policy as ManagedPolicy).payments || [],
                                    }}
                                  />
                                </dd>
                              </div>
                              <div>
                                <dt>缴费方式</dt>
                                <dd>{policy.paymentFrequency || "待补充"}</dd>
                              </div>
                              <div>
                                <dt>缴费期间</dt>
                                <dd>{policy.paymentYears || "待补充"}</dd>
                              </div>
                              <div>
                                <dt>投保人</dt>
                                <dd>{policy.applicant || "待补充"}</dd>
                              </div>
                              <div>
                                <dt>被保人</dt>
                                <dd>{policy.insured || "待补充"}</dd>
                              </div>
                              <div>
                                <dt>生效日期</dt>
                                <dd>{policy.effectiveDate || "待补充"}</dd>
                              </div>
                            </dl>
                          )}
                          <footer className="policy-mobile-card-actions">
                            <Button
                              onClick={() => onPolicyDetail?.(policy)}
                              variant="secondary"
                              size="sm"
                            >
                              查看详情
                            </Button>
                            <IconButton
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onDeletePolicies)
                                  askDelete(contact.id, [policy]);
                                else
                                  onDeletePolicy?.(contact.id, policy.id);
                              }}
                              className="text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                              title="删除保单"
                              aria-label="删除保单"
                            >
                              <Trash2 size={16} />
                            </IconButton>
                          </footer>
                        </article>
                      ))}
                    </div>
                    {embedded && <div className="policy-mobile-table-wrap hidden md:block max-w-full bg-white overflow-x-auto">
                      <table
                        className="policy-mobile-table w-full table-fixed text-left text-sm"
                        style={{
                          minWidth: columns
                            .slice(onDeletePolicies ? 0 : 1)
                            .reduce((a, b) => a + b, 0),
                        }}
                      >
                        <colgroup>
                          {columns
                            .slice(onDeletePolicies ? 0 : 1)
                            .map((w, i) => (
                              <col
                                key={i}
                                style={
                                  i === (onDeletePolicies ? 1 : 0)
                                    ? undefined
                                    : { width: w }
                                }
                              />
                            ))}
                        </colgroup>
                        <thead className="bg-gray-50 text-gray-500 font-medium text-xs  border-b border-gray-200">
                          <tr className="divide-x divide-gray-100">
                            {onDeletePolicies && (
                              <th className="px-3 py-3">
                                {selectAllPolicies}
                              </th>
                            )}
                            <th className="px-4 py-3">险种名称</th>
                            <th className="px-4 py-3">下次缴费 / 应缴金额</th>
                            <th className="px-4 py-3">保单号</th>
                            <th className="px-4 py-3 text-right">保费</th>
                            <th className="px-4 py-3 whitespace-nowrap">
                              缴费方式 / 期间
                            </th>
                            <th className="px-4 py-3">投保人/被保人</th>
                            <th className="px-4 py-3">生效日期</th>
                            <th className="px-4 py-3">状态</th>
                            <th className="sticky right-0 z-20 border-l border-gray-200 bg-gray-50 px-4 py-3 text-right whitespace-nowrap">
                              操作
                              <span
                                role="separator"
                                tabIndex={0}
                                aria-orientation="vertical"
                                aria-label="调整操作列宽度"
                                aria-valuemin={112}
                                aria-valuemax={compactTable ? 160 : 360}
                                aria-valuenow={visibleActionWidth}
                                title="拖动调整操作列宽度；双击恢复默认"
                                className="absolute inset-y-0 left-0 w-2 cursor-col-resize touch-none select-none hover:bg-gray-200 focus:bg-gray-200"
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  drag.current = {
                                    x: e.clientX,
                                    width: visibleActionWidth,
                                  };
                                  e.currentTarget.setPointerCapture(
                                    e.pointerId,
                                  );
                                }}
                                onPointerMove={(e) => {
                                  if (drag.current)
                                    resize(
                                      drag.current.width +
                                        drag.current.x -
                                        e.clientX,
                                    );
                                }}
                                onPointerUp={(e) => {
                                  if (!drag.current) return;
                                  drag.current = null;
                                  resize(widthRef.current, true);
                                  e.currentTarget.releasePointerCapture(
                                    e.pointerId,
                                  );
                                }}
                                onPointerCancel={() => {
                                  drag.current = null;
                                  resize(widthRef.current, true);
                                }}
                                onDoubleClick={() => resize(128, true)}
                                onKeyDown={(e) => {
                                  if (
                                    [
                                      "ArrowLeft",
                                      "ArrowRight",
                                      "Home",
                                      "End",
                                    ].includes(e.key)
                                  ) {
                                    e.preventDefault();
                                    resize(
                                      e.key === "Home"
                                        ? 112
                                        : e.key === "End"
                                          ? compactTable
                                            ? 160
                                            : 360
                                          : visibleActionWidth +
                                            (e.key === "ArrowLeft" ? 16 : -16),
                                      true,
                                    );
                                  }
                                }}
                              />
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {contact.policies?.map((policy) => {
                            const managed = {
                              ...policy,
                              payments:
                                (policy as ManagedPolicy).payments || [],
                            };
                            return (
                              <tr
                                key={policy.id}
                                className="policy-mobile-row group hover:bg-gray-50 transition-colors"
                              >
                                {onDeletePolicies && (
                                  <td className="policy-mobile-select px-3 py-3">
                                    <input
                                      type="checkbox"
                                      aria-label={`选择保单${policy.policyNumber || policy.productName}`}
                                      checked={checkedPolicies.has(policy.id)}
                                      disabled={deleting}
                                      onChange={() =>
                                        togglePolicy(contact.id, policy.id)
                                      }
                                    />
                                  </td>
                                )}
                                <td data-label="险种名称" data-field="product" className="px-4 py-3 font-medium text-gray-700">
                                  <Button
                                    className="max-w-full break-words text-left hover:underline"
                                    onClick={() => onPolicyDetail?.(policy)}
                                    variant="plain"
                                  >
                                    {policy.productName}
                                  </Button>
                                </td>
                                <td data-label="下次缴费" className="px-4 py-3 text-xs">
                                  <PolicyPaymentSummary policy={managed} />
                                </td>
                                <td
                                  title={policy.policyNumber}
                                  data-label="保单号"
                                  className="overflow-hidden text-ellipsis px-4 py-3 whitespace-nowrap tabular-nums text-gray-500 text-xs"
                                >
                                  {policy.policyNumber}
                                </td>
                                <td data-label="保费" className="px-4 py-3 whitespace-nowrap text-right tabular-nums font-medium text-gray-900">
                                  {formatMoney(
                                    policy.premium,
                                    policyCurrency(policy),
                                  )}
                                  {policy.insuranceLevy ? <small className="mt-1 block text-xs font-normal text-gray-500">征费 {formatMoney(policy.insuranceLevy, policyCurrency(policy))}</small> : null}
                                </td>
                                <td data-label="缴费方式 / 期间" className="px-4 py-3 text-gray-500 text-xs">
                                  <span className="block whitespace-nowrap">
                                    {policy.paymentFrequency || "待补充"}
                                  </span>
                                  <span className="mt-1 block whitespace-nowrap">
                                    {policy.paymentYears || "待补充"}
                                  </span>
                                </td>
                                <td data-label="投保人 / 被保人" className="px-4 py-3 text-gray-600">
                                  <span className="block break-words">
                                    {policy.applicant}
                                  </span>
                                  <span className="mt-1 block break-words text-gray-500">
                                    {policy.insured}
                                  </span>
                                </td>
                                <td data-label="生效日期" className="px-4 py-3 whitespace-nowrap text-gray-500 text-xs">
                                  {policy.effectiveDate}
                                </td>
                                <td data-label="状态" className="px-4 py-3">
                                  <PolicyStatus status={policy.status} />
                                </td>
                                <td className="policy-mobile-actions sticky right-0 z-10 border-l border-gray-200 bg-white px-4 py-3 text-right whitespace-nowrap group-hover:bg-gray-50">
                                  <Button
                                    className=""
                                    onClick={() => onPolicyDetail?.(policy)}
                                    variant="ghost"
                                    size="sm"
                                  >
                                    详情
                                  </Button>
                                  <IconButton
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (onDeletePolicies)
                                        askDelete(contact.id, [policy]);
                                      else
                                        onDeletePolicy?.(contact.id, policy.id);
                                    }}
                                    className="text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                    title="删除保单"
                                    aria-label="删除保单"
                                  >
                                    <Trash2 size={14} />
                                  </IconButton>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>}
                  </div>
                )}
              </div>
            );
          })}
          </div>
        )}
      </div>
      )}

      {contactMenu && (
        <WorkspaceDialog
          title={`${contactMenu.remarkName || contactMenu.nickname}的操作`}
          compact
          className="mobile-contact-actions-dialog"
          bodyClassName="mobile-contact-actions-body"
          onClose={() => setContactMenu(null)}
        >
          <div className="mobile-contact-actions">
            <Button
              variant="plain"
              className="mobile-contact-action"
              onClick={() => {
                const contact = contactMenu;
                setContactMenu(null);
                onEditContact(contact);
              }}
            >
              <Edit2 size={18} />
              <span>修改客户标签</span>
            </Button>
            {onOpenCustomer && (
              <Button
                variant="plain"
                className="mobile-contact-action"
                onClick={() => {
                  const contact = contactMenu;
                  setContactMenu(null);
                  onOpenCustomer(contact);
                }}
              >
                <UserRound size={18} />
                <span>查看客户资料</span>
              </Button>
            )}
          </div>
        </WorkspaceDialog>
      )}

      {deleteTarget && (
        <WorkspaceDialog
          title={`删除 ${deleteTarget.policies.length} 份保单`}
          size="confirm"
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <p className="text-sm leading-relaxed text-gray-600">
            所选保单及缴费记录将从关联客户中移除。
          </p>
          <ul className="mt-4 space-y-3">
            {deleteTarget.policies.map((p) => (
              <li key={p.id} className="border-b border-gray-100 pb-3">
                <p className="text-sm break-words">{p.productName}</p>
                <p className="mt-1 text-xs text-gray-500 break-all">
                  {p.policyNumber || "未填写保单号"}
                </p>
              </li>
            ))}
          </ul>
          {deleteError && (
            <p role="alert" className="mt-3 text-sm text-danger-600">
              {deleteError}
            </p>
          )}
          <WorkspaceDialogFooter>
            <Button
              className=""
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              variant="secondary"
            >
              取消
            </Button>
            <Button
              className=""
              disabled={deleting}
              onClick={confirmDelete}
              variant="primary"
            >
              {deleting ? "正在删除…" : "确认删除"}
            </Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialog>
      )}
      {!showRenewals && selectedIds.size > 0 && (
        <div className="policy-batch-desktop fixed sm:absolute bottom-4 sm:bottom-8 left-4 sm:left-1/2 right-4 sm:right-auto sm:-translate-x-1/2 bg-white shadow-lg border border-gray-200 rounded-lg px-2 py-2 flex items-center gap-2 animate-in slide-in-from-bottom-4 z-50 overflow-x-auto no-scrollbar">
          <div className="px-3 sm:px-4 py-2 bg-gray-900 rounded text-xs sm:text-sm font-medium text-white whitespace-nowrap">
            {selectedIds.size} 位客户
          </div>
          <Button
            onClick={handleBatchDelete}
            className="flex items-center gap-1.5 sm:gap-2 px-4 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap"
            variant="plain"
          >
            <Trash2 size={14} className="sm:w-4 sm:h-4" />
            <span>批量删除</span>
          </Button>
          <IconButton
            onClick={() => setSelectedIds(new Set())}
            className="text-gray-500 hover:text-gray-900 shrink-0"
            aria-label="关闭"
          >
            <X size={18} className="sm:w-5 sm:h-5" />
          </IconButton>
        </div>
      )}
    </div>
  );
};

// The register card has the same business fields at every width. An expiry
// reminder is not an instalment; never present its premium as an amount due.
function RegisterPolicyFacts({ policy, reminder }: {
  policy: Policy;
  reminder?: ReturnType<typeof reminderItems>[number];
}) {
  const currency = policyCurrency(policy);
  return (
    <dl className="wb-card-facts">
      <div className="wb-card-payment">
        {reminder?.type === "renewal" ? (
          <>
            <dt>到期续保</dt>
            <dd><PaymentDate date={reminder.date} estimated={reminder.estimated} kind="renewal" /></dd>
          </>
        ) : (
          <>
            <dt>下次缴费</dt>
            <dd><PolicyPaymentSummary policy={{ ...policy, payments: (policy as ManagedPolicy).payments || [] }} /></dd>
          </>
        )}
      </div>
      <div><dt>保单号</dt><dd>{policy.policyNumber || "待补充"}</dd></div>
      <div><dt>生效日期</dt><dd>{policy.effectiveDate || "待补充"}</dd></div>
      <div><dt>投保人</dt><dd>{policy.applicant || "待补充"}</dd></div>
      <div><dt>被保人</dt><dd>{policy.insured || "待补充"}</dd></div>
      <div>
        <dt>单期保费</dt>
        <dd>
          {formatMoney(policy.premium, currency)}
          {policy.insuranceLevy ? <small>保险征费 {formatMoney(policy.insuranceLevy, currency)}</small> : null}
        </dd>
      </div>
      <div><dt>缴费方式</dt><dd>{policy.paymentFrequency || "待补充"} / {policy.paymentYears || "待补充"}</dd></div>
    </dl>
  );
}

export default PolicyDashboard;
