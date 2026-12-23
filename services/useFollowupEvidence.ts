import { useEffect, useMemo, useState } from "react";
import type { Contact } from "../types";
import { getRenewalSnapshot, loadRenewalSnapshot, subscribeRenewalSnapshot } from "./renewalCache";
import { projectContacts, type ManagedPolicy } from "./renewal";

/** The CRM stores a policy primarily under the applicant. Analysis must also
 * see policies explicitly linked to the customer as insured, without inserting
 * those policies into the customer's stored profile. */
export function useFollowupEvidence(contacts: Contact[], enabled: boolean, preview: boolean) {
  const [snapshot, setSnapshot] = useState<ManagedPolicy[] | null>(null);
  const [ready, setReady] = useState(preview);
  useEffect(() => {
    if (!enabled || preview) return;
    let active = true;
    const apply = (policies: ManagedPolicy[]) => {
      if (active) { setSnapshot(policies); setReady(true); }
    };
    const unsubscribe = subscribeRenewalSnapshot(data => apply(data.policies));
    const refresh = () => {
      void loadRenewalSnapshot(true).then(data => apply(data.policies)).catch(() => {
        if (active) setReady(false);
      });
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      unsubscribe();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      setReady(false);
      setSnapshot(null);
    };
  }, [enabled, preview]);
  const analysisContacts = useMemo(() => {
    const authoritative = preview ? getRenewalSnapshot()?.policies : snapshot;
    return authoritative ? projectContacts(contacts, authoritative, true) : contacts;
  }, [contacts, snapshot, preview]);
  return { analysisContacts, ready };
}
