import React from "react";
import { UserPlus } from "lucide-react";
import type { Contact } from "../../types";
import { contactNameKey, contactKey } from "../../services/contactIdentity";
import Select from "./Select";
import Button from "./Button";

// The directory is unfiltered even when the current view shows only one tag.
// A new person is only selected after the profile write has been acknowledged.
export const ContactDirectory = React.createContext<{
  contacts: Contact[];
  create: (name: string) => Promise<Contact>;
} | null>(null);

export function personNamed(c: Contact, key: string) {
  return contactKey(c) === key || contactNameKey(c.nickname) === key;
}

export function personMatches(c: Contact, search: string) {
  const key = contactNameKey(search);
  return contactKey(c).includes(key) || contactNameKey(c.nickname).includes(key);
}

// For primary contacts / board searches. Never create on typing, a whitespace
// query, or when the customer is merely hidden by the current view's filters.
export function AddMissingContact({ query, onSelect }: {
  query: string;
  onSelect: (person: Contact) => void;
}) {
  const directory = React.useContext(ContactDirectory);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const name = query.trim();
  const key = contactNameKey(name);
  const latest = React.useRef(key);
  latest.current = key;
  React.useEffect(() => { setError(""); }, [key]);
  if (!directory || !key) return null;
  const matches = directory.contacts.filter(c => personNamed(c, key));
  if (matches.length > 1) return <p role="status" className="text-sm text-gray-500">已有同名联系人，请在通讯录中核对。</p>;
  return (
    <div className="flex min-w-0 max-w-full flex-col items-center gap-2">
      <Button variant="primary" disabled={busy} className="max-w-full" onClick={async () => {
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          const person = matches[0] || await directory.create(name);
          if (latest.current === key) onSelect(person);
        } catch (e) {
          if (latest.current === key) setError(e instanceof Error ? e.message : "未能新增联系人，请重试。");
        } finally {
          setBusy(false);
        }
      }}>
        {!matches.length && <UserPlus size={16} aria-hidden />}
        <span className="truncate">{busy ? "正在保存…" : (matches.length ? "查看联系人" : "新增联系人") + "「" + name + "」"}</span>
      </Button>
      {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}

export default function ClientPicker({
  contacts,
  value,
  onChange,
  onCreate,
  disabled = false,
  className = "",
  openRequest = 0,
  newName = "",
  id,
  label,
  required,
  placeholder = "选择联系人",
}: {
  contacts?: Contact[];
  value: string;
  onChange: (id: string, person: Contact) => void;
  // QuickFollowUpForm defers creation to the record's own atomic submit.
  onCreate?: (name: string) => void;
  disabled?: boolean;
  className?: string;
  openRequest?: number;
  newName?: string;
  id?: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
}) {
  const directory = React.useContext(ContactDirectory);
  const list = directory?.contacts ?? contacts ?? [];
  const counts = new Map<string, number>();
  for (const c of list) counts.set(contactKey(c), (counts.get(contactKey(c)) || 0) + 1);
  const create = onCreate ?? (directory ? async (name: string) => {
    const saved = await directory.create(name);
    onChange(saved.id, saved);
  } : undefined);
  return (
    <Select
      id={id}
      aria-label={label || (id ? undefined : "关联客户")}
      searchable
      required={required}
      openRequest={openRequest}
      className={className}
      value={value}
      placeholder={newName ? "新联系人：" + newName : placeholder}
      onValueChange={selected => {
        const c = list.find(person => person.id === selected);
        if (c) onChange(c.id, c);
      }}
      onCreate={create}
      disabled={disabled}
    >
      {list.map(c => {
        const name = (c.remarkName?.trim() || c.nickname || "").trim();
        const phone = String(c.phoneNumber ?? "").replace(/\D/g, "");
        const same = (counts.get(contactKey(c)) || 0) > 1;
        const tail = same && phone ? "（手机尾号 " + phone.slice(-4) + "）" : "";
        return (
          <option key={c.id} value={c.id} data-person-name={name} data-alias={c.nickname}>
            {name + tail}
          </option>
        );
      })}
    </Select>
  );
}
