import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../tools/fwd-export-extension/collector.js', import.meta.url), 'utf8');
const person = (id) => ({ customer_internal_id: id, company_id: 'ING', name: { zh_HK: `客户${id}` }, policies_coverages: [{ policy_id: `P${id}`, company_id: 'ING', coverage_status: { id: '1' }, inforce_date: '2026-01-01' }] });
const response = (json, headers = {}) => ({ ok: true, status: 200, json: async () => json, headers: { get: (name) => headers[name] ?? null } });

function harness(pages, headersFor) {
  const context = {
    window: null,
    location: { search: '?agent_id=55982&relation=PH&policy_status=1,2&limit=2&policy_status_key=G1' },
    URLSearchParams, AbortController, console,
    setTimeout, clearTimeout,
    fetch: async (url, init) => {
      if (String(url).includes('kong-token')) return response({ data: { jwtToken: 'jwt' } });
      if (String(url).includes('/policies/')) return response({ data: { info: {} } });
      const body = JSON.parse(init.body);
      const page = pages[Number(body.offset) / Number(body.limit)] || [];
      return response({ data: { IsApiSuccess: true, searchResult: { customers: page } } }, headersFor ? headersFor(body) : {});
    },
  };
  context.window = context;
  vm.runInNewContext(source, context);
  return context.__fwdExport;
}
async function finished(api) {
  for (let i = 0; i < 400 && api.status().running; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(api.status().running, false);
}

test('FWD pagination reads x-total-count from HTTP response headers', async () => {
  const pages = [[person('1'), person('2')], [person('3'), person('4')]];
  const api = harness(pages, () => ({ 'x-total-count': '4', 'x-total-count-policies-coverages': '4' }));
  api.start();
  await finished(api);
  assert.equal(api.status().count, 4);
  assert.equal(api.status().complete, true);
  assert.equal(api.export().records.length, 4);
});

test('without a total header it keeps paging until an empty page', async () => {
  const pages = [[person('1'), person('2')], [person('3'), person('4')], []];
  const api = harness(pages);
  api.start();
  await finished(api);
  assert.equal(api.status().count, 4);
});

test('a repeated page is not collected forever when the API ignores offset', async () => {
  const pages = [[person('1'), person('2')], [person('1'), person('2')]];
  const api = harness(pages, () => ({ 'x-total-count': '4' }));
  api.start();
  await finished(api);
  assert.equal(api.status().count, 2);
  assert.equal(api.status().complete, false);
  assert.match(api.status().message, /重复/);
});
