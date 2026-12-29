import { useEffect, useMemo, useState } from "react";
import { readAnalysisPolicies, analysisSpace } from "./analysisPolicySnapshot";
import type { Contact } from "../types";
import { getRenewalSnapshot, subscribeRenewalSnapshot } from "./renewalCache";
import { projectContacts, type ManagedPolicy } from "./renewal";

/** The CRM stores a policy primarily under the applicant. Analysis must also
 * see policies explicitly linked to the customer as insured, without inserting
 * those policies into the customer's stored profile. */
export function useFollowupEvidence(contacts: Contact[], enabled: boolean, preview: boolean) {
  const [snapshot, setSnapshot] = useState<ManagedPolicy[] | null>(null);
  const [ready, setReady] = useState(preview);
  const [error,setError] = useState("");
  const scope = analysisSpace();
  useEffect(() => {
    if (!enabled || preview) return;
    let active = true;
    const apply = (policies: ManagedPolicy[]) => {
      if (active && scope === analysisSpace()) { setSnapshot(policies); setReady(true); setError(""); }
    };
    const unsubscribe = subscribeRenewalSnapshot(data => apply(data.policies));
    const refresh = () => {
      void readAnalysisPolicies().then(apply).catch(e => {
        if (active) { setReady(false); setError(e instanceof Error ? e.message : "关联保单未同步，请重试。"); }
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
      setError("");
    };
  }, [enabled, preview, scope]);
  const analysisContacts = useMemo(() => {
    const authoritative = preview ? getRenewalSnapshot()?.policies : snapshot;
    return authoritative ? projectContacts(contacts, authoritative, true) : contacts;
  }, [contacts, snapshot, preview]);
  return { analysisContacts, ready, error, acceptPolicies: (policies: ManagedPolicy[]) => { if (scope === analysisSpace()) {setSnapshot(policies); setReady(true); setError("");} } };
}
