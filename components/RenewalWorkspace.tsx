import BuddyEmptyState from "./BuddyEmptyState";
import Button from "./ui/Button";
import Input, { Textarea } from "./ui/Input";
import Select from "./ui/Select";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./WorkspaceDialog";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import PolicyPaymentSummary, {
  formatMoney,
  policyCurrency,
} from "./PolicyPaymentSummary";
import PolicyDashboard, { type PolicyTab } from "./PolicyDashboard";
import RenewalQueue from "./RenewalQueue";
import { markOnePolicy, markReminderContacted, type ReminderActionTarget, type SavedPolicyPatch } from "../services/renewalReminderActions";
import CustomerPolicyReminders from "./CustomerPolicyReminders";
import PolicyDetail from "./PolicyDetail";
import {
  saveImport,
  type PolicyMarkKind,
  deleteSelectedPolicies,
} from "../services/renewalStorage";
import React, { useEffect, useState } from "react";
import { Contact } from "../types";
import {
  getRenewalSnapshot,
  hasFreshRenewalSnapshot,
  loadRenewalSnapshot,
  rememberRenewalSnapshot,
  subscribeRenewalSnapshot,
} from "../services/renewalCache";
import {
  RenewalData,
  ManagedPolicy,
  emptyData,
  parseWorkbook,
  mergePolicies,
  migrate,
  candidates,
  inactive,
  dueItems,
  reminderItems,
  today,
  key,
  nextPayment,
  remainingInstallments,
  projectContacts,
} from "../services/renewal";
export default function RenewalWorkspace({
  contacts,
  importFiles,
  onImportConsumed,
  onContacts,
  onPolicyPatch,
  beforeSave,
  customerId,
  visibleCustomerIds,
  policyTab = "all",
  onPolicyTab,
  initialPolicyId,
  onCloseDetail,
  trustedLink = false,
  ...dashboardProps
}: {
  key?: string;
  contacts: Contact[];
  visibleCustomerIds?:Set<string>;
  policyTab?: PolicyTab;
  onPolicyTab?: (tab: PolicyTab) => void;
  embedded?: boolean;
  onOpenCustomer?: (contact: Contact) => void;
  importFiles?: FileList | null;
  onImportConsumed?: () => void;
  onContacts: (c: Contact[]) => void;
  onPolicyPatch: (patch: SavedPolicyPatch) => void;
  beforeSave?: () => Promise<unknown>;
  customerId?: string;
  scopeContactId?: string | null;
  onClearScope?: () => void;
  initialPolicyId?: string;
  onCloseDetail?: () => void;
  trustedLink?: boolean;
  filterTags?: Set<string>;
  followUpFilter?: any;
  onEditContact?: (c: Contact) => void;
  onAddPolicy?: () => void;
  onBatchDeleteContacts?: (ids: string[]) => void;
  onDeletePolicy?: (contactId: string, policyId: string) => void;
}) {
  const markPending = React.useRef(new Set<string>());
  const [pendingPolicies, setPendingPolicies] = useState(markPending.current);
  const ownSnapshot = React.useRef<RenewalData>();
  const skipContactsMerge = React.useRef<Contact[]>();
  const [nonRenewalNote, setNonRenewalNote] = useState("");
  const [detailDirty, setDetailDirty] = useState(false);
  const [renewalContactId, setRenewalContactId] = useState<string>();
  useEffect(() => {
    if (policyTab === "all") setRenewalContactId(undefined);
  }, [policyTab]);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [mailReady, setMailReady] = useState(false);
  useEffect(() => {
    fetch("/api/renewal-email")
      .then((r) => r.json())
      .then((x) => setMailReady(x.configured === true))
      .catch(() => {});
  }, []);
  const contactsRef = React.useRef(contacts);
  contactsRef.current = contacts;
  const [syncing, setSyncing] = useState(trustedLink||!hasFreshRenewalSnapshot());
  const [syncError, setSyncError] = useState("");
  const [cloudReady, setCloudReady] = useState(!trustedLink&&hasFreshRenewalSnapshot());
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<RenewalData>(() => {
      const cached = getRenewalSnapshot();
      return {
        ...(cached || emptyData),
        policies: mergePolicies(cached?.policies || [], migrate(contacts)),
      };
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [modal, setModal] = useState(""),
    [rows, setRows] = useState<ManagedPolicy[]>([]),
    [files, setFiles] = useState<string[]>([]),
    [selected, setSelected] = useState<ManagedPolicy | null>(null),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [settings, setSettings] = useState(emptyData.settings),
    [links, setLinks] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    const apply = (loaded: RenewalData) => {
      if (!active) return;
      setData(
        loaded === ownSnapshot.current
          ? loaded
          : {
              ...loaded,
              policies: mergePolicies(
                loaded.policies,
                migrate(contactsRef.current),
              ),
            },
      );
      setCloudReady(true);
      setSyncError("");
    };
    const unsubscribe = subscribeRenewalSnapshot(apply);
    const fresh = !trustedLink && retry === 0 && hasFreshRenewalSnapshot();
    setSyncing(!fresh);
    setCloudReady(fresh);
    loadRenewalSnapshot(trustedLink || retry > 0)
      .then(apply)
      .catch(() => {
        if (active) {
          setCloudReady(false);
          setSyncError("续期数据同步失败，当前显示已读取的保单。");
        }
      })
      .finally(() => {
        if (active) setSyncing(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [retry, trustedLink]);
  useEffect(() => {
    if (skipContactsMerge.current === contacts) {
      skipContactsMerge.current = undefined;
      return;
    }
    setData((current) =>
      current
        ? {
            ...current,
            policies: mergePolicies(current.policies, migrate(contacts)),
          }
        : current,
    );
  }, [contacts]);
  useEffect(() => {
    if (data && initialPolicyId && !detailDirty && (!trustedLink||cloudReady&&!syncing)) {
      const p = data.policies.find((x) => x.id === initialPolicyId);
      if (p) {
        setSelected(p);
        setModal("detail");
      }
    }
  }, [data, initialPolicyId, detailDirty, trustedLink, cloudReady, syncing]);
  async function persist(next: RenewalData, baseContacts = contacts) {
    if (!cloudReady) {
      setError("请先完成续期数据同步，再保存修改。");
      return false;
    }
    setBusy(true);
    setError("");
    try {
      const projected = projectContacts(baseContacts, next.policies);
      await beforeSave?.();
      const savedContacts = await saveImport(next, projected);
      ownSnapshot.current = next;
      skipContactsMerge.current = savedContacts;
      rememberRenewalSnapshot(next);
      onContacts(savedContacts);
      setData(next);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!importFiles) return;
    void upload(importFiles);
    onImportConsumed?.();
  }, [importFiles]);

  async function upload(list: FileList | null) {
    if (!list) return;
    setBusy(true);
    setError("");
    try {
      const input = await Promise.all(
        Array.from(list).map(async (f) =>
          parseWorkbook(await f.arrayBuffer(), f.name),
        ),
      );
      setRows(input.flat());
      setFiles(Array.from(list).map((f) => f.name));
      setLinks({});
      setModal("import");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const identity = (p: ManagedPolicy, role: "applicant" | "insured") =>
    role === "applicant"
      ? `${p.applicant}|${p.phone ? "phone:" + p.phone.slice(-4) : p.document ? "id:" + p.document.slice(-4) : "unknown"}`
      : `insured:${p.insured}`;
  function resolve(
    p: ManagedPolicy,
    role: "applicant" | "insured",
    cs: Contact[],
  ) {
    const name = p[role];
    if (role === "insured" && name === p.applicant)
      return resolve(p, "applicant", cs);
    const choice = links[identity(p, role)];
    if (choice?.startsWith("batch:")) {
      const target = rows[Number(choice.slice(6))];
      const targetId = resolve(target, "applicant", cs);
      return targetId === "new"
        ? "new:" + identity(target, "applicant")
        : targetId;
    }
    if (choice) return choice;
    const known = data?.policies.find((x) => key(x) === key(p));
    const knownId =
      role === "applicant" ? known?.applicantId : known?.insuredId;
    if (knownId && known?.[role] === name && cs.some((c) => c.id === knownId))
      return knownId;
    const found = candidates(
      name,
      role === "applicant" ? p.phone : undefined,
      role === "applicant" ? p.document : undefined,
      cs,
    );
    const strong = found.filter((x) => x.strong);
    if (strong.length === 1) return strong[0].contact.id;
    if (!found.length) {
      if (
        role === "insured" &&
        rows.some((x) => x.applicant === name && !inactive(x.status))
      )
        return "";
      return "new";
    }
    return "";
  }
  const pending = rows
    .filter((p) => !inactive(p.status))
    .flatMap((p) =>
      (["applicant", "insured"] as const)
        .filter((role) => p[role] && !resolve(p, role, contacts))
        .map((role) => ({ p, role, id: identity(p, role) })),
    )
    .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
  async function commit() {
    if (!data || pending.length) return;
    const cs = structuredClone(contacts);
    const created = new Map<string, string>();
    const incoming = rows.map((p) => {
      const next = { ...p };
      if (inactive(p.status)) return next;
      for (const role of ["applicant", "insured"] as const) {
        if (!p[role]) continue;
        let identityKey =
          role === "insured" && p.insured === p.applicant
            ? identity(p, "applicant")
            : identity(p, role);
        let id = created.get(identityKey) || resolve(p, role, contacts);
        if (id.startsWith("new:")) {
          identityKey = id.slice(4);
          id = created.get(identityKey) || "new";
        }
        if (id === "new") {
          id = created.get(identityKey) || crypto.randomUUID();
          if (!created.has(identityKey)) {
            cs.push({
              id,
              remarkName: p[role],
              nickname: p[role],
              wxid: "",
              remarkInfo: "保单表格导入",
              tags: [],
              addedAt: Date.now(),
              dealProducts: [],
              intentProducts: [],
              policies: [],
              ...(role === "applicant"
                ? { phoneNumber: p.phone, idCard: p.document }
                : {}),
            });
            created.set(identityKey, id);
          }
        }
        next[role === "applicant" ? "applicantId" : "insuredId"] = id;
      }
      return next;
    });
    const policies = mergePolicies(data.policies, incoming);
    const next = {
      ...data,
      policies,
      imports: [
        { at: new Date().toISOString(), files, count: rows.length },
        ...data.imports,
      ],
    };
    for (const c of cs) {
      const associated = policies.filter((p) => p.applicantId === c.id);
      const importedKeys = new Set(associated.map(key));
      c.policies = [
        ...(c.policies || []).filter((p) => !importedKeys.has(key(p))),
        ...associated,
      ];
      c.dealProducts = Array.from(
        new Set(
          (c.policies || [])
            .filter((p) => !inactive(p.status))
            .map((p) => p.productName),
        ),
      );
    }
    setBusy(true);
    try {
      if (!cloudReady) throw new Error("请先完成续期数据同步，再确认导入。");
      const savedContacts = await saveImport(next, cs);
      rememberRenewalSnapshot(next);
      setData(next);
      onContacts(savedContacts);
      setModal("done");
      setRows([]);
    } catch (e) {
      setError("导入未保存：" + String(e));
    } finally {
      setBusy(false);
    }
  }
  async function runPolicyAction(id: string, write: () => ReturnType<typeof markOnePolicy>) {
    if (markPending.current.has(id) || busy || syncing || !cloudReady) return false;
    markPending.current = new Set(markPending.current).add(id);
    setPendingPolicies(markPending.current);
    setError("");
    try {
      await beforeSave?.();
      const { patch } = await write();
      onPolicyPatch(patch);
      setSelected(current => current && patch(current));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "保单状态未保存，请重试。");
      return false;
    } finally {
      const next = new Set(markPending.current);
      next.delete(id);
      markPending.current = next;
      setPendingPolicies(next);
    }
  }
  function mark(p: ManagedPolicy, kind: PolicyMarkKind, dt?: string, explicitPaid?: "已缴费") {
    return runPolicyAction(p.id, () => markOnePolicy(p, kind, dt, undefined, explicitPaid));
  }
  function recordContact(item: ReminderActionTarget) {
    return runPolicyAction(item.policy.id, () => markReminderContacted(item));
  }
  async function deletePolicies(
    contactId: string,
    policyIds: string[],
    requestId: string,
  ) {
    if (!cloudReady || busy) throw new Error("请等待数据同步完成后重试。");
    setBusy(true);
    try {
      await beforeSave?.();
      const removed = new Set(
        await deleteSelectedPolicies(contactId, policyIds, requestId),
      );
      const next = {
        ...data,
        policies: data.policies.filter((p) => !removed.has(p.id)),
      };
      const projected = contactsRef.current.map((c) => ({
        ...c,
        policies: c.policies?.filter((p) => !removed.has(p.id)),
      }));
      ownSnapshot.current = next;
      skipContactsMerge.current = projected;
      rememberRenewalSnapshot(next);
      onContacts(projected);
      setData(next);
    } finally {
      setBusy(false);
    }
  }
  const syncStatus =
    syncing || syncError ? (
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3 text-sm text-gray-600"
        role="status"
      >
        <span>{syncing ? "正在同步续期数据…" : syncError}</span>
        {syncError && (
          <Button
            className=""
            disabled={syncing}
            onClick={() => setRetry((n) => n + 1)}
            variant="secondary"
            size="sm"
          >
            重新同步
          </Button>
        )}
      </div>
    ) : null;
  if (onCloseDetail) {
    const policy =
      (!trustedLink||cloudReady&&!syncing) ? selected || data?.policies.find((p) => p.id === initialPolicyId) : undefined;
    return (
      <WorkspaceDialog
        title="保单详情"
        mobileFullscreen
        mobileBack
        onClose={() => {
          if (busy || (selected && markPending.current.has(selected.id))) return;
          if (detailDirty && !window.confirm("资料尚未保存，确认放弃修改？"))
            return;
          onCloseDetail();
        }}
      >
        {syncStatus}
        {error && (
          <p role="alert" className="text-red-600 mb-3">
            {error}
          </p>
        )}
        {!data || trustedLink&&syncing ? (
          <p>正在读取保单…</p>
        ) : !policy ? (
          <p>{trustedLink?"当前账号未找到这份保单，或数据尚未同步。请关闭后重试。":"未找到这份保单，请关闭后重新打开。"}</p>
        ) : (
          <PolicyDetail
            onDirtyChange={setDetailDirty}
            policy={policy}
            contacts={contacts}
            busy={busy || pendingPolicies.has(policy.id)}
            onMark={(date) => mark(policy, "payment", date)}
            onSave={async (p) => {
              if (
                data.policies.some((x) => x.id !== p.id && key(x) === key(p))
              ) {
                setError("该保单号已存在，请核对。");
                return false;
              }
              const next = {
                ...data,
                policies: data.policies.map((x) => (x.id === p.id ? p : x)),
              };
              if (await persist(next)) {
                setSelected(p);
                return true;
              }
              return false;
            }}
          />
        )}
      </WorkspaceDialog>
    );
  }
  if (!data)
    return <div className="p-6">{error || "正在读取保单与续费数据…"}</div>;
  const visible = new Map(contacts.filter(c => !visibleCustomerIds || visibleCustomerIds.has(c.id))
    .map(c => [c.id, c]));
  const visiblePolicies = dashboardProps.embedded ? [] : data.policies.filter(p =>
    visible.has(p.applicantId || "") || visible.has(p.insuredId || ""));
  const due = reminderItems(visiblePolicies);
  const query = search.trim().toLowerCase();
  const scope = renewalContactId && visible.get(renewalContactId);
  const matchesRenewalSearch = (policy: ManagedPolicy) => {
    if (scope && scope.id !== policy.applicantId && scope.id !== policy.insuredId) return false;
    if (!query) return true;
    return [policy.productName, policy.policyNumber]
      .some(value => String(value ?? "").toLowerCase().includes(query));
  };
  const tasks = due.filter(({ type, policy }) => (filter === "all" || type === filter) && matchesRenewalSearch(policy));
  const archived = visiblePolicies.filter(p => p.nonRenewal && matchesRenewalSearch(p))
    .sort((a, b) => b.nonRenewal!.at.localeCompare(a.nonRenewal!.at));
  const isDecision = modal === "non-renewal" || modal === "restore-renewal";
  const restore = modal === "restore-renewal";
  const remainingLabel = (p: ManagedPolicy) => {
    const n = remainingInstallments(p);
    return n === undefined ? "待补充" : `${n} 期`;
  };
  const caseOwner = dashboardProps.embedded && dashboardProps.scopeContactId
    ? contacts.find(c => c.id === dashboardProps.scopeContactId && (!visibleCustomerIds || visibleCustomerIds.has(c.id)))
    : undefined;
  const open = (p: ManagedPolicy) => {
    setSelected(p);
    setModal("detail");
  };
  return (
    <div className="h-full flex flex-col overflow-auto bg-white text-sm">
      <input
        ref={fileRef}
        className="hidden"
        type="file"
        multiple
        accept=".xlsx,.xls"
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }}
      />
      {syncStatus}
      {busy && !modal && (
        <p role="status" className="px-6 py-2 text-gray-600">
          正在保存…
        </p>
      )}
      {error && !modal && (
        <p role="alert" className="p-4 text-red-600">
          {error}
        </p>
      )}
      <PolicyDashboard
          {...dashboardProps}
          customerReminders={caseOwner && (
            <CustomerPolicyReminders
              key={caseOwner.id}
              applicantId={caseOwner.id}
              name={caseOwner.remarkName || caseOwner.nickname}
              policies={data.policies}
              disabled={!cloudReady || busy || syncing || Boolean(syncError)}
              pendingPolicies={pendingPolicies}
              onContact={item => void recordContact(item)}
              onConfirm={item => {
                setSelected(item.policy);
                setModal(item.type === "payment" ? "paid:" + item.date : "renewed");
              }}
            />
          )}
          contacts={projectContacts(contacts, data.policies, true).filter(c=>!visibleCustomerIds||visibleCustomerIds.has(c.id))}
          filterTags={dashboardProps.filterTags || new Set()}
          followUpFilter={dashboardProps.followUpFilter || null}
          onEditContact={dashboardProps.onEditContact || (() => {})}
          onAddPolicy={dashboardProps.onAddPolicy || (() => {})}
          policyTab={policyTab}
          onPolicyTab={(tab, contact) => {
            if (contact) {
              setSearch("");
              setFilter("all");
            }
            setRenewalContactId(contact?.id);
            onPolicyTab?.(tab);
          }}
          reminderCount={due.length}
          renewalSearch={search}
          onRenewalSearch={setSearch}
          onSettings={() => {
            setSettings(data.settings);
            setModal("settings");
          }}
          onHistory={() => setModal("history")}
          renewalContent={policyTab === "renewals" && (
            <div className="renewal-page-content space-y-4">
              <div className="wb-renewal-tools">
                <div className="wb-renewal-filters" role="group" aria-label="续期类型">
                  {[["all", "全部"], ["payment", "待缴费"], ["renewal", "到期续保"], ["non-renewal", "客户不续期"]].map(([value, title]) =>
                    <Button key={value} aria-pressed={filter === value} className="wb-renewal-filter"
                      variant="plain" onClick={() => setFilter(value)}>{title}</Button>)}
                </div>
                <span className="wb-renewal-window">{filter === "non-renewal" ? "已停止续期提醒" : "30 天内，含逾期"}</span>
              </div>
              {scope && <Button variant="text" onClick={() => setRenewalContactId(undefined)}>
                {scope.remarkName || scope.nickname} · 查看所有客户
              </Button>}
              <RenewalQueue items={tasks} contacts={contacts}
                archived={filter === "non-renewal" ? archived : undefined}
                onOpenCustomer={dashboardProps.onOpenCustomer}
                onNonRenewal={policy => {
                  setError("");
                  setNonRenewalNote(policy.nonRenewal?.note ?? "");
                  setSelected(policy);
                  setModal(policy.nonRenewal ? "restore-renewal" : "non-renewal");
                }}
                disabled={!cloudReady || syncing || !!syncError || busy}
                pendingPolicies={pendingPolicies}
                filtered={Boolean(scope || query || filter !== "all")}
                onOpen={open}
                onContact={item => void recordContact(item)}
                onConfirm={item => {
                  setSelected(item.policy);
                  setModal(item.type === "payment" ? "paid:" + item.date : "renewed");
                }}/>
            </div>
          )}
          onImport={() => fileRef.current?.click()}
          onDeletePolicies={deletePolicies}
          onDeletePolicy={async (_contactId, policyId) => {
            if (
              !confirm(
                "确定删除这份保单及其缴费记录吗？所有关联客户中的这份保单将同步移除。",
              )
            )
              return;
            await persist(
              {
                ...data,
                policies: data.policies.filter((p) => p.id !== policyId),
              },
              contacts.map((c) => ({
                ...c,
                policies: c.policies?.filter((p) => p.id !== policyId),
              })),
            );
          }}
          onBatchDeleteContacts={async (ids) => {
            const removed = new Set(ids);
            await persist(
              {
                ...data,
                policies: data.policies
                  .filter((p) => !removed.has(p.applicantId || ""))
                  .map((p) =>
                    removed.has(p.insuredId || "")
                      ? { ...p, insuredId: undefined }
                      : p,
                  ),
              },
              contacts.filter((c) => !removed.has(c.id)),
            );
          }}
          onPolicyDetail={(p) =>
            open(
              data.policies.find((x) => key(x) === key(p)) || {
                ...p,
                applicantId: contacts.find((c) =>
                  c.policies?.some((x) => x.id === p.id),
                )?.id,
                payments: [],
              },
            )
          }
        />
      {modal && (
        <WorkspaceDialog
          className="wb-policy-dialog"
          title={
            isDecision ? (restore ? "撤销不续期" : "记录客户不续期")
            : modal === "history" ? "导入记录" : modal === "detail"
              ? "保单详情"
              : modal === "import"
                ? "导入预览"
                : modal === "settings"
                  ? "通知设置"
                  : modal === "email"
                    ? "邮件预览"
                    : modal === "done"
                      ? "导入完成"
                      : modal === "renewed"
                        ? "确认本次已续保"
                        : "确认本期已缴费"
          }
          compact={
            isDecision || modal === "settings" ||
            modal === "history" ||
            modal.startsWith("paid:") ||
            modal === "renewed"
          }
          mobileFullscreen={
            modal === "detail" ||
            modal === "import" ||
            modal === "settings" ||
            modal === "email"
          }
          mobileBack={
            modal === "detail" ||
            modal === "import" ||
            modal === "settings" ||
            modal === "email"
          }
          onClose={() => {
            if (busy || (selected && markPending.current.has(selected.id))) return;
            if (
              detailDirty &&
              modal === "detail" &&
              !window.confirm("资料尚未保存，确认放弃修改？")
            )
              return;
            setDetailDirty(false);
            if (modal === "import") setRows([]);
            setModal("");
          }}
        >
          {error && (
            <p role="alert" className="mb-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          {modal === "history" && (
            <div className="wb-renewal-records wb-import-history" tabIndex={data.imports.length ? 0 : undefined}>
              {!data.imports.length && <BuddyEmptyState scene="history" title="暂无导入记录"
                description="导入后可查" />}
              {data.imports.map((entry, i) => (
                <div key={i} className="wb-renewal-history">
                  <p>{new Date(entry.at).toLocaleString()} · {entry.count} 条原始记录</p>
                  <small>{entry.files.join("、")}</small>
                </div>
              ))}
            </div>
          )}
          {modal === "import" && (
            <>
              <p className="my-3">
                原始记录 {rows.length} · 合并后保单{" "}
                {mergePolicies([], rows).length} · 撤单/退保等记录{" "}
                {rows.filter((p) => inactive(p.status)).length} · 待核对{" "}
                {pending.length}
              </p>
              <p className="text-sm text-gray-500">
                重复保单更新；撤单等状态保留历史并退出提醒。最新导入的同一期缴费状态覆盖人工标记。未出现在表格中的保单不会删除。
              </p>
              <details className="wb-renewals my-3">
                <summary className="cursor-pointer">核对导入保单（尚未保存）</summary>
                <div className="wb-renewal-records">
                {mergePolicies([], rows).map((p) => (
                    <div key={p.id} className="wb-renewal-policy">
                      <div className="wb-renewal-holder">
                        <WorkbenchAvatar name={p.applicant} />
                        <div><span>投保人</span><strong>{p.applicant || "待补充"}</strong></div>
                      </div>
                      <div><span>被保人</span><strong>{p.insured || "待补充"}</strong></div>
                      <div className="wb-renewal-product">
                        <strong>{p.productName || "未命名保单"}</strong>
                        <small>{p.policyNumber || "保单号待补充"}</small>
                      </div>
                      <div className="wb-renewal-date">
                        <span>下次缴费</span>
                        <PolicyPaymentSummary policy={p} amount={false} />
                      </div>
                      <div className="wb-renewal-price">
                        <span>{nextPayment(p)?.amountReference ? "下期参考金额" : "本期应缴"}</span>
                        {formatMoney(nextPayment(p)?.amount,policyCurrency(p))}
                      </div>
                      <div className="wb-renewal-periods"><span>剩余期数</span>{remainingLabel(p)}</div>
                    </div>
                  ))}
                </div>
              </details>
              {pending.map(({ p, role, id }) => (
                <div
                  key={id}
                  className="my-3 rounded-lg border border-gray-200 p-3"
                >
                  <b>{p[role]}</b>（{role === "applicant" ? "投保人" : "被保人"}
                  ）
                  <p>
                    <small>
                      {role === "applicant"
                        ? `手机 ${p.phone || "缺失"} / 证件 ${p.document || "缺失"}`
                        : "表格未提供被保人的手机号、证件号，请确认关联"}
                    </small>
                  </p>
                  <Select
                    className="mt-2"
                    value={links[id] || ""}
                    onValueChange={(selectedValue) =>
                      setLinks({ ...links, [id]: selectedValue })
                    }
                  >
                    <option value="">请选择关联</option>
                    {candidates(p[role], undefined, undefined, contacts).map(
                      (c) => (
                        <option key={c.contact.id} value={c.contact.id}>
                          {c.contact.remarkName} ·{" "}
                          {c.contact.phoneNumber || "无手机号"}
                        </option>
                      ),
                    )}
                    {role === "insured" &&
                      rows
                        .map((r, i) => ({ r, i }))
                        .filter(
                          ({ r }) =>
                            r.applicant === p.insured && !inactive(r.status),
                        )
                        .filter(
                          (x, i, a) =>
                            a.findIndex(
                              (y) =>
                                identity(y.r, "applicant") ===
                                identity(x.r, "applicant"),
                            ) === i,
                        )
                        .map(({ r, i }) => (
                          <option key={"batch:" + i} value={"batch:" + i}>
                            本次导入的投保人：{r.applicant} · 手机尾号{" "}
                            {r.phone?.slice(-4) || "无"}
                          </option>
                        ))}
                    <option value="new">确认为不同客户，新增资料</option>
                  </Select>
                </div>
              ))}
              <WorkspaceDialogFooter>
                <Button disabled={busy || pending.length > 0} onClick={commit} variant="primary">
                  {busy ? "正在保存…" : "确认导入"}
                </Button>
              </WorkspaceDialogFooter>
            </>
          )}
          {modal === "done" && (
            <div className="p-8">导入已保存，客户关联及应缴记录已更新。</div>
          )}
          {modal === "settings" && (
            <>
              <p className="text-sm text-gray-500 my-3">
                发送服务接通后，每日汇总未来30天及逾期待办；同一保单只列最新待缴期次。
              </p>
              <label className="block my-3">
                收件邮箱
                <Input
                  type="email"
                  className="mt-2"
                  value={settings.email}
                  onChange={(e) =>
                    setSettings({ ...settings, email: e.target.value })
                  }
                />
              </label>
              <label className="block my-3">
                北京时间
                <Input
                  type="time"
                  className="mt-2"
                  value={settings.time}
                  onChange={(e) =>
                    setSettings({ ...settings, time: e.target.value })
                  }
                />
              </label>
              <label className="block my-3">
                <input
                  type="checkbox"
                  disabled={!mailReady}
                  checked={settings.enabled}
                  onChange={(e) =>
                    setSettings({ ...settings, enabled: e.target.checked })
                  }
                />{" "}
                启用每日摘要
              </label>
              {!mailReady && (
                <p className="text-amber-700">
                  QQ邮箱发信服务尚未配置完成，当前不会发送邮件。
                </p>
              )}
              <WorkspaceDialogFooter>
              <Button onClick={() => setModal("email")} variant="secondary">邮件内容预览</Button>
              <Button
                disabled={busy || !/^\S+@\S+\.\S+$/.test(settings.email)}
                className=""
                onClick={async () => {
                  if (
                    await persist({
                      ...data,
                      settings: {
                        ...settings,
                        enabled: mailReady && settings.enabled,
                      },
                    })
                  )
                    setModal("");
                }}
                variant="primary"
              >
                保存设置
              </Button>
              </WorkspaceDialogFooter>
            </>
          )}
          {modal === "email" && (
            <>
              <h3 className="text-sm font-semibold">每日续费摘要 · {today()}</h3>
              <p>收件人 {data.settings.email}</p>
              {dueItems(data.policies).map((t) => (
                <div className="wb-policy-digest-row" key={t.policy.id + t.type}>
                  <WorkbenchAvatar name={t.policy.applicant} />
                  <div>
                    <strong>{t.policy.applicant}</strong>
                    {t.policy.applicant!==t.policy.insured && t.policy.insured && <small>被保人 {t.policy.insured}</small>}
                    <p>{t.policy.productName}</p>
                  </div>
                  <p>
                    {t.type === "payment" ? "应缴" : "续保"} {t.date}{" "}
                    {t.amount && formatMoney(t.amount, policyCurrency(t.policy))}
                  </p>
                </div>
              ))}
              {!dueItems(data.policies).length && <p>暂无待办</p>}
            </>
          )}
          {modal === "detail" && selected && (
            <PolicyDetail
              onDirtyChange={setDetailDirty}
              policy={selected}
              contacts={contacts}
              busy={busy || pendingPolicies.has(selected.id)}
              onSave={async (p) => {
                if (
                  data.policies.some((x) => x.id !== p.id && key(x) === key(p))
                ) {
                  setError("该公司与保单号已存在，请通过导入合并更新。");
                  return false;
                }
                const next = {
                  ...data,
                  policies: data.policies.some((x) => x.id === p.id)
                    ? data.policies.map((x) => (x.id === p.id ? p : x))
                    : [...data.policies, p],
                };
                if (await persist(next)) {
                  setSelected(p);
                  return true;
                }
                return false;
              }}
              onMark={(date) => mark(selected, "payment", date)}
            />
          )}
          {isDecision && selected && (
            <>
              <div className="wb-policy-confirm">
                <strong>{selected.productName}</strong>
                <span>{selected.policyNumber}</span>
                <span>{restore
                  ? "撤销后，符合条件的保单会重新出现在续期提醒里。"
                  : "仅停止这份保单的续期提醒，不更改保单状态或缴费记录。"}</span>
              </div>
              {!restore && <label className="wb-renewal-note-field">
                <span>不续期原因（选填）</span>
                <Textarea rows={3} maxLength={300} value={nonRenewalNote}
                  onChange={e => setNonRenewalNote(e.target.value)} placeholder="例如：客户已在其他渠道配置保障" />
              </label>}
              <WorkspaceDialogFooter>
                <Button disabled={pendingPolicies.has(selected.id)} onClick={() => { setError(""); setModal(""); }}>取消</Button>
                <Button variant="primary" disabled={busy || pendingPolicies.has(selected.id)} onClick={async () => {
                  const saved = await runPolicyAction(selected.id, () =>
                    markOnePolicy(selected, "non_renewal", undefined, restore ? null : nonRenewalNote.trim()));
                  if (saved) setModal("");
                }}>
                  {pendingPolicies.has(selected.id) ? "正在保存…" : restore ? "确认撤销" : "保存记录"}
                </Button>
              </WorkspaceDialogFooter>
            </>
          )}
          {(modal.startsWith("paid:") || modal === "renewed") && selected && (
            <>
              <div className="wb-policy-confirm">
                <strong>{selected.productName}</strong>
                <span>{selected.policyNumber}</span>
                <span>{modal === "renewed" ? "保障到期日" : "应缴日期"} {modal === "renewed" ? selected.expiryDate : modal.split(":")[1]}</span>
                <small className="text-gray-500">{modal === "renewed" ? "确认本次保障已续保，结束这一次到期提醒。" : "确认收到本期保费，结束这一次缴费提醒。联系记录和备注不会替代缴费确认。"}</small>
              </div>
              <WorkspaceDialogFooter>
              <Button
                disabled={busy || pendingPolicies.has(selected.id)}
                className=""
                onClick={async () => {
                  const saved = await mark(
                    selected,
                    modal === "renewed" ? "renewal" : "payment",
                    modal === "renewed" ? selected.expiryDate : modal.split(":")[1],
                    "已缴费",
                  );
                  if (saved) setModal("");
                }}
                variant="primary"
              >
                {busy || pendingPolicies.has(selected.id) ? "正在保存…" : "确认标记"}
              </Button>
              </WorkspaceDialogFooter>
            </>
          )}
        </WorkspaceDialog>
      )}
    </div>
  );
}
