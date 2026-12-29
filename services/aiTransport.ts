// AbortController is much older than AbortSignal.any/timeout/throwIfAborted;
// all three AI entry points must also work in embedded mobile browsers.
export function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw signal.reason || new DOMException("已取消", "AbortError");
}
export async function fetchAiJson(input: RequestInfo, init: RequestInit, timeoutMs: number, parent?: AbortSignal) {
  if (parent) checkAbort(parent);
  const ctl = new AbortController(), abort = () => ctl.abort();
  parent?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(input, { ...init, signal: ctl.signal });
    let data: any;
    try { data = await response.json(); }
    catch (e) { if (ctl.signal.aborted) throw e; data = null; }
    return { response, data };
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort", abort);
  }
}
