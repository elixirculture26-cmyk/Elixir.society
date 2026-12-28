import { add, byId, chip, dateTime, esc } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { fetchAllPosts, postStatus, routeOf } from '../shared/routes.js';
import { period } from '../shared/time.js';
import { content } from '../shared/content.js';
import { api, epoch, message, report, signedIn } from './session.js';
import { auditRows, loadAudit } from './audit.js';

const ownersBatch = 200;
let queue = [];
let owners = new Map();
let ownersReady = false;
let serial = 0;

export function resetQueue() {
  serial++;
  queue = [];
  owners = new Map();
  for (const id of ['queueSearch', 'sectionFilter', 'statusFilter']) byId(id).value = '';
  byId('items').replaceChildren();
  byId('memberCount').textContent = byId('sourceCount').textContent = '…';
}

/** صاحب كل منشور كما يعرفه الخادم. تتوفر بعد تنفيذ Elixir-Security-78.sql. */
async function loadOwners(posts) {
  const found = new Map();
  try {
    for (let i = 0; i < posts.length; i += ownersBatch) {
      const rows = await api('/rest/v1/rpc/elixir_post_owners78', 'POST', { ids: posts.slice(i, i + ownersBatch).map(post => post.id) });
      for (const row of rows) found.set(row.id, row);
    }
    ownersReady = true;
  } catch {
    ownersReady = false;
  }
  return found;
}

export async function loadQueue() {
  if (!signedIn()) return;
  const session = epoch;
  const current = ++serial;
  const stale = () => session !== epoch || current !== serial;
  content.load();
  try {
    const rows = await fetchAllPosts(api);
    if (stale()) return;
    const [found] = await Promise.all([loadOwners(rows), loadAudit()]);
    if (stale()) return;
    owners = found;
    queue = rows.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
    byId('memberCount').textContent = 'الإجمالي ' + rows.length;
    for (const status of Object.keys(postStatus)) byId(status).textContent = rows.filter(post => post.status === status).length;
    paint();
  } catch (error) {
    if (stale()) return;
    if (error.status === 401) report(error);
    else message('تعذّر تحميل الطلبات. تحقق من الاتصال وتنفيذ Elixir-Sections.sql.');
  }
}

function ownerHTML(post) {
  const owner = owners.get(post.id);
  if (!owner) return '';
  const renamed = owner.account_name && owner.account_name !== post.author
    ? ` <span class="pill urgent">الاسم الحالي للحساب مختلف: ${esc(owner.account_name)}</span>` : '';
  return `<p class="muted">الحساب <bdi title="${esc(owner.owner)}">#${esc(String(owner.owner).slice(0, 8))}</bdi>${renamed}</p>`;
}

function scheduleText(post) {
  const job = auditRows.find(row => row.id === post.id);
  return job ? ` · ${period(job) || 'دون موعد'} · عدد الطلبات ${Number(job.rows.length)}` : '';
}

const decisions = [['approved', 'اعتماد ونشر', ''], ['rejected', 'رفض أو سحب', 'alt']];

function card(post) {
  const node = document.createElement('article');
  node.className = 'card post';
  node.innerHTML = `<div class="between"><p class="destination">${esc(routeOf(post.route_code).text)}${scheduleText(post)}</p>${chip(postStatus[post.status], post.status)}</div>
    <b>${esc(post.author)}</b> <small>${esc(dateTime(post.created_at))}</small>${ownerHTML(post)}<p class="post-body">${esc(post.body)}</p>`;
  const row = add(node, 'div', '', { cls: 'row' });
  for (const [status, label, cls] of decisions) {
    if (status !== post.status) {
      const control = add(row, 'button', label, { cls, click: () => decide(post, status, label, control) });
    }
  }
  return node;
}

async function decide(post, status, label, control) {
  if (!confirm(`${label} · ${routeOf(post.route_code).text}؟`)) return;
  const session = epoch;
  control.disabled = true;
  try {
    // شرط الحالة يمنع الكتابة فوق قرار مدير آخر سبقنا.
    const changed = await api(`/rest/v1/elixir_posts?id=eq.${encodeURIComponent(post.id)}&status=eq.${encodeURIComponent(post.status)}&select=id`, 'PATCH', { status });
    if (session !== epoch) return;
    if (changed?.length !== 1) throw new Error('denied');
    message('تم تحديث حالة المنشور.');
    await loadQueue();
  } catch (error) {
    if (session === epoch) error.reason==='PT409'?message('راجع تنبيه المنشور في المراقبة الذكية قبل اعتماده.'):report(error);
  } finally {
    control.disabled = false;
  }
}

function paint() {
  const section = byId('sectionFilter').value;
  const status = byId('statusFilter').value;
  const query = byId('queueSearch').value.trim().toLowerCase();
  const rows = queue.filter(post => {
    const route = routeOf(post.route_code);
    const text = [route.text, post.body, post.author, owners.get(post.id)?.owner].join(' ').toLowerCase();
    return (!section || section === route.key) && (!status || status === post.status) && text.includes(query);
  });
  byId('found').textContent = `المعروض ${rows.length} من ${queue.length}`;
  byId('ownersNotice').hidden = ownersReady;
  byId('items').replaceChildren(...rows.map(card));
  if (!rows.length) byId('items').textContent = 'لا توجد طلبات مطابقة.';
}

function showPane({ arg }) {
  for (const id of ['sources', 'members']) {
    byId(id + 'Pane').hidden = arg !== id;
    byId(id + 'Button').setAttribute('aria-pressed', String(arg === id));
  }
}
export const showSources = () => showPane({ arg: 'sources' });

actions('click', { loadQueue, showPane });
actions('input', { paintQueue: paint });
actions('change', { paintQueue: paint });
