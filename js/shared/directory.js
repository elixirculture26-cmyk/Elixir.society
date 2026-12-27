import { host } from '../core/host.js';
import { byId, button, esc, isId } from '../core/dom.js';
import { avatar } from '../core/avatar.js';
import { actions } from '../core/actions.js';

const photoBatch = 20;
const typingPause = 350;

export let members = [];
let total = 0;
let query = '';
let state = 'idle';
let serial = 0;
let typing;
/** صور جُلبت في هذه الجلسة، فلا تُطلب مرتين. */
const photos = new Map();

export function resetDirectory() {
  serial++;
  clearTimeout(typing);
  members = [];
  photos.clear();
  total = 0;
  query = '';
  state = 'idle';
}

const typed = () => (byId(host.admin ? 'adminSearch' : 'search')?.value || '').trim();
const photoOf = member => (member.is_me ? host.ownPicture?.() : photos.get(member.contact)) || '';

function card(member) {
  const { admin } = host;
  const contact = !admin && !member.is_me && !member.hidden && isId(member.contact) ? button('مراسلة', 'chatStart', { arg: member.contact, cls: 'mini' }) : '';
  const edit = member.is_me && !admin ? button('تعديل ملفي', 'openProfile') : '';
  return `<article class="card person"><div class="avatar" data-photo="${esc(member.contact || '')}">${avatar(photoOf(member), member.display_name)}</div>
    <div class="person-text"><b>${esc(member.display_name)}</b>${member.is_me ? ' <span class="pill">أنت</span>' : ''}${member.hidden ? ' <span class="pill">خاص</span>' : ''}
    <div class="muted">${esc([member.profession, member.city].filter(Boolean).join(' · '))}</div></div>${!admin&&member.badges94?'<small>'+esc(member.badges94)+'</small>':''}${contact?button('تواصل مهني','hub94',{arg:'connect',extra:member.contact}):''}${contact}${edit}</article>`;
}

export function directoryHTML() {
  const { admin } = host;
  const busy = state === 'loading' || state === 'idle';
  const head = `<section class="section-head"><div class="between"><h2>${admin ? 'حسابات مؤكدة ونشطة' : 'دليل الأعضاء'}${state === 'ready' ? ' · ' + total : ''}</h2>${button('تحديث القائمة', 'loadDirectory', { attrs: busy ? 'disabled' : '' })}</div>
    <p class="muted">تأكيد البريد لا يعني توثيق المؤهل المهني. ${admin ? 'تُحجب تفاصيل الملفات الخاصة.' : 'تظهر الملفات المتاحة للأعضاء وملفك الشخصي.'}</p></section>`;
  if (state === 'error') {
    return head + `<div class="notice warning" role="alert">تعذّر تحميل الدليل. تحقق من اتصالك ثم حدّث القائمة.${admin ? ' تأكد من تنفيذ Elixir-Scale-83.sql.' : ''}</div>`;
  }
  if (busy && !members.length) return head + '<p role="status">جارٍ جلب الأعضاء…</p>';
  const more = members.length < total ? button(busy ? 'جارٍ التحميل…' : `عرض المزيد · بقي ${total - members.length}`, 'moreMembers', { cls: 'alt wide', attrs: busy ? 'disabled' : '' }) : '';
  return head + (members.map(card).join('') || `<p class="card empty">${query ? 'لم نجد اسماً أو اختصاصاً أو مدينة تطابق بحثك.' : 'لا توجد حسابات ظاهرة حالياً.'}</p>`) + more;
}

function draw() {
  if (host.admin) byId('adminDirectory').innerHTML = directoryHTML();
  else if (host.section() === 'people' && host.signedIn()) byId('main').innerHTML = directoryHTML();
}

/** يجلب صور المعروضين فقط، ثم يضعها في أماكنها دون إعادة رسم القائمة. */
async function loadPhotos(rows, current) {
  const ids = rows.filter(row => row.pictured && isId(row.contact) && !photos.has(row.contact)).map(row => row.contact);
  for (let i = 0; i < ids.length; i += photoBatch) {
    const found = await host.api('/rest/v1/rpc/elixir_photos83', 'POST', { ids: ids.slice(i, i + photoBatch) });
    if (current !== serial) return;
    for (const [id, photo] of Object.entries(found || {})) photos.set(id, photo);
  }
  for (const slot of document.querySelectorAll('.avatar[data-photo]')) {
    const photo = photos.get(slot.dataset.photo);
    if (photo && !slot.querySelector('img')) slot.innerHTML = avatar(photo, '');
  }
}

/** يجلب أول دفعة من الدليل حسب البحث الحالي، أو الدفعة التالية عند more. */
export async function loadDirectory({ more = false } = {}) {
  if (!host.signedIn()) return;
  const current = ++serial;
  clearTimeout(typing);
  if (!more) {
    query = typed();
    members = [];
  }
  state = 'loading';
  draw();
  try {
    const page = await host.api('/rest/v1/rpc/elixir_directory83', 'POST', { q: query, skip: members.length });
    if (current !== serial) return;
    if (!Array.isArray(page?.rows)) throw new Error('directory');
    if(!host.admin){
      const ids=page.rows.map(x=>x.contact).filter(isId);
      const badges=ids.length?await host.api('/rest/v1/rpc/elixir_community94','POST',{op:'badges',args:{ids}}).catch(()=>[]):[];
      if(current!==serial)return;
      for(const row of page.rows)row.badges94=badges.filter(x=>x.id===row.contact).map(x=>({identity:'✓ الهوية',degree:'✓ الشهادة',founder:'★ عضو مؤسس'})[x.kind]).join(' · ');
      page.rows.sort((a,b)=>Number(b.is_me)-Number(a.is_me)||Number(b.badges94.includes('★'))-Number(a.badges94.includes('★')));
    }
    members = [...members, ...page.rows];
    total = Number(page.total) || 0;
    state = 'ready';
    draw();
    await loadPhotos(page.rows, current).catch(() => {});
  } catch (error) {
    if (current !== serial) return;
    members = [];
    state = 'error';
    if (error.status === 401) host.onExpired();
    draw();
  }
}

/** ينتظر توقف الكتابة ثم يبحث في الخادم. */
export function searchDirectory() {
  clearTimeout(typing);
  typing = setTimeout(() => {
    if (typed() !== query) loadDirectory();
  }, typingPause);
}

actions('click', { loadDirectory: () => loadDirectory(), moreMembers: () => loadDirectory({ more: true }) });
actions('input', { drawDirectory: searchDirectory });
