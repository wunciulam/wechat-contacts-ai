/* Pure list-URL helpers, kept separate so they can be tested without Chrome APIs. */
(function (root) {
  'use strict';
  const QUERY_PATH = '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2';
  const IN_FORCE_STATUSES = '1,2,3,4,V,X,Z,W';

  function isQueryUrl(url) {
    return String(url || '').includes(QUERY_PATH) && /[?&]agent_id=/.test(String(url || ''));
  }

  // Filter parameters worth carrying over from the page the user last used.
  const FILTER_KEYS = ['relation', 'policy_status', 'policy_status_key', 'enable_direct_marketing', 'sort_by', 'order_by', 'limit', 'location', 'pool_id', 'date_of_birth_from', 'date_of_birth_to'];

  function filteredQueryUrl(url, agentId) {
    const source = new URL(url || ('https://irisplus.fwd.com.hk' + QUERY_PATH));
    // Always land on the policy-and-customer page itself, never on the portal home
    // or login URL that happens to carry a filter query string.
    const target = new URL(QUERY_PATH, source.origin);
    for (const key of FILTER_KEYS) {
      const value = source.searchParams.get(key);
      if (value != null) target.searchParams.set(key, value);
    }
    const query = target.searchParams;
    if (agentId) {
      query.set('agent_id', agentId);
      query.set('agent_id_selected', agentId);
    }
    // The business rule is always policyholder-only (relation=PH). Keep the other
    // list filters the representative chose (status, location, sorting...).
    query.set('relation', 'PH');
    query.set('policy_status_key', 'G1');
    const statuses = String(query.get('policy_status') || '').split(',').filter(Boolean);
    if (!statuses.length || statuses.some(status => !IN_FORCE_STATUSES.split(',').includes(status))) {
      query.set('policy_status', IN_FORCE_STATUSES);
    }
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
      const statuses = String(query.get('policy_status') || '').split(',').filter(Boolean);
      return query.get('relation') === 'PH' && query.get('policy_status_key') === 'G1' && statuses.length > 0 &&
        statuses.every(status => IN_FORCE_STATUSES.split(',').includes(status));
    } catch {
      return false;
    }
  }

  root.FwdQueryUrl = { QUERY_PATH, IN_FORCE_STATUSES, isQueryUrl, filteredQueryUrl, hasInForceFilters };
})(typeof globalThis !== 'undefined' ? globalThis : this);
