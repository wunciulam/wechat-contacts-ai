/* Pure list-URL helpers, kept separate so they can be tested without Chrome APIs. */
(function (root) {
  'use strict';
  const QUERY_PATH = '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2';
  const IN_FORCE_STATUSES = '1,2,3,4,V,X,Z,W';

  function isQueryUrl(url) {
    return String(url || '').includes(QUERY_PATH) && /[?&]agent_id=/.test(String(url || ''));
  }

  function filteredQueryUrl(url, agentId) {
    const target = new URL(url || ('https://irisplus.fwd.com.hk' + QUERY_PATH));
    const query = target.searchParams;
    if (agentId) {
      query.set('agent_id', agentId);
      query.set('agent_id_selected', agentId);
    }
    // Preserve the representative's own list filters (relation, statuses, location...).
    // Only fill what the collector needs when the remembered link is incomplete.
    if (!query.get('relation')) query.set('relation', 'PH');
    query.set('policy_status_key', 'G1');
    const statuses = String(query.get('policy_status') || '').split(',').filter(Boolean);
    if (!statuses.length || statuses.some(status => !IN_FORCE_STATUSES.split(',').includes(status))) {
      query.set('policy_status', IN_FORCE_STATUSES);
    }
    if (!query.get('limit')) query.set('limit', '25');
    query.set('offset', '0');
    query.delete('searchSubmitTriggerOn');
    return target.href;
  }

  function hasInForceFilters(url) {
    try {
      const query = new URL(url).searchParams;
      const statuses = String(query.get('policy_status') || '').split(',').filter(Boolean);
      return query.get('policy_status_key') === 'G1' && statuses.length > 0 &&
        statuses.every(status => IN_FORCE_STATUSES.split(',').includes(status));
    } catch {
      return false;
    }
  }

  root.FwdQueryUrl = { QUERY_PATH, IN_FORCE_STATUSES, isQueryUrl, filteredQueryUrl, hasInForceFilters };
})(typeof globalThis !== 'undefined' ? globalThis : this);
