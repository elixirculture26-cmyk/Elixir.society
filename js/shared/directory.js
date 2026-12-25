import { host } from '../core/host.js';
import { byId, button, esc, isId } from '../core/dom.js';
import { avatar } from '../core/avatar.js';
import { actions } from '../core/actions.js';

export let members = [];
let state = 'idle';
let serial = 0;

export function resetDirectory() {
  serial++;
  members = [];
  state = 'idle';
}

function card(member) {
  const { admin } = host;
  const contact = !admin && !member.is_me && !member.hidden && isId(member.contact) ? button('مراسلة', 'chatStart', { arg: member.contact, cls: 'mini' }) : '';
  const edit = member.is_me && !admin ? button('تعديل ملفي', 'openProfile') : '';
  return `<article class="card person"><div class="avatar">${avatar(member.photo, member.display_name)}</div>
    <div class="person-text"><b>${esc(member.display_name)}</b>${member.is_me ? ' <span class="pill">أنت</span>' : ''}${member.hidden ? ' <span class="pill">خاص</span>' : ''}
    <div class="muted">${esc([member.profession, member.city].filter(Boolean).join(' · '))}</div></div>${contact}${edit}</article>`;
}

export function directoryHTML() {
  const { admin } = host;
  const query = (byId(admin ? 'adminSearch' : 'search')?.value || '').trim().toLowerCase();
  const rows = members.filter(m => [m.display_name, m.profession, m.city].join(' ').toLowerCase().includes(query));
  const count = state === 'ready' ? ' · ' + rows.length + (query ? ' من ' + members.length : '') : '';
  const head = `<section class="section-head"><div class="between"><h2>${admin ? 'حسابات مؤكدة ونشطة' : 'دليل الأعضاء'}${count}</h2>${button('تحديث القائمة', 'loadDirectory', { attrs: state === 'loading' ? 'disabled' : '' })}</div>
    <p class="muted">تأكيد البريد لا يعني توثيق المؤهل المهني. ${admin ? 'تُحجب تفاصيل الملفات الخاصة.' : 'تظهر الملفات المتاحة للأعضاء وملفك الشخصي.'}</p></section>`;
  if (state === 'loading' || state === 'idle') return head + '<p role="status">جارٍ جلب الأعضاء…</p>';
  if (state === 'error') {
    return head + `<div class="notice warning" role="alert">تعذّر تحميل الدليل. تحقق من اتصالك ثم حدّث القائمة.${admin ? ' تأكد من تنفيذ Elixir-Members.sql.' : ''}</div>`;
  }
  return head + (rows.map(card).join('') || `<p class="card empty">${query ? 'لم نجد اسماً أو اختصاصاً أو مدينة تطابق بحثك.' : 'لا توجد حسابات ظاهرة حالياً.'}</p>`);
}

function draw() {
  if (host.admin) byId('adminDirectory').innerHTML = directoryHTML();
  else if (host.section() === 'people' && host.signedIn()) byId('main').innerHTML = directoryHTML();
}

export async function loadDirectory() {
  if (!host.signedIn()) return;
  const current = ++serial;
  state = 'loading';
  draw();
  try {
    const rows = [];
    for (;;) {
      const page = await host.api(`/rest/v1/rpc/elixir_members_v3${host.admin ? '' : '_chat757'}?limit=100&offset=${rows.length}`, 'POST', {});
      if (current !== serial) return;
      if (!Array.isArray(page)) throw new Error('directory');
      rows.push(...page);
      if (page.length < 100) break;
    }
    members = rows;
    state = 'ready';
  } catch (error) {
    if (current !== serial) return;
    members = [];
    state = 'error';
    if (error.status === 401) host.onExpired();
  }
  draw();
}

actions('click', { loadDirectory });
actions('input', { drawDirectory: draw });
