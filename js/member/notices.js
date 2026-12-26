import { add, byId } from '../core/dom.js';
import { store } from './store.js';
import { api, onLeave } from './session.js';

let serial = 0;
let shownAt = 0;
const every = 3600000;

/** تنبيه بالمواد المنتهية التي سيُحذف أصلها قريباً. */
export async function showNotices() {
  const box = byId('archiveNotice');
  if (store.member && (document.hidden || Date.now() - shownAt < every)) return;
  const current = ++serial;
  box.hidden = true;
  if (!store.member) return;
  shownAt = Date.now();
  try {
    const rows = await api('/rest/v1/rpc/elixir_notices75', 'POST', {});
    if (current !== serial || !rows.length) return;
    box.textContent = 'تنبيه قبل حذف النسخة الأصلية من المواد المنتهية التالية بعد التحقق من الأرشيف. احتفظ برابط المصدر إن احتجت إليه.';
    const list = add(box, 'ul');
    for (const row of rows) add(list, 'li', row.title + ' — ابتداءً من ' + row.earliest);
  } catch {
    if (current !== serial || !store.member) return;
    box.textContent = 'تعذّر تحميل مواعيد الحذف. أعد فتح الصفحة للمحاولة مجدداً.';
  }
  box.hidden = false;
}

export function setupNotices() {
  document.addEventListener('visibilitychange', showNotices);
  setInterval(showNotices, every);
  onLeave(() => { shownAt = 0; });
}
