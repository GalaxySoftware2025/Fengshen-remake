// The title's 更新日誌 and the game's version [the user's call, 2026-11-22]. update-log.md at the repo's root, written by
// hand, newest first; its top heading names the version ("## 2026/11/10 游戏版本 v1.0.1 更新日志"), which the title's
// foot shows as 遊戲版本 v1.0.1. The apps carry the file (tools/win/game.mjs FILES). Read as bytes and decoded here: the
// Windows app serves a .md as application/octet-stream. A build without the file shows neither. tools/qa/updatelog.js
let log = null;
export const readLog = () => log || (log = fetch('update-log.md', { cache: 'no-cache' })
  .then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => new TextDecoder('utf-8').decode(b)).catch(() => null));
export const versionOf = md => { const top = (md || '').split('\n').find(l => /^##?\s/.test(l)); const m = top && top.match(/v\d+(?:\.\d+)*/); return m ? m[0] : null; };
// the file as the box shows it: a heading per "#" line, a list per run of "1." / "-" lines, a paragraph per other line
export function render(md, box) {
  box.textContent = ''; let list = null;
  for (const raw of md.split('\n')) {
    const l = raw.trim(); if (!l) { list = null; continue; }
    const h = l.match(/^#+\s*(.*)$/), li = l.match(/^(\d+[.)、]\s*|[-*]\s+)(.*)$/);
    if (li) {
      const tag = /\d/.test(li[1]) ? 'OL' : 'UL';
      if (!list || list.tagName !== tag) { list = document.createElement(tag); box.append(list); }
      const e = document.createElement('li'); e.textContent = li[2]; list.append(e); continue;
    }
    list = null; const e = document.createElement(h ? 'h4' : 'p'); e.textContent = h ? h[1] : l; box.append(e);
  }
}
