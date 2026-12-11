import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const context = { URL };
vm.runInNewContext(fs.readFileSync(new URL('../tools/fwd-export-extension/query-url.js', import.meta.url), 'utf8'), context);
const { isQueryUrl, validAgentId } = context.FwdQueryUrl;

const userUrl = 'https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?relation=PH&policy_status=1,2,3,4,V,X,Z,W&policy_status_key=G1&agent_id=55982&agent_id_selected=55982&searchSubmitTriggerOn=2026-12-10T18:52:18';

test('a manually searched enquiry page with a real agent id is ready to capture', () => {
  assert.equal(isQueryUrl(userUrl), true);
  assert.equal(validAgentId('55982'), '55982');
});

test('placeholder or missing agent ids are not treated as a search result', () => {
  assert.equal(validAgentId('policy_id'), '');
  assert.equal(isQueryUrl('https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?agent_id=policy_id'), false);
  assert.equal(isQueryUrl('https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2'), false);
});
