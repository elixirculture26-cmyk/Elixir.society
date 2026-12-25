import { byId, button, chip, esc } from '../core/dom.js';
import { closeModal, notify, openModal } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { period, progressOf, trail } from '../shared/time.js';
import { store } from './store.js';
import { api, version } from './session.js';
import { clearFilter, paintPosts, posts, reloadPosts } from './posts.js';
import { drawAgenda, overlaps, resetAgenda, slotFor } from './agenda.js';
import { drawAlerts, go, render } from './shell.js';
import { openProfile } from './profile.js';

export let jobState = null;
export let jobView = 'browse';
export let jobIssue = '';
let serial = 0;
let locked = false;

export const jobRpc = (op, args = {}) => api('/rest/v1/rpc/elixir_jobs_v6', 'POST', { op, args });
export const searchText = () => byId('search').value.trim().toLowerCase();
export const jobAlertCount = () => jobState?.requests.filter(request => request.unread).length || 0;
export const sentCount = () => (jobState ? String(jobState.requests.filter(request => !request.incoming).length) : '—');

export function resetJobs() {
  resetAgenda();
  serial++;
  jobState = null;
  jobIssue = '';
  jobView = 'browse';
  locked = false;
}

const toWestern = text => text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));

/** يعيد الرقم بصيغته الدولية، أو نصاً فارغاً إذا كان غير صحيح. */
export function parsePhone(value) {
  let phone = toWestern(String(value || '')).replace(/[\s()-]/g, '').replace(/^00/, '+');
  if (/^09\d{8}$/.test(phone)) phone = '+963' + phone.slice(1);
  if (/^9639\d{8}$/.test(phone)) phone = '+' + phone;
  if (phone.startsWith('+963') && !/^\+9639\d{8}$/.test(phone)) return '';
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : '';
}

export const phoneField = (id, value = '', action = '') =>
  `<label>واتساب للتواصل (إلزامي)<input type="tel" dir="ltr" id="${id}" maxlength="24" required placeholder="09XXXXXXXX  /  +9639XXXXXXXX" value="${esc(value)}" ${action ? `data-input="${action}"` : ''}></label>
  <p class="muted">رقم سوري أو دولي مع رمز البلد. لا تضع الرقم في النص. بإرسال الطلب توافق على تبادل الرقمين فقط بعد قبول التواصل.</p>`;

export function switchJobs(view) {
  jobView = view;
  byId('search').value = '';
  clearFilter('jobs');
  if (store.tab !== 'jobs') return go('jobs');
  render();
  syncJobs();
  if (['agenda', 'saved', 'browse'].includes(view)) reloadPosts();
}

export function jobNav() {
  const requests = jobState?.requests || [];
  const views = [['browse', 'الفرص'], ['agenda', 'المفكرة'], ['saved', 'المحفوظات'], ['sent', 'طلباتي'], ['inbox', 'الطلبات الواردة'], ['alerts', 'الإشعارات']];
  const counts = { alerts: requests.filter(r => r.unread).length, inbox: requests.filter(r => r.incoming && r.unread).length };
  return `<div class="row tabs">${views.map(([view, label]) => button(label + (counts[view] ? ' · ' + counts[view] : ''), 'jobView', { arg: view, cls: 'tab' + (jobView === view ? ' active' : ''), attrs: `aria-pressed="${jobView === view}"` })).join('')}</div>
    ${jobIssue ? `<p role="status" class="notice warning">${esc(jobIssue)}</p>` : ''}`;
}

function requestButtons(request, slot) {
  const control = (op, label, primary) => button(label, 'job', { arg: op, extra: request.id, cls: 'mini' + (primary ? '' : ' alt') });
  const past = slot?.state === 'past';
  let html = '';
  if (request.open && request.stage === 'accepted') {
    if (!request.incoming && slot && !request.confirmed && !past) html += control('confirm', 'تثبيت الموعد', true);
    if (request.incoming && !past) html += control('cancel', 'إلغاء القبول');
  }
  if (request.incoming && request.open && request.stage === 'pending') {
    if (!slot || slot.state === 'free') html += control('accepted', slot ? 'اختيار للتثبيت' : 'قبول التواصل', true);
    html += control('declined', 'اعتذار');
  }
  if (!request.incoming && !past && ['accepted', 'pending'].includes(request.stage)) html += control('withdraw', 'سحب الطلب');
  if (request.unread) html += control('read', 'تحديد كمقروء');
  const phone = request.open && request.stage === 'accepted' && parsePhone(request.phone);
  if (phone) html += `<a class="button mini" target="_blank" rel="noopener noreferrer" href="https://wa.me/${phone.slice(1)}">فتح واتساب</a>`;
  return html;
}

