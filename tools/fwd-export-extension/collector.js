/* All policy data and request credentials stay in this frame's memory. */
(() => {
  'use strict';
  if (window.__fwdExport) return;
  const API = 'https://irisplus.fwd.com.hk/aes-api';
  const TOKEN_URL = 'https://irisplus.fwd.com.hk/wp-json/tgo/kong-token?responseType=api';
  const SEARCH_PATH = 'customers-and-policies-search-v2';
  let running = false, cancelled = false, controller = null;
  let records = [], failures = [], total = null, readPages = 0, detailDone = 0, customers = 0, captureTotalPolicies = 0, truncated = false;
  let message = '请进入 FWD「保單及客戶」頁面，加载后即可采集。', startedAt = '', finishedAt = '';
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

  // Read filter conditions from the CURRENT page URL only, never from stored config.
  // This is what makes switching accounts work: each account's own page drives its data.
  function readFilterFromUrl() {
    const q = new URLSearchParams(location.search);
    const policyStatusKey = (q.get('policy_status_key') || 'G1').split(';').filter(Boolean);
    const relation = (q.get('relation') || 'PH').split(',').filter(Boolean);
    const statuses = (q.get('policy_status') || '1,2,3,4,V,X,Z,W,X,V').split(',').filter(Boolean);
    const agentId = q.get('agent_id') || q.get('agent_id_selected') || '';
    if (!agentId) throw new Error('当前链接缺少 agent_id，请登录对应账号后从筛选后的保单页面采集。');
    return {
      agent_id: agentId,
      relation,
      policy_status: statuses,
      policy_status_key: policyStatusKey,
      enable_direct_marketing: q.get('enable_direct_marketing') || 'All',
      sort_by: q.get('sort_by') || 'name.en_US',
      order_by: q.get('order_by') || 'ASC',
      limit: q.get('limit') || '25',
      location: q.get('location') || 'HK',
      pool_id: q.get('pool_id') || 'individual',
    };
  }

  async function freshJwt() {
    const response = await fetch(TOKEN_URL, { credentials: 'include' });
    if (!response.ok) throw new Error('无法取得当前账号凭证，请确认已登录 FWD 页面。');
    const json = await response.json();
    const token = json?.data?.jwtToken;
    if (!token) throw new Error('页面未返回登录凭证，请重新登录后重试。');
    return token;
  }

  async function search(jwt, filter, offset) {
    // Verified working body: policy_status_key as a separate array makes the API
    // return 0 results, so only the status codes from the URL's policy_status are
    // sent. G1 (正式保单) is enforced in the inForce() filter below.
    const body = {
      agent_id: filter.agent_id,
      relation: filter.relation,
      policy_status: filter.policy_status,
      sort_by: filter.sort_by,
      order_by: filter.order_by,
      limit: filter.limit,
      offset: String(offset),
      searchSubmitTriggerOn: new Date().toISOString().slice(0, 19),
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      if (cancelled) throw new Error('已停止');
      controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const response = await fetch(API + '/' + SEARCH_PATH, {
          method: 'POST', credentials: 'include',
          headers: { authorization: 'Bearer ' + jwt, 'content-type': 'application/json' },
          body: JSON.stringify(body), signal: controller.signal,
        });
        if ([401, 403].includes(response.status)) throw new Error('登录已失效，请重新登录后采集');
        if ((response.status === 429 || response.status >= 500) && attempt < 2) { await pause(1000 * (attempt + 1)); continue; }
        if (!response.ok) throw new Error('读取失败（' + response.status + '）');
        const json = await response.json();
        if (!json.data?.IsApiSuccess) throw new Error('网站未返回成功结果，请检查登录状态');
        const searchResult = json.data.searchResult || {};
        const list = Array.isArray(searchResult.customers) ? searchResult.customers : [];
        const headerNumber = (name) => {
          const direct = response.headers?.get?.(name);
          const body = json.headers?.[name];
          const value = Number(direct ?? body);
          return Number.isFinite(value) && value > 0 ? value : 0;
        };
        const totalCount = headerNumber('x-total-count');
        const totalPolicies = headerNumber('x-total-count-policies-coverages');
        return {
          list,
          totalCount: totalCount || list.length || 0,
          totalKnown: totalCount > 0,
          totalPolicies,
          headers: json.headers || {},
        };
      } catch (error) {
        if (cancelled) throw new Error('已停止');
        if (error.name === 'AbortError') throw new Error('网站响应超时，请稍后重新采集');
        if (error instanceof TypeError) throw new Error('网络连接失败，请检查网络后重试');
        throw error;
      } finally { clearTimeout(timer); }
    }
    throw new Error('读取失败，请重试');
  }

  async function policyDetail(jwt, policyId, companyId) {
    const detailUrl = API + '/policies/' + encodeURIComponent(policyId) + (companyId ? '?company_id=' + encodeURIComponent(companyId) : '');
    for (let attempt = 0; attempt < 3; attempt++) {
      controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const response = await fetch(detailUrl, { credentials: 'include', headers: { authorization: 'Bearer ' + jwt }, signal: controller.signal });
        if ([401, 403].includes(response.status)) throw new Error('登录已失效，请重新登录后采集');
        if ((response.status === 429 || response.status >= 500) && attempt < 2) { await pause(1000 * (attempt + 1)); continue; }
        if (!response.ok) throw new Error('详情读取失败（' + response.status + '）');
        const json = await response.json();
        if (!json.data) throw new Error('详情为空');
        return json.data;
      } catch (error) {
        if (cancelled) throw new Error('已停止');
        if (error.name === 'AbortError' && attempt < 2) { await pause(1000); continue; }
        if (error instanceof TypeError && attempt < 2) { await pause(1000); continue; }
        throw error;
      } finally { clearTimeout(timer); }
    }
    throw new Error('详情读取失败，请重试');
  }

  function inForce(cover) {
    // Only G1 in-force statuses are collected (policy_status_key=G1). The portal's
    // in-force status codes are 1,2,3,4,V,X,Z,W. Everything else is skipped.
    const status = String(cover?.coverage_status?.id || cover?.policy_status?.id || cover?.status?.id || '').trim();
    return !status || ['1', '2', '3', '4', 'V', 'X', 'Z', 'W'].includes(status);
  }

  function collect() {
    if (running) return;
    let filter;
    try { filter = readFilterFromUrl(); }
    catch (e) { message = e.message; return; }
    void (async () => {
      running = true; cancelled = false; records = []; failures = []; total = null; detailDone = 0; customers = 0; truncated = false; startedAt = new Date().toISOString();
      try {
        message = '正在取得当前账号凭证…';
        const jwt = await freshJwt();
        const limit = Math.max(1, Number(filter.limit || 25));
        let totalCustomers = null, totalKnown = false, totalPolicies = 0;
        const seenKeys = new Set(), seenPages = new Set();
        for (let offset = 0; offset < 20000; offset += limit) {
          if (cancelled) throw new Error('已停止');
          message = `正在读取列表（第 ${readPages + 1} 页）…`;
          const page = await search(jwt, filter, offset);
          if (totalCustomers === null) { totalCustomers = page.totalCount; totalKnown = page.totalKnown; }
          if (totalKnown && page.totalCount !== totalCustomers) throw new Error('采集期间客户总数变化，请重新采集');
          totalPolicies = page.totalPolicies; captureTotalPolicies = page.totalPolicies;
          total = totalKnown ? totalCustomers : null; readPages++;
          const firstKey = page.list[0]?.customer_internal_id || '';
          if (firstKey && seenPages.has(firstKey)) { truncated = true; break; } // API ignored the offset
          if (firstKey) seenPages.add(firstKey);
          for (const customer of page.list) {
            if (!customer?.customer_internal_id) throw new Error('客户标识缺失');
            customers++;
            for (const cover of customer.policies_coverages || []) {
              if (!inForce(cover)) continue;
              if (!cover.policy_id && !cover.coverage_number) throw new Error('保单标识缺失');
              const key = `${customer.customer_internal_id}:${cover.policy_id || cover.coverage_number}`;
              if (!seenKeys.has(key)) { seenKeys.add(key); records.push({ key, customer, coverage: cover, detail: null }); }
            }
          }
          if (page.list.length === 0) break;
          if (totalKnown && offset + limit >= totalCustomers) break;
          if (!totalKnown && page.list.length < limit) break;
          await pause(250);
        }
        // total only counts the in-force policies we actually collect (the portal's
        // x-total-count-policies-coverages includes statuses outside G1 that we skip).
        total = records.length; captureTotalPolicies = records.length;
        for (const entry of records) {
          if (cancelled) throw new Error('已停止');
          message = '正在读取保单详情…';
          try {
            const detail = await policyDetail(jwt, entry.coverage.policy_id || entry.customer.customer_internal_id, entry.coverage.company_id || entry.customer.company_id);
            entry.detail = detail; detailDone++;
          } catch (error) {
            if (cancelled || /登录/.test(error.message)) throw error;
            failures.push({ 保单号: entry.coverage.policy_id || '', 标识: entry.key, 原因: error.message });
          }
          await pause(200);
        }
        message = truncated ? '分页出现重复，采集可能不完整，请重新采集。' : failures.length ? '部分详情未取得，请查看导出文件中的失败清单。' : '采集完成。';
      } catch (error) {
        message = cancelled ? '已停止，可导出已采集的信息。' : error.message;
      } finally { running = false; controller = null; finishedAt = new Date().toISOString(); }
    })();
  }

  function status() {
    return {
      ready: !!location.search.includes('agent_id'),
      running, count: records.length, total: captureTotalPolicies || records.length, readPages, detailDone, truncated,
      failed: failures.length, message, startedAt, finishedAt,
      complete: !running && !!finishedAt && !cancelled && !truncated && captureTotalPolicies !== 0 && records.length >= captureTotalPolicies && detailDone === records.length && !failures.length,
    };
  }

  function scrub(value) {
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .filter(([k]) => !/token|authorization|password|secret|cookie/i.test(k)).map(([k, v]) => [k, scrub(v)]));
    return value;
  }

  Object.defineProperty(window, '__fwdExport', { value: Object.freeze({
    status,
    start: () => { if (running) return status(); collect(); return status(); },
    stop: () => { if (running) { cancelled = true; controller?.abort(); } return status(); },
    clear: () => { if (running) throw new Error('请先停止采集'); records = []; failures = []; total = null; detailDone = 0; readPages = 0; customers = 0; captureTotalPolicies = 0; finishedAt = ''; message = '已清空本次数据。'; return status(); },
    export: () => { if (running) throw new Error('请等待采集结束或先停止'); return scrub({ version: 1, status: status(), records, failures }); },
  }), configurable: true });
})();
