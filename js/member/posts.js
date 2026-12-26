import { byId, button, chip, dateTime, esc, isId } from '../core/dom.js';
import { notify } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { fetchAllPosts, postStatus, routeOf, sections } from '../shared/routes.js';
import { parsePhone } from '../shared/phone.js';
import { period } from '../shared/time.js';
import { content } from '../shared/content.js';
import { store, saveLocal } from './store.js';
import { api, version } from './session.js';
import { message, reason } from './messages.js';
import { icon } from './icons.js';
import { render } from './shell.js';
import { openProfile } from './profile.js';
import { jobButtons, jobIssue, jobNav, jobPanel, jobRpc, jobState, jobView, phoneField, redrawJobs, syncJobs } from './jobs.js';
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

export let posts = [];
let forms = {};
let filters = {};
let problem = '';
let sending = false;
let revision = 0;

export function resetPosts() {
  revision++;
  posts = [];
  forms = {};
  filters = {};
  problem = '';
  sending = false;
}

/** مسودة نموذج النشر لكل قسم، تبقى محفوظة أثناء التنقل. */
export const formFor = section => (forms[section] ??= { route_code: Object.keys(sections[section][1])[0], body: '', fields: [], phone: '', slots: [], info: '', open: false });
export const clearFilter = section => { filters[section] = 'all'; };

const filterOf = section => filters[section] || 'all';
const inFeed = (filter, code) => {
  const { key } = routeOf(code);
  return filter === 'all' || filter === code || (filter === 'science' && key === 'research') || (filter === 'general' && key === 'orgs');
};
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
    ${extras}${tab === 'jobs' ? phoneField('jobPhone', form.phone, 'postPhone') + timeEditor(form) : ''}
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
    <h2>${tab === 'feed' ? 'آخر المنشورات' : 'منشورات الأعضاء · ' + name}</h2><div class="row filters">${filterButtons}</div><div id="items"></div>${withExternal.includes(tab) ? external : ''}`;
}

function visiblePosts() {
  const { tab } = store;
  const saved = post => post.status === 'approved' && jobState?.saved.includes(post.id);
  if (tab === 'saved') return posts.filter(post => saved(post) && routeOf(post.route_code).key === 'jobs');
  if (tab === 'feed') return posts.filter(post => (post.status === 'approved' || routeOf(post.route_code).key === 'feed') && inFeed(filterOf('feed'), post.route_code));
  return posts.filter(post => routeOf(post.route_code).key === tab && (tab !== 'jobs' || jobView !== 'saved' || saved(post)) && (filterOf(tab) === 'all' || filterOf(tab) === post.route_code));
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
  return `<article class="card post"><header class="person"><div class="avatar small">${esc(Array.from(post.author || 'ع')[0])}</div>
    <div class="person-text"><b>${esc(post.author)}</b><div class="muted">${esc(routeOf(post.route_code).text)} · <time>${esc(dateTime(post.created_at))}</time></div></div>
    ${post.status === 'approved' ? '' : chip(postStatus[post.status] || 'قيد التحقق', post.status)}</header>
    ${jobs ? period(slotFor(id)) : ''}<p class="post-body">${esc(post.body)}</p>${tools ? `<div class="row">${tools}</div>` : ''}</article>`;
}

function emptyText() {
  const { tab } = store;
  if (tab === 'saved') return jobIssue || problem || (jobState ? 'لا توجد فرص أعضاء محفوظة مطابقة.' : 'جارٍ تحميل المحفوظات…');
  if (tab === 'feed') return problem || `لا توجد منشورات مطابقة ضمن «${sections.feed[1][filterOf('feed')] || 'الكل'}».`;
  return problem || 'لا توجد منشورات مطابقة في هذا القسم.';
}

export function paintPosts() {
  const root = byId('items');
  if (!root || !store.member) return;
  const query = byId('search').value.trim().toLowerCase();
  const rows = visiblePosts().filter(post => !query || [post.author, post.body, routeOf(post.route_code).text].join(' ').toLowerCase().includes(query));
  root.innerHTML = rows.map(postCard).join('') || `<p class="card empty" role="status">${esc(emptyText())}</p>`;
}

export async function reloadPosts() {
  if (!store.member) return;
  const started = version;
  const current = ++revision;
  const stale = () => started !== version || current !== revision;
  try {
    const rows = await fetchAllPosts(api);
    if (stale()) return;
    if (rows.some(post => post.status === 'rejected')) {
      const mine = await api('/rest/v1/rpc/elixir_support764', 'POST', { op: 'mine', args: {} }).catch(() => []);
      if (stale()) return;
      for (const post of rows) if (post.status === 'rejected' && Array.isArray(mine) && mine.includes(post.id)) post.owner_id = store.member.id;
    }
    posts = rows;
    problem = '';
    paintPosts();
    if (store.tab === 'jobs' && jobView === 'agenda') redrawJobs();
    if (byId('postInfo')) postInfo(formFor(store.tab).info);
  } catch {
    if (stale()) return;
    problem = 'تعذّر تحميل المنشورات. تحقق من اتصالك ثم حدّث الصفحة.';
    paintPosts();
  }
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
  const body = [...(extraFields[section] || []).map((label, i) => (form.fields[i]?.trim() ? label + ' — ' + form.fields[i].trim() : '')), details].filter(Boolean).join('\n');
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
      ? await jobRpc('publish', { phone: parsePhone(form.phone), body, route_code: code, slots: form.slots })
      : await api('/rest/v1/elixir_posts?select=' + columns, 'POST', { body, author, route_code: code });
    if (started !== version) return;
    if (!rows?.[0]?.id || rows[0].route_code !== code) throw new Error('missing');
    revision++;
    posts = [...rows, ...posts.filter(post => !rows.some(row => row.id === post.id))];
    if (JSON.stringify(form) === snapshot) Object.assign(form, { body: '', fields: [], phone: '', slots: [], open: false });
    if (section === 'jobs') syncJobs();
    sending = false;
    const done = rows.length > 1 ? 'حُفظت المواعيد للمراجعة · ' + rows.length : 'حُفظ الطلب بانتظار المراجعة · ' + routeOf(code).text;
    if (store.tab === section) {
      clearFilter(section);
      byId('search').value = '';
      render();
    }
    form.info = '';
    notify(done);
  } catch (error) {
    if (started === version) report('لم نتأكد من الحفظ. ' + reason(error));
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
}

actions('click', {
  submitPost,
  filterPosts,
  joinGroup: ({ arg }) => {
    if (!store.data.joinedGroups.includes(arg)) store.data.joinedGroups.push(arg);
    saveLocal();
    render();
  },
});
actions('input', {
  postField: ({ arg, value }) => { formFor(store.tab).fields[Number(arg)] = value; },
  postBody: ({ value }) => { formFor(store.tab).body = value; },
  postPhone: ({ value }) => { formFor(store.tab).phone = value; },
});
actions('change', {
  postKind: ({ value }) => {
    formFor(store.tab).route_code = value;
    render();
  },
});
actions('toggle', { compose: ({ node }) => { formFor(store.tab).open = node.open; } });
