/* Pure URL helpers for the FWD capture assistant. The assistant never rewrites the
   portal filters: it only opens the enquiry page and reads whatever the user filtered. */
(function (root) {
  'use strict';
  const QUERY_PATH = '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2';
  const PLACEHOLDER_IDS = new Set(['policy_id','agent_id','agent_id_selected','id','null','undefined','string','number','true','false','none']);

  function validAgentId(value) {
    const id = String(value || '').trim();
    if (!id || id.length > 40) return '';
    if (PLACEHOLDER_IDS.has(id.toLowerCase())) return '';
    return /^[A-Za-z0-9_-]+$/.test(id) ? id : '';
  }

  function isQueryUrl(url) {
    try {
      const target = new URL(url);
      return target.pathname.includes(QUERY_PATH) && !!validAgentId(target.searchParams.get('agent_id'));
    } catch { return false; }
  }

  root.FwdQueryUrl = { QUERY_PATH, isQueryUrl, validAgentId };
})(typeof globalThis !== 'undefined' ? globalThis : this);
