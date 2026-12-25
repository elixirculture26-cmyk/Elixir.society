import { add, byId } from '../core/dom.js';
import { rpc } from '../core/host.js';
import { actions } from '../core/actions.js';
import { signedIn } from './session.js';

const kinds = { job: 'وظائف', shift: 'ورديات', science: 'علمي', news: 'أخبار', research: 'أبحاث', org: 'مؤسسات', investment: 'استثمار', course: 'دورات' };
let editing = null;
let serial = 0;

const form = () => byId('sourceForm');
const input = name => form().elements.namedItem(name);
const status = text => { byId('sourceStatus').textContent = text; };
const save = () => byId('sourceSave');

function clear() {
  editing = null;
  form().reset();
  save().textContent = 'إضافة مصدر';
  status('');
}

export function resetSources() {
  serial++;
  clear();
  byId('sourceRows').replaceChildren();
  byId('sourcesBox').open = false;
  byId('sourcesActive').textContent = 'إدارة المواقع';
  save().disabled = false;
}

/** رابط HTTPS عام بلا منفذ أو معاملات أو بيانات دخول. الخادم يكرر هذا الفحص. */
function publicUrl(value) {
  const url = new URL(value);
  const plain = url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && !url.port;
  if (!plain || !/^[-a-z0-9.]+[.][a-z]{2,}$/.test(url.hostname) || /[.](local|internal|localhost)$/.test(url.hostname)) throw new Error('url');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

function edit(row) {
  editing = row;
  input('label').value = row.label;
  input('url').value = row.url;
  input('active').checked = row.active;
  save().textContent = 'حفظ التعديل';
  input('label').focus();
}

function drawSource(row) {
  const card = add(byId('sourceRows'), 'article', '', { cls: 'ticket' });
  add(card, 'strong', row.label + ' · ' + (row.active ? 'مفعّل' : 'متوقف'));
  const line = add(card, 'p');
  if (/^https:\/\//.test(row.url)) Object.assign(add(line, 'a', row.url), { href: row.url, target: '_blank', rel: 'noopener noreferrer', dir: 'ltr' });
  else line.textContent = row.url;
  const names = (row.kinds || '').split(',').map(kind => kinds[kind]).filter(Boolean).join('، ');
  const latest = row.latest ? ' · آخر إضافة ' + new Date(row.latest).toLocaleDateString('ar-SY', { timeZone: 'Asia/Damascus' }) : '';
  add(card, 'p', `${row.n} مادة مسجّلة · ${names}${latest}`, { cls: 'muted' });
  const buttons = add(card, 'div', '', { cls: 'row' });
  add(buttons, 'button', 'تعديل', { cls: 'mini', click: () => edit(row) });
  add(buttons, 'button', row.active ? 'إيقاف' : 'تفعيل', { cls: 'alt mini', click: () => load('edit', { ...row, active: !row.active }) });
  add(buttons, 'button', 'حذف', { cls: 'quiet mini', click: () => confirm('حذف ' + row.label + ' من مصادر الجمع فقط؟') && load('delete', row) });
}

async function load(op = 'list', args = {}) {
  if (!signedIn()) return;
  const current = ++serial;
  status('جارٍ التحديث…');
  save().disabled = true;
  try {
    const rows = await rpc('elixir_sources760', op, args);
    if (current !== serial) return;
    if (op !== 'list') clear();
    status(op === 'list' ? '' : 'تم الحفظ. يُطبّق التغيير في الجولة المقبلة.');
    byId('sourcesActive').textContent = rows.filter(row => row.active).length + ' مفعّل من ' + rows.length;
    byId('sourceRows').replaceChildren();
    rows.forEach(drawSource);
  } catch {
    if (current === serial) status('تعذّر التحديث. تحقّق من الجلسة والرابط وعدم تكراره ثم حدّث القائمة.');
  } finally {
    if (current === serial) save().disabled = false;
  }
}

export function setupSources() {
  form().onsubmit = event => {
    event.preventDefault();
    try {
      load(editing ? 'edit' : 'add', { ...editing, label: input('label').value.trim(), url: publicUrl(input('url').value.trim()), active: input('active').checked });
    } catch {
      status('أدخل رابط HTTPS عاماً دون معاملات أو بيانات دخول.');
    }
  };
}

actions('click', { clearSource: clear, loadSources: () => load() });
actions('toggle', { loadSources: ({ node }) => node.open && load() });
