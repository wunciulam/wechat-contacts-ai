/* Pure list-URL helpers, kept separate so they can be tested without Chrome APIs. */
(function (root) {
  'use strict';
  const QUERY_PATH = '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2';
  const IN_FORCE_STATUSES = '1,2,3,4,V,X,Z,W';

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

  // Filter parameters worth carrying over from the page the user last used.
  const FILTER_KEYS = ['relation', 'policy_status', 'policy_status_key', 'enable_direct_marketing', 'sort_by', 'order_by', 'limit', 'location', 'pool_id', 'date_of_birth_from', 'date_of_birth_to'];

  function filteredQueryUrl(url, agentId, selectedId) {
    const source = new URL(url || ('https://irisplus.fwd.com.hk' + QUERY_PATH));
    // Always land on the policy-and-customer page itself, never on the portal home
    // or login URL that happens to carry a filter query string.
    const target = new URL(QUERY_PATH, source.origin);
    for (const key of FILTER_KEYS) {
      const value = source.searchParams.get(key);
      if (value != null) target.searchParams.set(key, value);
    }
    const query = target.searchParams;
    // Never copy a placeholder such as "policy_id"; only a resolved identity is used.
    query.delete('agent_id');
    query.delete('agent_id_selected');
    const agent = validAgentId(agentId);
    if (agent) query.set('agent_id', agent);
    const selected = validAgentId(selectedId) || agent;
    if (selected) query.set('agent_id_selected', selected);
    // Always land on the in-force (G1) group. Do not send the per-status list: it
    // makes the portal's status filter look "all selected" and confuses the page.
    query.set('relation', 'PH');
    query.set('policy_status_key', 'G1');
    query.delete('policy_status');
    if (!query.get('limit')) query.set('limit', '25');
    query.set('offset', '0');
    // The portal's Angular list only submits the search when this timestamp is
    // present; without it the page spins forever until the user filters manually.
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    query.set('searchSubmitTriggerOn', `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
    return target.href;
  }

  function hasInForceFilters(url) {
    try {
      const query = new URL(url).searchParams;
      return query.get('relation') === 'PH' && query.get('policy_status_key') === 'G1';
    } catch {
      return false;
    }
  }

  root.FwdQueryUrl = { QUERY_PATH, IN_FORCE_STATUSES, isQueryUrl, filteredQueryUrl, hasInForceFilters, validAgentId };
})(typeof globalThis !== 'undefined' ? globalThis : this);
