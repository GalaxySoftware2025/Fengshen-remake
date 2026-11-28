// Six manual records and a separate auto-save share the campaign's existing storage format.
const KEY = 'fengshen-remake.save.', SLOTS = 6, VERSION = 1;
export const AUTO = 'auto';

function store() { try { return window.localStorage; } catch (e) { return null; } }
export function read(slot) {
  try { const s = store(), raw = s && s.getItem(KEY + slot); if (!raw) return null; const o = JSON.parse(raw); return o && o.v === VERSION ? o : null; }
  catch (e) { return null; }
}
export function write(slot, state) {
  const s = store(); if (!s) return false;
  try { s.setItem(KEY + slot, JSON.stringify(Object.assign({}, state, { v: VERSION, at: Date.now() }))); return true; }
  catch (e) { return false; }
}
export function remove(slot) { try { const s = store(); if (s) s.removeItem(KEY + slot); } catch (e) { /* storage blocked */ } }
// Manual slots retain their existing indices. The auto-save stays at the end of the list.
export const list = () => [...Array.from({ length: SLOTS }, (_, i) => i), AUTO].map(slot => ({ slot, state: read(slot) }));
export const any = () => list().some(r => r.state);
export const quickList = () => Array.from({ length: 4 }, (_, i) => {
  const slot = 'quick-' + (i + 1);
  return { slot, state: read(slot) };
});
export const quickAny = () => quickList().some(r => r.state);

export function exportFile(state) {
  const blob = new Blob([JSON.stringify(Object.assign({}, state, { v: VERSION }), null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'fengshen-save-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
