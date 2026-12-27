import {draw94,showJob94} from './community94.js';
import { professionalName } from './rank84.js';
import { matchPanel, mountMatches, filterGuest } from './match84.js';
import { byId, button, chip, esc } from '../core/dom.js';
import { avatar } from '../core/avatar.js';
import { notify } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { sections } from '../shared/routes.js';
import { directoryHTML, loadDirectory, searchDirectory } from '../shared/directory.js';
import { content } from '../shared/content.js';
import { store, resetLocal } from './store.js';
import { icon } from './icons.js';
import { picture } from './profile.js';
import { chat } from './chat.js';
import { memberFeed, paintPosts, reloadPosts, searchPosts } from './posts.js';
import { jobAlertCount, redrawJobs, sentCount, syncJobs } from './jobs.js';

const names = {
  feed: 'الرئيسية', saved: 'محفوظاتي', discover: 'مختارات Elixir', invest: 'الاستثمار', library: 'المكتبة العلمية',
  people: 'الأعضاء', orgs: 'المؤسسات', jobs: 'الوظائف والورديات', groups: 'المجموعات', research: 'الأبحاث',
  courses: 'الدورات والفعاليات', messages: 'الرسائل', ads: 'الإعلانات', dashboard: 'بياناتي المحلية',
};
const shortNames = { jobs: 'الوظائف', discover: 'مختارات', library: 'المكتبة', courses: 'الدورات', dashboard: 'بياناتي' };
const menuGroups = [
  ['المجتمع', ['feed', 'people', 'groups', 'messages']],
  ['الفرص والأعمال', ['jobs', 'invest', 'orgs', 'ads']],
  ['التعلّم والمعرفة', ['discover', 'library', 'research', 'courses']],
  ['مساحتي', ['saved', 'dashboard']],
];
const contentSections = ['feed', 'saved', 'jobs', 'orgs', 'courses', 'research', 'discover', 'invest', 'library'];
const phone = matchMedia('(max-width:760px)');

let unreadMessages = 0;

/** أقسام تعرض منشورات الأعضاء. */
export const showsPosts = tab => tab === 'saved' || Object.hasOwn(sections, tab);

export function setUnread(total) {
  unreadMessages = total;
  drawAlerts();
}

/** عدّادات التنبيه في الشريط العلوي وفي التنقل. */
export function drawAlerts() {
  draw94(unreadMessages);
  const badge = document.querySelector('#nav .badge');
  if (badge) {
    badge.hidden = !unreadMessages;
    badge.textContent = unreadMessages > 99 ? '99+' : String(unreadMessages || '');
    badge.closest('button').setAttribute('aria-label', 'الرسائل' + (unreadMessages ? '، غير المقروءة ' + unreadMessages : ''));
  }
  const jobs = store.member ? jobAlertCount() : 0;
  const messages = store.member && store.tab !== 'messages' ? unreadMessages : 0;
  byId('jobAlert').hidden = !jobs;
  byId('jobAlert').textContent = 'إشعارات التوظيف · ' + jobs;
  byId('messageAlert').hidden = !messages;
  byId('messageAlert').textContent = 'الرسائل غير المقروءة · ' + messages;
  byId('alerts').hidden = !jobs && !messages;
  const sent = byId('sentCount');
  if (sent) sent.textContent = sentCount();
}

function drawNav() {
  const nav = byId('nav');
  const { tab } = store;
  const layout = tab + '-' + phone.matches;
  if (nav.dataset.layout === layout) return;
  const pins = phone.matches ? ['feed', 'jobs', 'discover', 'messages'] : ['feed', 'discover', 'jobs', 'invest', 'library', 'saved', 'messages'];
  if (!pins.includes(tab)) pins[pins.length - 2] = tab;
  const item = (key, pinned) => {
    const label = (pinned && phone.matches && shortNames[key]) || names[key];
    const mark = key === 'messages' && pinned ? '<i class="badge" dir="ltr" hidden aria-hidden="true"></i>' : '';
    return `<button type="button" aria-label="${names[key]}" ${tab === key ? 'class="active" aria-current="page"' : ''} data-click="section" data-arg="${key}"><span class="nav-icon">${icon(key)}${mark}</span><span>${label}</span></button>`;
  };
  nav.innerHTML = pins.map(key => item(key, true)).join('') +
    `<details id="allSections"><summary aria-label="كل الأقسام"><span class="nav-icon">${icon('all')}</span><span>${phone.matches ? 'الأقسام' : 'كل الأقسام'}</span></summary>
    <div class="sections">${menuGroups.map(([label, keys]) => `<div><b>${label}</b>${keys.map(key => item(key, false)).join('')}</div>`).join('')}</div></details>`;
  nav.dataset.layout = layout;
}

