import { byId, esc } from '../core/dom.js';
import { rpc } from '../core/host.js';
import { actions } from '../core/actions.js';
import { postStatus, routeOf } from '../shared/routes.js';
import { dayOf, period, progressOf, trail } from '../shared/time.js';
import { report, signedIn } from './session.js';

export let auditRows = [];
let serial = 0;

export function resetAudit() {
  serial++;
  auditRows = [];
  byId('auditList').innerHTML = '';
  byId('auditSearch').value = byId('auditDay').value = '';
  byId('auditCount').textContent = '';
}

export async function loadAudit() {
  if (!signedIn()) return;
  const current = ++serial;
  try {
    const rows = await rpc('elixir_jobs_v6', 'audit');
    if (current !== serial) return;
    auditRows = rows;
    paint();
  } catch (error) {
    if (current !== serial) return;
    resetAudit();
    byId('auditCount').textContent = 'تعذر تحميل سجل التوظيف. تحقق من تحديث قاعدة البيانات.';
    if (error.status === 401) report(error);
  }
}

const jobText = job =>
  [job.title, job.place, job.author, job.batch, routeOf(job.kind).text, ...job.rows.map(row => `${row.name} ${row.ref} ${progressOf(row, job)}`)].join(' ').toLowerCase();

const applicant = (row, job) => `<p><b>${esc(row.name)}</b> <bdi>#${esc(row.ref)}</bdi> · ${progressOf(row, job)}<br><small>${trail(row)}</small></p>`;

const card = job => `<article class="card"><h3>${esc(job.title)} · ${esc(job.place)}</h3><p class="muted">${routeOf(job.kind).text} · ${postStatus[job.status]} · الناشر ${esc(job.author)}</p>
  <p class="destination">${job.starts ? `${period(job)} · مجموعة ${esc(job.batch.slice(0, 8))}` : 'دون موعد محدد'}</p>${job.rows.map(row => applicant(row, job)).join('') || '<p>لا توجد طلبات</p>'}</article>`;

function paint() {
  const query = byId('auditSearch').value.trim().toLowerCase();
  const day = byId('auditDay').value;
  const list = auditRows.filter(job => (!day || (job.starts && dayOf(job.starts) === day)) && jobText(job).includes(query));
  const requests = list.reduce((sum, job) => sum + job.rows.length, 0);
  const confirmed = list.filter(job => job.rows.some(row => row.confirmed && row.stage === 'accepted')).length;
  byId('auditCount').textContent = `الفرص ${list.length} · الطلبات ${requests} · المثبّتة ${confirmed}`;
  byId('auditList').innerHTML = list.map(card).join('');
}

actions('click', { loadAudit });
actions('input', { paintAudit: paint });
actions('toggle', { loadAudit: ({ node }) => node.open && loadAudit() });
