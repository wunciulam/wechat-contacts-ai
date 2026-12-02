export async function copyText(text: string): Promise<void> {
  try {
    if (!navigator.clipboard) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(text);
    return;
  } catch { /* Older browsers can still use the synchronous copy fallback. */ }
  const focused = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(field);
  try {
    field.select();
    if (!document.execCommand("copy")) throw new Error("复制失败，请选中链接手动复制。");
  } catch { throw new Error("复制失败，请选中链接手动复制。"); }
  finally { field.remove(); focused?.focus({ preventScroll: true }); }
}
