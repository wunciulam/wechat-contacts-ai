/* All policy data and request credentials stay in this frame's memory. */
(() => {
  'use strict';
  if (window.__mingyaExport) return;
  const override = window.__mingyaTestScope || null;
  const location = override?.location || window.location || { href: 'about:blank', hostname: '', origin: '' };
  const WINDOW = Math.min(1000, Math.max(1, Number(window.__mingyaExportWindow) || 500));
  let apiBase = '';
  const originalFetch = window.fetch;
  let recipe = null, running = false, cancelled = false, controller = null;
  let records = [], failures = [], total = null, readPages = 0, detailDone = 0;
  let message = '请进入「保单」列表，加载后即可采集。', scope = '', startedAt = '', finishedAt = '';
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const keyOf = p => String(p.policyIndexId || `${p.dataSource || ''}:${p.policyId || p.policyCode || ''}`);
  const policyEndpoint = url => {
    try {
      const parsed = new URL(url, location.href);
      const match = parsed.pathname.match(/^(.*\/policyCenter\/)(pageList|policyInfo)$/);
      return match ? {base: parsed.origin + match[1], action: match[2]} : null;
    } catch { return null; }
  };
  // Authorization carries the page's erpToken. Browser-managed headers are omitted.
  const headersOf = source => {
    const result = {};
    new Headers(source || {}).forEach((v, k) => {
      if (!/^sec-|^(cookie|host|origin|referer|user-agent|content-length|connection|content-type)$/i.test(k)) result[k] = v;
    });
    return result;
  };
  const unauthorized = data => ['98', '99', '401', '403'].includes(String(data && data.code));
  function observe(url, method, headers, body) {
    const endpoint = policyEndpoint(url);
    if (endpoint?.action !== 'pageList' || String(method).toUpperCase() !== 'POST') return;
    apiBase = endpoint.base;
    try {
      const parsed = JSON.parse(body);
      // The confirmed normal policy list is preferred. An unexpected payload
      // shape is kept as a fallback, so a site change degrades to a warning
      // instead of silently capturing zero rows.
      const confirmed = +parsed.policyBigType === 2 && parsed.isTodo === false;
      if (!recipe || confirmed || !recipe.confirmed) {
        recipe = { headers: headersOf(headers), body: parsed, confirmed };
        try { document.documentElement.dataset.mingyaCollectorReady = '1'; } catch { /* test harness */ }
        if (!running && !records.length) {
          message = confirmed ? '已连接保单列表，可以开始采集。'
            : `已连接疑似保单列表接口（${apiBase}），可尝试采集；如结果异常请反馈此接口地址。`;
        }
      }
    } catch { /* Ignore non-JSON requests. */ }
  }
  // Observe only the two confirmed read endpoints, without changing website traffic.
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  const setHeader = XMLHttpRequest.prototype.setRequestHeader;
  const meta = new WeakMap();
  XMLHttpRequest.prototype.open = function(method, url) {
    meta.set(this, { method, url, headers: {} });
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function(k, v) {
    const m = meta.get(this); if (m) m.headers[k] = v;
    return setHeader.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function(body) {
    const m = meta.get(this); if (m && policyEndpoint(m.url)) observe(m.url, m.method, m.headers, body);
    return send.apply(this, arguments);
  };
  window.fetch = function(input, init) {
    try {
      const url = input instanceof Request ? input.url : String(input);
      if (policyEndpoint(url)) {
        const method = init?.method || (input instanceof Request ? input.method : 'GET');
        const headers = init?.headers || (input instanceof Request ? input.headers : {});
        if (init?.body != null) observe(url, method, headers, init.body);
        else if (input instanceof Request) input.clone().text().then(b => observe(url, method, headers, b)).catch(() => {});
      }
    } catch { /* Observation must not break the application. */ }
    return originalFetch.apply(this, arguments);
  };
  function currentBase() {
    if (!apiBase) {
      try {
        const host = location.hostname;
        if (!/\.mingya\.com\.cn$/.test(host) || /(^|\.)policy\.mingya\.com\.cn$/.test(host)) return '';
        apiBase = location.origin ? location.origin + '/api/policyCenter/' : '';
      } catch { /* empty */ }
    }
    return apiBase;
  }
  async function request(path, body, headers) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (cancelled) throw new Error('已停止');
      controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const base = currentBase();
        if (!base) throw new Error('没有读取到明亚保单接口，请从工作台「保单」入口重新进入');
        const response = await originalFetch.call(window, base + path, {
          method: 'POST', credentials: 'include', headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(body), signal: controller.signal
        });
        if ([401, 403].includes(response.status)) throw new Error('登录已失效，请重新登录后采集');
        if ((response.status === 429 || response.status >= 500) && attempt < 2) { await pause(1000 * (attempt + 1)); continue; }
        if (!response.ok) throw new Error(`读取失败（${response.status}）：${target}`);
        const json = await response.json();
        if (unauthorized(json)) throw new Error('登录已失效，请重新登录后采集');
        if (!['00', '0', '200'].includes(String(json.code))) throw new Error(`网站未返回成功结果（${json.code || '无代码'}）：${target}`);
        if (!json.data || typeof json.data !== 'object') throw new Error('网站返回的数据结构已变化');
        return json.data;
      } catch (error) {
        if (cancelled) throw new Error('已停止');
        if (error.name === 'AbortError') throw new Error(`网站响应超时（${target}），请稍后重试`);
        if (error instanceof TypeError) throw new Error(`网络连接失败或被浏览器拦截（${target}）`);
        throw error;
      } finally { clearTimeout(timer); }
    }
  }
  function observedPageSize(body) {
    // Match the page size the site itself uses; forcing a much larger one made
    // the "全部保单" request hang in production while "当前筛选" kept working.
    const n = Number(body?.pageSize);
    return Number.isFinite(n) && n > 0 ? Math.min(WINDOW, n) : Math.min(WINDOW, 50);
  }
  function allBody() {
    // "全部保单"：沿用网站自己的请求形状（保留未知的新字段），只清空筛选条件
    // 并打开“包含终止/托管”。已确认的筛选键改为空值而不是删除，避免服务端因
    // 缺字段而长时间不返回。
    if (recipe?.body && typeof recipe.body === 'object') {
      const body = structuredClone(recipe.body);
      if ('agentCode' in body) body.agentCode = null;
      for (const key of ['policySourceList', 'policyStateList', 'productTypeList',
        'userRoleList', 'productTypeTreeList']) if (key in body) body[key] = [];
      if ('keyword' in body) body.keyword = '';
      if ('searchKey' in body) body.searchKey = '';
      body.hideTg = false; body.hideSx = false; body.isTodo = false; body.pageNum = 1;
      body.pageSize = observedPageSize(recipe.body);
      return body;
    }
    // Verified pageList parameters. Null/empty filters mean all policies accessible to this account.
    return { agentCode: null, orderBy: 'sortDate-desc', policyBigType: 2, isTodo: false,
      pageNum: 1, pageSize: Math.min(WINDOW, 50), hideTg: false, hideSx: false, policySourceList: [],
      policyStateList: [], productTypeList: [], userRoleList: [], productTypeTreeList: [] };
  }
  async function collect(selectedScope) {
    const source = structuredClone(recipe);
    running = true; cancelled = false; records = []; failures = []; total = null;
    readPages = 0; detailDone = 0; scope = selectedScope; startedAt = new Date().toISOString(); finishedAt = '';
    const body = selectedScope === 'all' ? allBody() : { ...source.body, pageNum: 1 };
    const seen = new Map();
    try {
      let ended = false;
      const maxPages = Math.min(1000, Math.ceil(100000 / (observedPageSize(body) || WINDOW)));
      for (let page = 1; page <= maxPages; page++) {
        message = `正在读取列表，第 ${page} 页…`;
        const data = await request('pageList', { ...body, pageNum: page }, source.headers);
        // Tolerate renamed pagination fields so a response-shape change surfaces
        // as a countable list instead of "分页格式已变化".
        const list = Array.isArray(data.list) ? data.list : Array.isArray(data.records) ? data.records : Array.isArray(data.rows) ? data.rows : null;
        const totalValue = [data.total, data.totalCount, data.count].find(v => Number.isFinite(+v));
        if (!list || totalValue === undefined) throw new Error('分页格式已变化，已保留已采集数据');
        if (Number.isFinite(+data.pageNum) && +data.pageNum !== page) throw new Error('网站没有返回请求的页码，已停止以避免漏页');
        if (total !== null && total !== +totalValue) throw new Error('采集期间保单总数变化，请重新采集');
        total = +totalValue; readPages++;
        let added = 0;
        for (const policy of list) {
          if (!policy || (!policy.policyIndexId && !policy.policyId && !policy.policyCode)) throw new Error('保单标识缺失');
          const key = keyOf(policy);
          if (!seen.has(key)) { const entry = { key, list: policy, detail: null }; seen.set(key, entry); records.push(entry); added++; }
        }
        if (records.length === total) { ended = true; break; }
        if (!added || (data.hasNextPage === false && records.length < total)) throw new Error(`列表不完整：已采集 ${records.length} / ${total} 份`);
        await pause(350);
      }
      if (!ended) throw new Error(`达到分页上限（${maxPages} 页），列表尚未完整`);
      for (const entry of records) {
        if (cancelled) throw new Error('已停止');
        message = `正在读取保单详情…`;
        const p = entry.list;
        try {
          // Same parameters used when opening a policy in the site's own UI.
          const payload = p.policyIndexId
            ? { policyIndexId: p.policyIndexId, policyId: '', dataSource: '', tgMingyaCode: '', ignoreDesensitization: true }
            : { policyIndexId: '', policyId: p.policyId || '', dataSource: p.dataSource || '', tgMingyaCode: p.mingyaCode || '', ignoreDesensitization: true };
          const detail = await request('policyInfo', payload, source.headers);
          if (!detail.policyIndexId && !detail.policyId && !detail.policyCode) throw new Error('详情为空');
          if (p.policyIndexId && detail.policyIndexId && p.policyIndexId !== detail.policyIndexId) throw new Error('详情与保单不匹配');
          if (p.policyCode && detail.policyCode && p.policyCode !== detail.policyCode) throw new Error('详情与保单不匹配');
          entry.detail = detail; entry.detailSource = 'policyCenter/policyInfo'; entry.detailCapturedAt = new Date().toISOString(); detailDone++;
        } catch (error) {
          if (cancelled || /登录/.test(error.message)) throw error;
          failures.push({ 保单号: p.policyCode || '', 标识: entry.key, 原因: error.message });
        }
        await pause(250);
      }
      message = failures.length ? '部分详情未取得，请查看导出文件中的失败清单。' : '采集完成。';
    } catch (error) {
      if (!cancelled && selectedScope === 'all' && records.length === 0 && !/登录/.test(error.message)) {
        // 全部保单的请求被站点拒绝或超时：退回当前筛选再采一次，避免一直卡在 0 条。
        message = '全部保单模式未成功，正在改用当前筛选重试…';
        try { return await collect('current'); } catch { /* fall through to error message */ }
      }
      message = cancelled ? '已停止，可导出已采集的信息。' : error.message;
    }
    finally { running = false; controller = null; finishedAt = new Date().toISOString(); }
  }
  function diagnose() {
    let host = '';
    try { host = location.hostname; } catch { /* empty */ }
    if (!/\.mingya\.com\.cn$/.test(host)) return '请在明亚工作台的「保单」页面打开采集助手；其他网站无法采集。';
    if (/(^|\.)policy\.mingya\.com\.cn$/.test(host)) return '这是保单接口域名，不是工作台页面；请回到明亚「保单」列表后再采集。';
    return '尚未读取到保单列表请求：已登录并进入「保单」页面后，请刷新页面再采集。';
  }
  function status() {
    return { ready: !!recipe, running, count: records.length, total, readPages, detailDone,
      failed: failures.length, message, scope, startedAt, finishedAt,
      apiBase: currentBase(), confirmed: !!recipe?.confirmed,
      complete: !running && !!finishedAt && !cancelled && records.length === total && detailDone === total && !failures.length };
  }
  // Remove session credentials even if the backend adds them to future policy objects.
  function scrub(value) {
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .filter(([k]) => !/token|authorization|password|secret|cookie/i.test(k)).map(([k,v]) => [k, scrub(v)]));
    return value;
  }
  Object.defineProperty(window, '__mingyaExport', { value: Object.freeze({
    status,
    base: () => currentBase(),
    start: selectedScope => {
      if (running) return status();
      if (!recipe) throw new Error(diagnose());
      if (!['all', 'current'].includes(selectedScope)) throw new Error('请选择采集范围');
      void collect(selectedScope); return status();
    },
    stop: () => { if (running) { cancelled = true; controller?.abort(); } return status(); },
    clear: () => { if (running) throw new Error('请先停止采集'); records = []; failures = []; total = null; detailDone = 0; readPages = 0; finishedAt = ''; message = '已清空本次数据。'; return status(); },
    export: () => { if (running) throw new Error('请等待采集结束或先停止'); return scrub({ version: 1, status: status(), records, failures }); }
  }), configurable: false });
})();
