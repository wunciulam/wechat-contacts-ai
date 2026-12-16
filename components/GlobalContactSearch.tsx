import React, { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import type { Contact } from "../types";
import { contactNameKey } from "../services/contactIdentity";
import { WorkbenchAvatar } from "./WorkbenchAvatar";
import Button, { IconButton } from "./ui/Button";
import { SearchInput } from "./ui/Input";
import { AddMissingContact, ContactDirectory, personMatches, personNamed } from "./ui/ClientPicker";

const batch = 20;
const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");
const matches = (value: unknown, term: string) => String(value ?? "").toLowerCase().includes(term);

// Keep identity matches above notes and products from the previous directory search.
function findPeople(contacts: Contact[], query: string) {
  const key = contactNameKey(query);
  if (!key) return [];
  const term = query.trim().toLowerCase();
  const number = /^[\s+()\d-]+$/.test(query) ? digits(query) : "";
  const exact: Contact[] = [], named: Contact[] = [], other: Contact[] = [];
  for (const c of contacts) {
    if (personNamed(c, key)) exact.push(c);
    else if (personMatches(c, key) || matches(c.wxid, term) ||
      (number && digits(c.phoneNumber).includes(number))) named.push(c);
    else if (matches(c.remarkInfo, term) || matches(c.progress, term) ||
      c.progressHistory?.some(note => matches(note.content, term)) ||
      c.dealProducts?.some(p => matches(p, term)) ||
      c.intentProducts?.some(p => matches(p, term))) other.push(c);
  }
  return [...exact, ...named, ...other];
}

export default function GlobalContactSearch({ compact, onExpand, onOpenPerson }: {
  compact: boolean;
  onExpand: () => void;
  onOpenPerson: (id: string) => void;
}) {
  const directory = useContext(ContactDirectory);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(batch);
  const input = useRef<HTMLInputElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const focusAfterExpand = useRef(false);
  const id = useId();
  const contacts = directory?.contacts;
  const results = useMemo(() => findPeople(contacts ?? [], query), [contacts, query]);
  const visible = results.slice(0, limit);
  const showing = !!query.trim() && !compact;
  const selected = visible[active];
  function update(text: string) {
    setQuery(text);
    setActive(-1);
    setLimit(batch);
  }

  useEffect(() => {
    if (!compact && focusAfterExpand.current) {
      focusAfterExpand.current = false;
      input.current?.focus();
    }
  }, [compact]);
  useEffect(() => {
    if (!showing) return;
    const dismiss = (event: Event) => {
      if (!host.current?.contains(event.target as Node)) update("");
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [showing]);
  useEffect(() => {
    if (selected) document.getElementById(id + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [id, active, selected]);
  function open(person: Contact) {
    // A slow save may finish after dismissal or after another search.
    if (input.current?.value !== query) return;
    update("");
    input.current.focus({ preventScroll: true });
    onOpenPerson(person.id);
  }

  if (compact) return (
    <IconButton className="global-search-expand" title="搜索联系人" aria-label="搜索联系人"
      onClick={() => { focusAfterExpand.current = true; onExpand(); }}>
      <SearchIcon size={17} aria-hidden />
    </IconButton>
  );

  return (
    <div ref={host} className="global-search" role="search" aria-label="全局联系人搜索"
      onKeyDown={e => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing || !query) return;
        e.preventDefault();
        e.stopPropagation();
        update("");
        input.current?.focus();
      }}>
      <SearchInput ref={input} value={query} placeholder="搜索联系人…" autoComplete="off"
        aria-controls={visible.length ? id : undefined}
        aria-activedescendant={selected ? id + "-" + active : undefined}
        aria-autocomplete="list"
        onChange={e => update(e.target.value)}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !visible.length) return;
          if (e.key === "Enter") {
            e.preventDefault();
            open(selected ?? visible[0]);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const last = visible.length - 1;
            setActive(e.key === "ArrowDown" ? (active >= last ? 0 : active + 1) : (active <= 0 ? last : active - 1));
          }
        }} />
      {showing && <div key={query} className="global-results">
        {visible.length ? (
          <>
            <div role="listbox" id={id} aria-label="联系人搜索结果">
              {visible.map((person, i) => {
                const name = person.remarkName || person.nickname || "未命名客户";
                const alias = person.nickname !== name ? person.nickname : "";
                const hint = person.phoneNumber || person.wxid || alias;
                return (
                  <Button variant="plain" role="option" id={id + "-" + i} key={person.id}
                    tabIndex={-1} aria-selected={active === i} onClick={() => open(person)}>
                    <WorkbenchAvatar name={name} />
                    <span>
                      <span className="truncate" title={name}>{name}</span>
                      {hint && <small className="truncate">{hint}</small>}
                    </span>
                  </Button>
                );
              })}
            </div>
            {visible.length < results.length &&
              <Button variant="text" onClick={() => setLimit(limit + batch)}>显示更多联系人</Button>}
          </>
        ) : (
          <div className="global-search-empty">
            <p role="status">未找到联系人</p>
            <AddMissingContact query={query} onSelect={open} />
          </div>
        )}
      </div>}
    </div>
  );
}