export function jobPanel() {
  if (jobView === 'agenda') return drawAgenda();
  const query = searchText();
  const inView = request => (jobView === 'alerts' ? request.unread : jobView === 'inbox' ? request.incoming : !request.incoming);
  const rows = (jobState?.requests || []).filter(inView)
    .filter(r => !query || [r.title, r.place, r.name, r.note].join(' ').toLowerCase().includes(query));
  const cards = rows.map(request => {
    const slot = slotFor(request.job);
    return `<article class="card"><div class="between">${chip(request.incoming ? 'طلب وارد' : 'طلب أرسلته')}${chip(request.open ? progressOf(request, slot) : 'الفرصة غير متاحة')}</div>
      <h3>${esc(request.title)}</h3><p>${esc(request.place)}</p>${period(slot)}<p><b>${esc(request.name)}</b></p>
      ${request.note ? `<p class="post-body">${esc(request.note)}</p>` : ''}<p class="muted">${trail(request)}</p><div class="row">${requestButtons(request, slot)}</div></article>`;
  }).join('');
  return `<div class="between section-head"><h2>${{ alerts: 'الإشعارات الجديدة', sent: 'طلباتي', inbox: 'طلبات على فرصي' }[jobView]}</h2>${button('تحديث', 'syncJobs')}</div>` +
    (cards || `<section class="card empty">${jobState ? 'لا توجد نتائج حالياً.' : 'جارٍ التحقق من طلباتك…'}</section>`);
}

export function redrawJobs() {
  drawAlerts();
  if (!store.member) return;
  if (store.tab === 'saved') return paintPosts();
  if (store.tab !== 'jobs') return;
  if (byId('jobTabs')) byId('jobTabs').innerHTML = jobNav();
  if (byId('jobPanel')) byId('jobPanel').innerHTML = jobPanel();
  if (byId('items')) paintPosts();
}

const accept = state => {
  if (!Array.isArray(state?.requests)) throw new Error('invalid');
  jobState = state;
  jobIssue = '';
};

export async function syncJobs() {
  if (!store.member || locked) return;
  const current = ++serial;
  const started = version;
  const stale = () => started !== version || current !== serial;
  try {
    const state = await jobRpc('list');
    if (stale()) return;
    accept(state);
  } catch {
    if (stale()) return;
    jobIssue = 'تعذر تحديث التوظيف. تحقق من اتصالك ثم حدّث.';
    jobState = null;
  }
  redrawJobs();
}

/** أزرار التقديم والحفظ على بطاقة فرصة. */
export function jobButtons(id) {
  if (!jobState) return '<small>التقديم غير متاح حتى تحميل بيانات التوظيف.</small>';
  const control = (op, label, primary = true) => button(label, 'job', { arg: op, extra: id, cls: 'mini' + (primary ? '' : ' alt') });
  const slot = slotFor(id);
  const own = jobState.mine.includes(id);
  const active = jobState.active.includes(id);
  const sent = jobState.requests.find(request => !request.incoming && request.job === id);
  if (own) return active ? button('طلباتي الواردة', 'jobView', { arg: 'inbox', cls: 'mini' }) : control('contact', 'إضافة واتساب لتفعيل التقديم');
  const save = jobState.saved.includes(id) ? control('unsave', 'إلغاء الحفظ', false) : control('save', 'حفظ الفرصة', false);
  if (sent) return save + chip(progressOf(sent, slot));
  if (slot && (slot.state !== 'free' || overlaps(slot))) return save + chip({ past: 'بدأ الموعد', held: 'بانتظار التثبيت', booked: 'محجوز' }[slot.state] || 'تعارض مع موعد مثبّت');
  return (active ? control('apply', 'تقديم عبر Elixir') : chip('بانتظار رقم الناشر')) + save;
}

