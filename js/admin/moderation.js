import { add, byId, dateTime } from '../core/dom.js';
import { rpc } from '../core/host.js';
import { actions } from '../core/actions.js';
import { signedIn } from './session.js';

const call = (op, args) => rpc('elixir_chat757', op, args);
const pageSize = 30;
let offset = 0;
let serial = 0;
let countSerial = 0;
let timer;

function reset() {
  clearInterval(timer);
  serial++;
  countSerial++;
  offset = 0;
  byId('chatCases').open = false;
  byId('chatCasesList').replaceChildren();
  byId('chatCasesCount').textContent = '—';
  byId('chatCasesFilter').value = 'open';
}

async function updateCount() {
  if (!signedIn() || document.hidden) return;
  const current = ++countSerial;
  const label = byId('chatCasesCount');
  try {
    const total = await call('count');
    if (current !== countSerial) return;
    label.textContent = total ? total + ' بانتظار المراجعة' : 'لا تنبيهات جديدة';
    label.classList.toggle('urgent-text', !!total);
  } catch {
    if (current === countSerial) label.textContent = 'تعذّر تحديث العدد';
  }
}

function start() {
  reset();
  updateCount();
  timer = setInterval(updateCount, 30000);
}

function drawCase(root, row, done, current) {
  const card = add(root, 'article', '', { cls: 'ticket' });
  const kind = row.report ? 'بلاغ عن رسالة' : row.released ? 'حظر رُفع لاحقاً' : 'حظر نشط';
  add(card, 'strong', kind + ' · ' + dateTime(row.created));
  add(card, 'p', `${row.report ? 'المبلّغ' : 'من قام بالحظر'} — ${row.reporter || 'عضو'} · ${row.actor}`);
  add(card, 'p', `${row.report ? 'المرسل' : 'المحظور'} — ${row.subject || 'عضو'} · ${row.target}`);
  if (row.report) {
    add(card, 'small', 'أُرسلت في ' + dateTime(row.sent));
    add(card, 'blockquote', row.body);
  }
  if (row.released) add(card, 'p', 'رُفع الحظر في ' + dateTime(row.released));
  if (done) return add(card, 'small', 'تمت المراجعة في ' + dateTime(row.reviewed));
  const finish = add(card, 'button', 'إنهاء المراجعة', {
    cls: 'mini',
    click: async () => {
      finish.disabled = true;
      try {
        await call('review', { case_id: row.id });
        if (current === serial) load(0);
      } catch {
        finish.disabled = false;
        finish.textContent = 'تعذّر الحفظ · إعادة المحاولة';
      }
    },
  });
}

async function load(skip = offset) {
  if (!signedIn() || !byId('chatCases').open) return;
  const current = ++serial;
  const done = byId('chatCasesFilter').value === 'done';
  const root = byId('chatCasesList');
  offset = skip;
  root.textContent = 'جارٍ التحميل…';
  updateCount();
  try {
    const rows = await call('cases', { done, skip });
    if (current !== serial) return;
    root.textContent = rows.length ? '' : 'لا توجد حالات في هذه الصفحة.';
    for (const row of rows) drawCase(root, row, done, current);
    if (skip) add(root, 'button', 'السابق', { cls: 'alt mini', click: () => load(skip - pageSize) });
    if (rows.length === pageSize) add(root, 'button', 'التالي', { cls: 'alt mini', click: () => load(skip + pageSize) });
  } catch {
    if (current === serial) root.textContent = 'تعذّر عرض الحالات. تحقق من صلاحية الجلسة ثم أعد المحاولة.';
  }
}

actions('click', { chatCases: () => load() });
actions('change', { chatCases: () => load(0) });
actions('toggle', {
  chatCases: ({ node }) => {
    if (node.open) return load(0);
    serial++;
    byId('chatCasesList').replaceChildren();
  },
});

export const moderation = { start, reset };
