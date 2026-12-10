import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const context = { URL };
vm.runInNewContext(fs.readFileSync(new URL('../tools/fwd-export-extension/query-url.js', import.meta.url), 'utf8'), context);
const { isQueryUrl, filteredQueryUrl, hasInForceFilters } = context.FwdQueryUrl;

const userUrl = 'https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?agent_id=55982&date_of_birth_from=%7B%22year%22:null,%22month%22:null%7D&date_of_birth_to=%7B%22year%22:null,%22month%22:null%7D&relation=PI&enable_direct_marketing=All&policy_status=1,2,3,4,V,X,Z,W,X,V&policy_status_key=G1&sort_by=name.en_US&order_by=ASC&limit=25&offset=0&location=HK&pool_id=individual&searchSubmitTriggerOn=2026-12-09T20:33:54&agent_id_selected=55982';

test('remembered filtered list forces policyholder while keeping the other filters', () => {
  const href = filteredQueryUrl(userUrl, '55982');
  const query = new URL(href).searchParams;
  assert.equal(query.get('relation'), 'PH');
  assert.equal(query.get('agent_id'), '55982');
  assert.equal(query.get('agent_id_selected'), '55982');
  assert.equal(query.get('policy_status_key'), 'G1');
  assert.equal(query.get('policy_status'), null);
  assert.equal(query.get('location'), 'HK');
  assert.equal(query.get('offset'), '0');
  assert.match(query.get('searchSubmitTriggerOn'), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  assert.equal(hasInForceFilters(href), true);
});

test('new links default to policyholder in-force filters', () => {
  const href = filteredQueryUrl('', '55982');
  const query = new URL(href).searchParams;
  assert.equal(query.get('relation'), 'PH');
  assert.equal(query.get('policy_status_key'), 'G1');
  assert.equal(query.get('policy_status'), null);
  assert.equal(isQueryUrl(href), true);
  assert.equal(hasInForceFilters(href), true);
});

test('portal home input still lands on the policy query page', () => {
  const href = filteredQueryUrl('https://irisplus.fwd.com.hk/', '55982');
  const url = new URL(href);
  assert.equal(url.pathname, '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2');
  assert.equal(url.searchParams.get('agent_id'), '55982');
  assert.equal(url.searchParams.get('relation'), 'PH');
});

test('placeholder agent ids are rejected and replaced', () => {
  assert.equal(isQueryUrl('https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?agent_id=policy_id'), false);
  const href = filteredQueryUrl('https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?agent_id=policy_id&agent_id_selected=policy_id', '55982', '55982');
  const query = new URL(href).searchParams;
  assert.equal(query.get('agent_id'), '55982');
  assert.equal(query.get('agent_id_selected'), '55982');
  const unresolved = filteredQueryUrl('https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?agent_id=policy_id', 'policy_id');
  assert.equal(new URL(unresolved).searchParams.get('agent_id'), null);
});