const confirmations = {
  confirm: 'تثبيت الموعد وإغلاق الطلبات الأخرى عليه؟ يمكنك إلغاؤه قبل بدء العمل فقط.',
  cancel: 'إلغاء القبول وإبلاغ الصيدلي؟',
  accepted: 'قبول التواصل وإتاحة رقمي واتساب لكما؟ هذا لا يعني التوظيف النهائي.',
  declined: 'تأكيد الاعتذار عن هذا الطلب؟',
  withdraw: 'سحب الطلب؟ لن تتمكن من التقديم مجدداً على هذه الفرصة.',
};
const doneMessages = {
  confirm: 'ثُبّت الموعد في مفكرتك.', apply: 'وصل طلبك إلى صندوق ناشر الفرصة.', save: 'حُفظت في حسابك ضمن المحفوظات.',
  unsave: 'ألغيت الحفظ.', contact: 'تم تفعيل التقديم.', accepted: 'تم قبول التواصل وإتاحة واتساب للطرفين.',
};

function openContactForm(op, id) {
  const apply = op === 'apply';
  if (apply && !store.member.user_metadata?.display_name) {
    notify('احفظ اسم العرض أولاً.');
    return openProfile();
  }
  const post = posts.find(item => item.id === id);
  if (!post) return;
  openModal(`<form id="contactForm"><h2>${apply ? 'التقديم على فرصة' : 'تفعيل التقديم'}</h2><p><b>${esc(post.body.split('\n').slice(0, 2).join(' · '))}</b></p>${period(slotFor(id))}<p>${esc(post.author)}</p>${phoneField('contactNumber')}
    ${apply ? '<label>نبذة مهنية لصاحب الفرصة (اختياري)<textarea id="jobNote" rows="4" maxlength="600" placeholder="خبرتك وتوقيت تفرغك، دون بيانات اتصال"></textarea></label><p class="muted">سيصل اسم العرض والنبذة إلى ناشر الفرصة. يظهر اسمك وحالة الطلب وتوقيته للإدارة. يمكنك التقديم مرة واحدة.</p>' : ''}
    <p id="jobError" class="error" role="alert"></p><div class="form-actions"><button>${apply ? 'إرسال الطلب' : 'حفظ الرقم'}</button>${button('إلغاء', 'closeModal', { cls: 'alt' })}</div></form>`);
  byId('contactForm').onsubmit = event => {
    event.preventDefault();
    const phone = parsePhone(byId('contactNumber').value);
    if (!phone) return void (byId('jobError').textContent = 'أدخل رقماً صحيحاً مثل 09 متبوعاً بثمانية أرقام، أو رقماً دولياً.');
    mutate(op, { job: id, phone, note: byId('jobNote')?.value.trim() || '' }, true);
  };
}

function runJob({ arg: op, extra: id }) {
  if (locked || !store.member) return;
  if (op === 'apply' || op === 'contact') return openContactForm(op, id);
  if (confirmations[op] && !confirm(confirmations[op])) return;
  mutate(op, op === 'save' || op === 'unsave' ? { job: id } : { application: id });
}

async function mutate(op, args, fromDialog = false) {
  if (locked || !store.member) return;
  locked = true;
  serial++;
  const started = version;
  try {
    const state = await jobRpc(op, args);
    if (started !== version) return;
    accept(state);
    if (fromDialog) closeModal();
    redrawJobs();
    notify(doneMessages[op] || 'تم تحديث الطلب.');
  } catch (error) {
    if (started !== version) return;
    const text = error.reason === '23P01' ? 'يتعارض هذا الموعد مع حجز مثبّت لك.' : error.reason === '23505' ? 'سبق التقديم على هذه الفرصة.' : 'تعذّر تأكيد العملية. حدّث القائمة وتأكد من حالة الفرصة والاتصال.';
    if (fromDialog && byId('jobError')) byId('jobError').textContent = text;
    else notify(text);
  } finally {
    if (started === version) locked = false;
  }
}

export function setupJobs() {
  setInterval(() => {
    if (!document.hidden) syncJobs();
  }, 60000);
  window.addEventListener('focus', () => syncJobs());
}

actions('click', { job: runJob, syncJobs, jobView: ({ arg }) => switchJobs(arg) });
