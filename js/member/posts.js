import {observe94,share94} from './community94.js';
import { fields,readTerms,problem as termsProblem,summary } from '../shared/terms86.js';
import { byId, button, chip, dateTime, esc, isId } from '../core/dom.js';
import { notify } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { postStatus, routeOf, sections } from '../shared/routes.js';
import { parsePhone } from '../shared/phone.js';
import { period } from '../shared/time.js';
import { content } from '../shared/content.js';
import { store, saveLocal } from './store.js';
import { api, version } from './session.js';
import { message, reason } from './messages.js';
import { icon } from './icons.js';
import { render } from './shell.js';
import { openProfile } from './profile.js';
import { jobButtons, jobIssue, jobNav, jobPanel, jobState, jobView, phoneField, redrawJobs, syncJobs } from './jobs.js';
import { slotFor, timeEditor, validateTimes } from './agenda.js';

const extraFields = {
  jobs: ['عنوان الفرصة', 'المؤسسة', 'المحافظة'],
  research: ['عنوان البحث', 'الباحث', 'المجال'],
  orgs: ['اسم المؤسسة', 'المحافظة'],
  courses: ['عنوان الفعالية', 'الجهة المنظمة', 'الموعد'],
  ads: ['عنوان الإعلان', 'الجهة المعلنة'],
};
const withExternal = ['feed', 'jobs', 'research', 'courses', 'orgs'];
const personalJobViews = ['agenda', 'alerts', 'sent', 'inbox'];
const columns = 'id,author,body,status,created_at,route_code';
const pageSize = 30;
const idBatch = 50;
const freshFor = 60000;
const typingPause = 350;

/** كل منشور وصل في هذه الجلسة، حسب معرّفه. */
const known = new Map();
/** معرّفات طُلبت مباشرة، فلا يُعاد طلب ما لم يعد متاحاً. */
const asked = new Set();
/** قائمة لكل قسم وتصفية وبحث: { ids, more, at }. */
const lists = new Map();
let typing;
let forms = {};
let filters = {};
let problem = '';
let sending = false;
let revision = 0;

export function resetPosts() {
  revision++;
  clearTimeout(typing);
  forgetPosts();
  forms = {};
  filters = {};
  problem = '';
  sending = false;
}

function forgetPosts() {
  known.clear();
  asked.clear();
  lists.clear();
}

export const findPost = id => known.get(id);

/** مسودة نموذج النشر لكل قسم، تبقى محفوظة أثناء التنقل. */
export const formFor = section => (forms[section] ??= { route_code: Object.keys(sections[section][1])[0], body: '', fields: [], phone: '', slots: [], info: '', open: false });
export const clearFilter = section => { filters[section] = 'all'; };

const filterOf = section => filters[section] || 'all';
/** هل تظهر مادة خارجية من هذا النوع ضمن تصفية الصفحة الرئيسية الحالية؟ */
export const feedAcceptsExternal = kind => {
  const filter = filterOf('feed');
  return filter === 'all' || (filter === 'general' && ['news', 'org'].includes(kind)) || (filter === 'science' && ['science', 'research'].includes(kind));
};

const postInfo = text => (byId('postInfo') ? void (byId('postInfo').textContent = text) : message(text));