function drawSides() {
  const { member, data } = store;
  const { profile } = data;
  byId('left').innerHTML = !member ? '' : `<section class="side-block"><div class="person"><div class="avatar">${avatar(picture, profile.name)}</div><div class="person-text"><b>${esc(professionalName(member.user_metadata,profile.name))}</b><div class="muted">${esc([profile.role, profile.city].filter(Boolean).join(' · '))}</div></div></div>
    ${profile.bio ? `<p class="muted clamp">${esc(profile.bio)}</p>` : ''}${chip('غير موثق — تجريبي')}
    <dl class="facts"><div><dt>اتصالاتي</dt><dd>${data.connections.length}</dd></div><div><dt>طلباتي</dt><dd id="sentCount">${sentCount()}</dd></div></dl>
    ${button('تعديل ملفي', 'openProfile', { cls: 'alt wide' })}</section>
    <section class="side-block"><h3>الخصوصية</h3><p class="muted">ملفك: ${profile.privacy === 'private' ? 'خاص' : 'للأعضاء'}</p><p class="muted">إخفاء ملفك من الدليل لا يخفي اسمك في المنشورات المعتمدة.</p></section>`;
  byId('right').innerHTML = `<section class="side-block"><h3>مجتمع مهني مسؤول</h3><p class="muted">المعلومات العلمية للنقاش وليست وصفات علاجية. لا تنشر بيانات المرضى.</p></section>
    <section class="side-block"><h3>إعلانات مهنية</h3><p class="muted">الإعلانات الدوائية تتطلب مراجعة قانونية وتنظيمية قبل النشر.</p>${button('استعراض القسم', 'section', { arg: 'ads' })}</section>
    <section class="side-block"><h3>عن التجربة</h3><p class="muted">تُحفظ الرسائل بين الأعضاء على الخادم. يُحفظ الملف المهني في حسابك.</p></section>`;
  byId('columns').classList.toggle('guest', !member);
}

const external = () => `<div id="externalContent">${content.page()}</div>`;

function sectionHTML() {
  const { tab, member } = store;
  if (!member) {
    if (['feed','jobs','discover'].includes(tab)) return '<div id="publicOffers"></div>';
    return `<section class="card"><h2>مرحباً بك في Elixir</h2><p>سجّل الدخول لعرض الأعضاء والمنشورات وتقديم طلبات النشر.</p>${button('الدخول إلى حسابي', 'openLogin', { cls: '' })}</section>`;
  }
  if (tab === 'saved') {
    return `<section class="section-head"><div class="between"><h2>محفوظاتي</h2>${button('تحديث الكل', 'refreshCommunity')}</div><p class="muted">تظهر هنا المواد المحفوظة المتاحة لحسابك. تختفي المواد المؤرشفة والمنتهية.</p></section><h2>فرص الأعضاء</h2><div id="items"></div>${external()}`;
  }
  if (tab === 'people') return directoryHTML();
  if (tab === 'messages') return chat.page();
  if (tab === 'dashboard') return dashboard();
  if (['discover', 'invest', 'library'].includes(tab)) return external();
  return memberFeed();
}

export function render() {
  const { tab, member } = store;
  drawNav();
  drawSides();
  byId('profileButton').hidden = byId('greeting').hidden = !member;
  if (!member) byId('accountMenu').open = false;
  byId('main').innerHTML = (member && ['feed','jobs'].includes(tab) ? matchPanel() : '') + sectionHTML();
  mountMatches();
  if (member && tab === 'messages') chat.refresh();
  if (member && showsPosts(tab)) paintPosts();
  drawAlerts();
}

export function go(tab) {
  if (store.tab !== tab) byId('search').value = '';
  store.tab = tab;
  if (store.member && contentSections.includes(tab)) content.route(tab);
  render();
  window.scrollTo(0, 0);
  if (!store.member) return;
  if (tab === 'people') loadDirectory();
  if (showsPosts(tab)) reloadPosts();
  if (tab === 'jobs' || tab === 'saved') syncJobs();
}

/** يحدّث القسم المعروض. دون force لا يُطلب إلا ما مضى على جلبه وقت. */
export function refreshCommunity({ force = false } = {}) {
  if (!store.member) return;
  if (byId('externalContent')) content.refresh(force);
  if (store.tab === 'saved' || store.tab === 'jobs') syncJobs({ force });
  if (showsPosts(store.tab)) reloadPosts({ force });
}

