'use strict';
const $ = id => document.getElementById(id);
let tabId, busy = false;
async function invoke(action) {
  if (!tabId) throw new Error('请在 FWD 保单页面打开插件。');
  const results = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: 'MAIN',
    func: (action) => {
      if (!window.__fwdExport) return null;
      try { return { ok: true, data: window.__fwdExport[action]() }; }
      catch (error) { return { ok: false, error: error.message }; }
    }, args: [action] });
  const responses = results.map(r => r.result).filter(Boolean);
  const result = responses.find(r => r.ok && r.data?.ready) || responses[0];
  if (!result) throw new Error('请刷新 FWD 页面，再进入「保單及客戶」页面。');
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
function render(s) {
  $('message').textContent = s.message;
  $('count').textContent = String(s.count);
  $('progress').textContent = `/ ${s.total ?? '—'} 份正式保单 · 详情 ${s.detailDone}${s.failed ? ` · 失败 ${s.failed}` : ''}`;
  $('start').disabled = !s.ready || s.running;
  $('start').hidden = s.running; $('stop').hidden = !s.running;
  $('import').disabled = $('excel').disabled = $('json').disabled = s.running || !s.count;
  $('clear').disabled = s.running;
}
async function refresh() { if (busy) return; try { render(await invoke('status')); } catch (e) { $('message').textContent = e.message; } }
async function action(name) { busy = true; try { render(await invoke(name)); } catch (e) { $('message').textContent = e.message; } finally { busy = false; } }
$('start').onclick = () => action('start');
$('stop').onclick = () => action('stop');
$('clear').onclick = () => action('clear');
function stamp() { return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).replace(/[-:]/g, '').replace(' ', '_'); }
async function download(format) {
  busy = true;
  try {
    const payload = await invoke('export');
    if (!payload.records.length) throw new Error('还没有采集到正式保单。');
    payload.status.agentId = payload.records[0]?.customer?.branch_agent_hierarchy?.agent_code || '';
    const name = `FWD正式保单_${payload.records.length}份_${payload.status.complete ? '完整' : '部分'}_${stamp()}`;
    if (format === 'xlsx') {
      const book = FwdFile.workbook(payload, XLSX);
      XLSX.writeFile(book, `${name}.xlsx`, { compression: true });
    } else {
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = `${name}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    $('message').textContent = payload.status.complete ? '文件已生成，请在浏览器下载列表查看。' : '已导出部分数据；请查看文件中的「采集结果」。';
  } catch (e) { $('message').textContent = e.message; } finally { busy = false; }
}
$('excel').onclick = () => download('xlsx');
$('json').onclick = () => download('json');
$('import').onclick = async () => {
  busy = true;
  try {
    const payload = await invoke('export');
    if (!payload.records.length) throw new Error('请先采集正式保单。');
    $('message').textContent = '正在连接保宝…';
    const candidates = await chrome.tabs.query({ url: ['https://baobao-46d.pages.dev/*', 'https://insurance-rose-seven.vercel.app/*'] });
    const target = candidates.find(tab => /^https:\/\/baobao-46d\.pages\.dev\//.test(tab.url || '')) || candidates[0] || await chrome.tabs.create({ url: 'https://baobao-46d.pages.dev/', active: false });
    let ready = false;
    for (let n = 0; n < 60; n++) {
      try {
        const result = await chrome.scripting.executeScript({ target: { tabId: target.id }, func: () => document.documentElement.dataset.fwdImport === '1' });
        if (result[0]?.result) { ready = true; break; }
      } catch { /* Wait for the app to finish loading customer data. */ }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (!ready) throw new Error('保宝尚未就绪，请打开已更新的保宝页面后重试。');
    await chrome.scripting.executeScript({ target: { tabId: target.id }, world: 'MAIN', func: payload => {
      window.postMessage({ type: 'FWD_IMPORT_PREVIEW', payload }, window.location.origin);
    }, args: [payload] });
    await chrome.tabs.update(target.id, { active: true });
  } catch (e) { $('message').textContent = e.message; } finally { busy = false; }
};
chrome.tabs.query({ active: true, currentWindow: true }).then(tabs => { tabId = tabs[0]?.id; refresh(); }).catch(e => { $('message').textContent = e.message; });
setInterval(refresh, 1200);