function postForm(tab) {
  const [name, kinds] = sections[tab];
  const form = formFor(tab);
  const options = Object.entries(kinds).map(([code, label]) => `<option value="${code}" ${form.route_code === code ? 'selected' : ''}>${label}</option>`).join('');
  const extras = (extraFields[tab] || []).map((label, i) => `<label>${label}<input maxlength="120" data-input="postField" data-arg="${i}" value="${esc(form.fields[i] || '')}"></label>`).join('');
  const joined = store.data.joinedGroups.includes(form.route_code);
  return `<div class="post-form">
    <div class="between"><span class="muted">تنشر باسم <b>${esc(store.data.profile.name)}</b></span>${button('تعديل', 'openProfile')}</div>
    ${tab === 'ads' ? '<p class="notice">للإعلانات المهنية والمؤسسية فقط. لا تُرسل ترويجاً دوائياً أو بيانات مرضى.</p>' : ''}
    ${tab === 'groups' ? button(joined ? '✓ ضمن مجموعاتي المحلية' : 'إضافة المجموعة إلى قائمتي المحلية', 'joinGroup', { arg: form.route_code }) : ''}
    <label>${tab === 'groups' ? 'اختر المجموعة' : 'نوع الطلب'}<select data-change="postKind">${options}</select></label>
    <p class="destination">وجهة النشر · ${routeOf(form.route_code).text}</p>
    ${extras}${tab === 'jobs' ? phoneField('jobPhone', form.phone, 'postPhone')  + '<div data-input="postTerms">'+fields('jb',form.criteria,'post')+'</div>' + timeEditor(form) : ''}
    <label>التفاصيل<textarea id="newPost" maxlength="3000" rows="5" data-input="postBody" placeholder="اكتب تفاصيل الطلب دون معلومات حساسة…">${esc(form.body)}</textarea></label>
    <div class="form-actions"><button type="button" id="sendShared" data-click="submitPost" ${sending ? 'disabled' : ''}>إرسال للمراجعة</button></div>
    <p id="postInfo" role="status">${esc(form.info || problem)}</p>
    <p class="muted">يظهر الطلب في هذا القسم للأعضاء بعد اعتماد الإدارة.</p></div>`;
}

export function memberFeed() {
  const { tab } = store;
  const jobTop = tab === 'jobs' ? `<div id="jobTabs">${jobNav()}</div>` : '';
  if (tab === 'jobs' && personalJobViews.includes(jobView)) return jobTop + `<div id="jobPanel">${jobPanel()}</div>`;
  const external = `<div id="externalContent">${withExternal.includes(tab) ? content.page() : ''}</div>`;
  if (tab === 'jobs' && jobView === 'saved') return jobTop + external + '<h2>الفرص المحفوظة</h2><div id="items"></div>';
  const [name, kinds] = sections[tab];
  const form = formFor(tab);
  const active = filterOf(tab);
  const filterButtons = Object.entries({ all: 'الكل', ...kinds })
    .map(([code, label]) => button(label, 'filterPosts', { arg: code, cls: 'mini' + (active === code ? '' : ' alt'), attrs: `aria-pressed="${active === code}"` })).join('');
  return `${jobTop}<div class="compose-bar"><details class="compose" data-toggle="compose" ${form.open ? 'open' : ''}><summary>＋ إضافة منشور في ${name}</summary>${postForm(tab)}</details>
    <button type="button" class="refresh alt" data-click="refreshCommunity">${icon('refresh')}<span>تحديث</span></button></div>
    <h2>${tab === 'feed' ? 'آخر المنشورات' : 'منشورات الأعضاء · ' + name}</h2><div class="row filters">${tab==='feed'?button('منشوراتي','hub94',{arg:'mine',cls:'mini'}):''}${filterButtons}</div><div id="items"></div>${withExternal.includes(tab) ? external : ''}`;
}

const searchTerm = () => byId('search').value.trim().toLowerCase();
/** أقسام المحفوظات والمفكرة تعرض منشورات بمعرّفاتها، وبقية الأقسام قوائم على دفعات. */
const showsSaved = () => store.tab === 'saved' || (store.tab === 'jobs' && jobView === 'saved');
const showsList = () => Object.hasOwn(sections, store.tab) && !(store.tab === 'jobs' && jobView !== 'browse');
const listKey = () => [store.tab, filterOf(store.tab), searchTerm()].join('|');

/** أنواع المنشورات المطلوبة للتصفية الحالية، أو قائمة فارغة لكل الأنواع. */
function wantedKinds() {
  const { tab } = store;
  const filter = filterOf(tab);
  const kindsOf = key => Object.keys(sections[key][1]);
  if (tab !== 'feed') return filter === 'all' ? kindsOf(tab) : [filter];
  if (filter === 'science') return ['science', ...kindsOf('research')];
  if (filter === 'general') return ['general', ...kindsOf('orgs')];
  return filter === 'all' ? [] : [filter];
}

