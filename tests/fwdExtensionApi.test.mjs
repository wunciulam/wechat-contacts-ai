import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');

test('scripting injections put world at the top level, never inside target', () => {
  for (const file of ['tools/fwd-export-extension/background.js', 'tools/fwd-export-extension/popup.js']) {
    const source = read(file);
    assert.ok(!/target\s*:\s*\{[^}]*\bworld\b/.test(source), `${file}: world must be a top-level injection property`);
  }
});

test('extension version matches the download link and the packaged zip', () => {
  const version = JSON.parse(read('tools/fwd-export-extension/manifest.json')).version;
  assert.ok(read('components/FwdCaptureDialog.tsx').includes(`fwd-capture-extension-v${version}.zip`), 'download link version mismatch');
  assert.ok(fs.existsSync(new URL(`public/downloads/fwd-capture-extension-v${version}.zip`, root)), 'packaged zip missing');
});

test('page and bridge both implement the liveness ping', () => {
  const bridge = read('tools/fwd-export-extension/app-bridge.js');
  const dialog = read('components/FwdCaptureDialog.tsx');
  for (const token of ['FWD_BRIDGE_PING', 'FWD_BRIDGE_PONG']) {
    assert.ok(bridge.includes(token), `bridge missing ${token}`);
    assert.ok(dialog.includes(token), `dialog missing ${token}`);
  }
});

test('import preview is relayed through the bridge before falling back', () => {
  const bridge = read('tools/fwd-export-extension/app-bridge.js');
  const background = read('tools/fwd-export-extension/background.js');
  assert.ok(bridge.includes('FWD_IMPORT_PREVIEW'), 'bridge must relay the import preview');
  assert.ok(background.includes("type: 'FWD_IMPORT_PREVIEW'"), 'background must request the bridge relay');
  assert.ok(background.includes('injectCollector'), 'injections must fall back when a frame is restricted');
});

test('guide can ask the extension to open chrome://extensions', () => {
  const dialog = read('components/FwdCaptureDialog.tsx');
  const bridge = read('tools/fwd-export-extension/app-bridge.js');
  const background = read('tools/fwd-export-extension/background.js');
  assert.ok(dialog.includes('FWD_OPEN_EXTENSIONS'));
  assert.ok(bridge.includes('FWD_OPEN_EXTENSIONS'));
  assert.ok(background.includes('FWD_OPEN_EXTENSIONS'));
  assert.ok(background.includes("chrome://extensions"));
});

test('capture waits for the user to search instead of rewriting the portal URL', () => {
  const background = read('tools/fwd-export-extension/background.js');
  assert.ok(!background.includes('filteredQueryUrl'));
  assert.ok(!background.includes("searchParams.set('policy_status'"));
  assert.ok(background.includes('搜尋'));
  assert.ok(background.includes('FWD_SEARCH_CLICKED'));
  assert.ok(background.includes('QUERY_PATH'), 'must open the enquiry page directly');
  assert.ok(read('tools/fwd-export-extension/query-url.js').includes('policy-and-customer-v2'));
  assert.ok(background.includes('ensureFwdAssist'), 'must inject helpers into reused tabs');
  const auto = read('tools/fwd-export-extension/auto.js');
  assert.ok(auto.includes('FWD_SEARCH_CLICKED'));
});

test('stalled capture can force the preview export from the page', () => {
  const dialog = read('components/FwdCaptureDialog.tsx');
  const bridge = read('tools/fwd-export-extension/app-bridge.js');
  const background = read('tools/fwd-export-extension/background.js');
  for (const source of [dialog, bridge, background]) assert.ok(source.includes('FWD_EXPORT_NOW'));
});