/** البحث: المنشورات والأعضاء في الخادم، وبقية المحتوى على الجهاز. */
function search() {
  const { tab, member } = store;
  if (!member) return filterGuest();
  if (tab === 'messages') return chat.search();
  if (tab === 'people') return searchDirectory();
  if (byId('externalContent')) content.repaint();
  if (byId('jobPanel')) redrawJobs();
  if (byId('items')) searchPosts();
}

function openSection({ node, arg }) {
  const fromKeyboard = node.matches(':focus-visible');
  byId('allSections').open = false;
  if (arg === 'messages' && store.member) chat.back();
  else go(arg);
  if (fromKeyboard) document.querySelector('#nav > button[aria-current]')?.focus({ preventScroll: true });
}

function oldLocalContent() {
  const entries = ['posts', 'jobs', 'research', 'orgs'].flatMap(key =>
    store.data[key].map(item => [item.title || item.name || item.author || 'مسودة', item.body || item.desc || item.abstract || '']));
  if (!entries.length) return '';
  return `<section class="card"><h2>محتوى محلي سابق</h2><p>يمكنك نسخ النص وإرساله إلى القسم المناسب. لم يُنشر تلقائياً.</p>${entries.map(([title, text]) => `<p><b>${esc(title)}</b></p><p>${esc(text)}</p>`).join('')}</section>`;
}

function dashboard() {
  const { data } = store;
  const totals = [['محفوظات الجهاز القديمة', data.savedJobs], ['مجموعات مختارة', data.joinedGroups], ['تقديمات تجريبية لم تُرسل', data.applications], ['الاتصالات', data.connections]];
  return oldLocalContent() + `<section class="card"><h2>لوحة بيانات النسخة المحلية</h2><dl class="facts">${totals.map(([label, list]) => `<div><dt>${label}</dt><dd>${list.length}</dd></div>`).join('')}</dl></section>
    <section class="card"><h2>نقل البيانات لاحقًا</h2><p class="muted">يمكن تصدير البيانات بصيغة JSON تمهيدًا لبناء استيراد آمن إلى قاعدة بيانات مستقلة. لا توجد مزامنة بين الأجهزة.</p>
    <div class="row">${button('تصدير JSON', 'exportData', { cls: '' })}${button('إعادة ضبط البيانات المحلية', 'resetData', { cls: 'alt' })}</div></section>
    <section class="card"><h3>ما لم يُنفذ بعد</h3><p class="muted">التحقق الحقيقي من الشهادات، الدفع، ورفع الملفات.</p></section>`;
}

export function download(name, parts, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(parts, { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

/** إغلاق القوائم المنسدلة عند النقر خارجها أو بمفتاح Escape. */
function foldMenus(event) {
  for (const id of ['accountMenu', 'allSections']) {
    const menu = byId(id);
    if (!menu?.open) continue;
    if (event.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    } else if (!menu.contains(event.target) || (event.type === 'click' && event.target.closest('button'))) {
      menu.open = false;
    }
  }
}

export function setupShell() {
  document.addEventListener('click', foldMenus);
  document.addEventListener('focusin', foldMenus);
  document.addEventListener('keydown', event => event.key === 'Escape' && foldMenus(event));
  phone.addEventListener('change', render);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshCommunity();
  });
  window.addEventListener('hashchange', () => openSharedItem());
}

/** يفتح مادة وصل رابطها على شكل ‎#item=. يعيد true عند النجاح. */
export function openSharedItem() {
  const job=new URLSearchParams(location.hash.slice(1)).get('job');
  byId('shared94').innerHTML='';
  if(job){showJob94(job);return false;}
  if(!store.member){filterGuest();return false;}
  const id = new URLSearchParams(location.hash.slice(1)).get('item');
  if (!store.member || !id || !/^[a-f0-9-]{36}$/.test(id)) return false;
  history.replaceState(null, '', location.pathname);
  byId('search').value = '';
  content.focus(id);
  go('discover');
  return true;
}

actions('click', {
  section: openSection,
  refreshCommunity: () => refreshCommunity({ force: true }),
  openLogin: () => byId('mail').focus(),
  openPolicy: () => {
    byId('policy').open = true;
    byId('policy').scrollIntoView();
  },
  closePolicy: () => {
    byId('policy').open = false;
    byId('account').scrollIntoView({ block: 'center' });
  },
  exportData: () => download('elixir-demo-data.json', [JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data: store.data }, null, 2)], 'application/json'),
  resetData: () => {
    if (!confirm('إعادة ضبط بيانات المتصفح؟ لن تتغير منشورات الخادم.')) return;
    resetLocal();
    render();
    notify('أُعيد ضبط البيانات المحلية.');
  },
});
actions('input', { search });