/** شروط الطلب بصيغة PostgREST. */
function listQuery() {
  const kinds = wantedKinds();
  const conditions = [];
  if (kinds.length) conditions.push(`route_code.in.(${kinds})`);
  if (store.tab === 'feed') conditions.push(`or(status.eq.approved,route_code.in.(${Object.keys(sections.feed[1])}))`);
  // الرموز الخاصة بصيغة البحث تتحول إلى مسافات، فلا يستطيع النص تغيير الشرط.
  const term = searchTerm().replace(/["\\*%_(),]/g, ' ').trim().slice(0, 60);
  if (term) {
    const labelled = Object.values(sections).flatMap(([, names]) => Object.keys(names)).filter(code => routeOf(code).text.includes(term));
    conditions.push(`or(author.ilike."%${term}%",body.ilike."%${term}%"${labelled.length ? `,route_code.in.(${labelled})` : ''})`);
  }
  return conditions.length ? '&and=' + encodeURIComponent(`(${conditions})`) : '';
}

function savedPosts() {
  const ids = jobState?.saved || [];
  needPosts(ids);
  const term = searchTerm();
  return ids.map(findPost)
    .filter(post => post?.status === 'approved' && (!term || [post.author, post.body, routeOf(post.route_code).text].join(' ').toLowerCase().includes(term)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function postCard(post) {
  const { tab, member } = store;
  const id = String(post.id);
  const jobs = tab === 'jobs' || tab === 'saved';
  let tools = '';
  if (isId(id) && post.status === 'rejected' && post.owner_id === member.id) tools = button('مراسلة الإدارة لمعرفة سبب الرفض', 'supportRejected', { arg: id, cls: 'mini' });
  if (isId(id) && post.status === 'approved') {
    if (jobs) tools = jobButtons(id);
    else if (tab === 'feed' && routeOf(post.route_code).key === 'jobs') tools = button('فتح الوظائف والورديات', 'jobView', { arg: 'browse', cls: 'mini' });
    tools += button('إبلاغ', 'reportPost', { arg: id, cls: 'quiet mini' });
  }
  return `<article class="card post" ${post.status==='approved'&&isId(id)?'data-view="'+id+'"':''}><header class="person"><div class="avatar small">${esc(Array.from(post.author || 'ع')[0])}</div>
    <div class="person-text"><b>${esc(post.author)}</b><div class="muted">${esc(routeOf(post.route_code).text)} · <time>${esc(dateTime(post.created_at))}</time></div></div>
    ${post.status === 'approved' ? '' : chip(postStatus[post.status] || 'قيد التحقق', post.status)}</header>
    ${jobs ? period(slotFor(id)) : ''}<p class="post-body">${esc(post.body)}</p>${post.status==='approved'&&routeOf(post.route_code).key==='jobs'?share94(id):''}${tools ? `<div class="row">${tools}</div>` : ''}</article>`;
}

function emptyText() {
  const { tab } = store;
  if (!problem && showsList() && !lists.has(listKey())) return 'جارٍ تحميل المنشورات…';
  if (tab === 'saved') return jobIssue || problem || (jobState ? 'لا توجد فرص أعضاء محفوظة مطابقة.' : 'جارٍ تحميل المحفوظات…');
  if (tab === 'feed') return problem || `لا توجد منشورات مطابقة ضمن «${sections.feed[1][filterOf('feed')] || 'الكل'}».`;
  return problem || 'لا توجد منشورات مطابقة في هذا القسم.';
}

export function paintPosts() {
  const root = byId('items');
  if (!root || !store.member) return;
  const list = showsList() ? lists.get(listKey()) : null;
  const rows = showsSaved() ? savedPosts() : (list?.ids || []).map(findPost).filter(Boolean);
  root.innerHTML = (rows.map(postCard).join('') || `<p class="card empty" role="status">${esc(emptyText())}</p>`) +
    (list?.more ? button('عرض المزيد من المنشورات', 'morePosts', { cls: 'alt wide' }) : '');
  observe94(root);
}

const fetchPosts = query => api(`/rest/v1/elixir_posts?select=${columns}&order=created_at.desc,id.desc${query}`);

/** يحفظ المنشورات، ويعرف أيها مرفوض ويخص العضو حتى يستطيع سؤال الإدارة عنه. */
async function remember(rows) {
  if (rows.some(post => post.status === 'rejected')) {
    const mine = await api('/rest/v1/rpc/elixir_support764', 'POST', { op: 'mine', args: {} }).catch(() => []);
    for (const post of rows) if (post.status === 'rejected' && Array.isArray(mine) && mine.includes(post.id)) post.owner_id = store.member?.id;
  }
  return rows;
}

const loadProblem = 'تعذّر تحميل المنشورات. تحقق من اتصالك ثم حدّث الصفحة.';

/**
 * يجلب منشورات القسم الحالي. لا يعيد الطلب إذا كانت القائمة حديثة.
 * force يتجاهل الحداثة، و more يجلب الدفعة التالية.
 */
export async function reloadPosts({ force = false, more = false } = {}) {
  if (!store.member) return;
  clearTimeout(typing);
  if (force) forgetPosts();
  if (!showsList()) return redrawJobs();
  const key = listKey();
  const old = lists.get(key);
  if (!more && old && Date.now() - old.at < freshFor) return paintPosts();
  const started = version;
  const current = ++revision;
  const stale = () => started !== version || current !== revision;
  try {
    const page = await fetchPosts(`&limit=${pageSize + 1}&offset=${more ? old.ids.length : 0}${listQuery()}`);
    if (!Array.isArray(page)) throw new Error('posts');
    const rows = await remember(page.slice(0, pageSize));
    if (stale()) return;
    for (const post of rows) known.set(post.id, post);
    lists.set(key, { ids: [...new Set([...(more ? old.ids : []), ...rows.map(post => post.id)])], more: page.length > pageSize, at: Date.now() });
    problem = '';
  } catch {
    if (stale()) return;
    problem = loadProblem;
  }
  paintPosts();
  if (byId('postInfo')) postInfo(formFor(store.tab).info);
}

/** يجلب منشورات محددة لم تصل بعد، للمحفوظات والمفكرة. */
export async function needPosts(ids) {
  const missing = ids.filter(id => isId(id) && !known.has(id) && !asked.has(id));
  if (!missing.length) return;
  for (const id of missing) asked.add(id);
  const started = version;
  try {
    for (let i = 0; i < missing.length; i += idBatch) {
      const rows = await fetchPosts(`&id=in.(${missing.slice(i, i + idBatch)})`);
      if (started !== version) return;
      for (const post of await remember(rows)) known.set(post.id, post);
    }
    problem = '';
  } catch {
    if (started !== version) return;
    problem = loadProblem;
  }
  redrawJobs();
}

/** ينتظر توقف الكتابة ثم يبحث في الخادم. */
export function searchPosts() {
  paintPosts();
  clearTimeout(typing);
  typing = setTimeout(() => reloadPosts(), typingPause);
}

/** يعيد نص المشكلة في النموذج، أو نصاً فارغاً إذا كان جاهزاً. */
function formProblem(section, form, details) {
  if (routeOf(form.route_code).key !== section) return 'تحقق من وجهة النشر.';
  const labels = extraFields[section] || [];
  if (labels.length && !form.fields[0]?.trim()) return 'أدخل ' + labels[0];
  if (section === 'jobs') {
    if (!form.fields[1]?.trim()) return 'أدخل اسم المؤسسة';
    if (!parsePhone(form.phone)) return 'أدخل رقم واتساب سورياً صحيحاً أو رقماً دولياً مع رمز البلد.';
    const times = validateTimes(form);
    if (times) return times;
  }
  if (details.length < 8) return 'اكتب 8 أحرف على الأقل في التفاصيل.';
  return '';
}

async function submitPost() {
  if (!store.member || sending) return;
  const section = store.tab;
  const form = formFor(section);
  const author = String(store.member.user_metadata?.display_name || '').trim();
  if (!author) {
    postInfo('اختر اسمك المهني أولاً ثم أرسل المنشور.');
    return openProfile();
  }
  const details = byId('newPost').value.trim();
  const invalid = formProblem(section, form, details);
  if (invalid) return postInfo(invalid);
  const terms=section==='jobs'?readTerms('jb'):null;
  if(terms&&termsProblem(terms))return postInfo(termsProblem(terms));
  const body = [...(extraFields[section] || []).map((label, i) => (form.fields[i]?.trim() ? label + ' — ' + form.fields[i].trim() : terms&&i===2?label+' — غير محددة':'')), terms?summary(terms):'', details].filter(Boolean).join('\n');
  if (body.length > 3000) return postInfo('اختصر الطلب إلى 3000 حرف مع الحقول.');

  const started = version;
  const code = form.route_code;
  const snapshot = JSON.stringify(form);
  const report = text => {
    form.info = text;
    if (store.tab === section) postInfo(text);
    else notify(text);
  };
  sending = true;
  byId('sendShared').disabled = true;
  postInfo('جارٍ الحفظ…');
  try {
    const rows = section === 'jobs'
      ? await api('/rest/v1/rpc/elixir_match86','POST',{op:'submit',payload:{terms,post:{phone:parsePhone(form.phone),body,route_code:code,slots:form.slots}}})
      : await api('/rest/v1/elixir_posts?select=' + columns, 'POST', { body, author, route_code: code });
    if (started !== version) return;
    if (!rows?.[0]?.id || rows[0].route_code !== code) throw new Error('missing');
    revision++;
    lists.clear();
    if (JSON.stringify(form) === snapshot) Object.assign(form, { body: '', fields: [], phone: '', slots: [], criteria:null, open: false });
    if (section === 'jobs') syncJobs({ force: true });
    sending = false;
    const done = rows.length > 1 ? 'حُفظت المواعيد للمراجعة · ' + rows.length : 'حُفظ الطلب بانتظار المراجعة · ' + routeOf(code).text;
    if (store.tab === section) {
      clearFilter(section);
      byId('search').value = '';
      render();
      reloadPosts();
    }
    form.info = '';
    notify(done);
  } catch (error) {
    if (started === version) report(error.reason==='EX097' ? 'هذا الإجراء موقوف لحسابك. يمكنك مراسلة الإدارة للمراجعة.' : 'لم نتأكد من الحفظ. ' + reason(error));
  } finally {
    if (started === version) {
      sending = false;
      if (byId('sendShared')) byId('sendShared').disabled = false;
    }
  }
}

function filterPosts({ arg }) {
  const { tab } = store;
  filters[tab] = arg;
  if (tab === 'feed' && !formFor(tab).body.trim()) formFor(tab).route_code = arg === 'all' ? 'general' : arg;
  if (tab === 'groups' && arg !== 'all') formFor(tab).route_code = arg;
  render();
  reloadPosts();
}

actions('click', {
  submitPost,
  filterPosts,
  morePosts: ({ node }) => {
    node.disabled = true;
    reloadPosts({ more: true });
  },
  joinGroup: ({ arg }) => {
    if (!store.data.joinedGroups.includes(arg)) store.data.joinedGroups.push(arg);
    saveLocal();
    render();
  },
});
actions('input', {
  postField: ({ arg, value }) => { formFor(store.tab).fields[Number(arg)] = value; },
  postBody: ({ value }) => { formFor(store.tab).body = value; },
  postTerms: () => { formFor(store.tab).criteria=readTerms("jb"); },
  postPhone: ({ value }) => { formFor(store.tab).phone = value; },
});
actions('change', {
  postKind: ({ value }) => {
    formFor(store.tab).route_code = value;
    render();
  },
});
actions('toggle', { compose: ({ node }) => { formFor(store.tab).open = node.open; } });

export function homeFilter(value,force){
 if(!force&&filters.feed)return;
 filters.feed=value;
 if(store.tab==='feed'&&(force||value!=='all')){render();reloadPosts();}
}
