import { host, rpc } from '../core/host.js';
import { add, byId, dateTime } from '../core/dom.js';
import { actions } from '../core/actions.js';

// قيمة admin تحدد شكل العرض المطلوب فقط. الخادم هو من يتحقق من صلاحية المدير.
const support = (op, args = {}) => rpc('elixir_support764', op, { ...args, admin: host.admin });
const rejectionQuestion = 'مرحباً، ما سبب رفض هذا المنشور؟ وما التعديلات المطلوبة لإعادة تقديمه؟';
const deletionRequest = 'أطلب حذف حسابي. يرجى توضيح ما سيُحذف وما سيُحتفظ به والتحقق من هويتي قبل التنفيذ.';
const pageSize = 40;
const threadSize = 60;

export let unread = 0;
let generation = 0;
let listSerial = 0;
let countSerial = 0;
let offset = 0;
let dialog = null;
let timer;

export const unreadLabel = () => (unread ? ' · ' + unread + ' غير مقروءة' : '');

function reset() {
  generation++;
  listSerial++;
  countSerial++;
  unread = offset = 0;
  clearInterval(timer);
  dialog?.close();
  dialog = null;
  byId('supportList')?.replaceChildren();
  if (byId('supportCount')) byId('supportCount').textContent = '';
}

function showCount(value) {
  unread = value;
  host.onUnread();
  if (byId('supportCount')) byId('supportCount').textContent = unreadLabel();
}

/** العضو يأخذ العدد من النبضة المشتركة، والإدارة تطلبه وحده. */
async function count() {
  if (host.refreshCounts) return host.refreshCounts();
  if (document.hidden || !host.signedIn()) return;
  const current = ++countSerial;
  try {
    const value = await support('count');
    if (current !== countSerial) return;
    showCount(Number(value) || 0);
  } catch {
    if (current === countSerial && byId('supportCount')) byId('supportCount').textContent = ' · تعذّر تحديث العدد';
  }
}

function start() {
  reset();
  if (host.admin) count();
  timer = setInterval(() => {
    if (host.admin) count();
    if (!document.hidden && !dialog && byId('supportBox')?.open) list(offset);
  }, 60000);
}

async function list(skip = 0) {
  const box = byId('supportList');
  if (!box) return;
  const current = ++listSerial;
  offset = skip;
  if (!box.childElementCount) box.textContent = 'جارٍ التحميل…';
  try {
    const rows = await support('list', { offset });
    if (current !== listSerial || box !== byId('supportList')) return;
    box.textContent = rows.length ? '' : skip ? 'انتهت القائمة.' : host.admin ? 'لم تصل رسائل بعد.' : 'لا توجد استفسارات أو منشورات مرفوضة بعد.';
    for (const row of rows) {
      const title = row.post ? 'استفسار عن الرفض · ' + (row.title || row.post.slice(0, 8)) : 'مراسلة عامة';
      const item = add(box, 'button', '', { cls: 'thread', click: () => open({ post: row.post, owner: row.owner, name: row.name }) });
      add(item, 'strong', (host.admin ? (row.name || 'عضو') + ' · ' + row.owner.slice(0, 8) + ' — ' : '') + title);
      if (row.unread) add(item, 'span', row.unread + ' جديدة', { cls: 'pill urgent' });
      add(item, 'div', row.preview || 'استفسر عن سبب الرفض');
      if (row.sent) add(item, 'small', dateTime(row.sent));
    }
    if (skip) add(box, 'button', 'السابق', { cls: 'alt mini', click: () => list(skip - pageSize) });
    if (rows.length === pageSize) add(box, 'button', 'التالي', { cls: 'alt mini', click: () => list(skip + pageSize) });
  } catch {
    if (current === listSerial) box.textContent = 'تعذّر تحميل الاستفسارات. أعد فتح القائمة.';
  }
}

/** يفتح محادثة مع الإدارة. suggest يقترح نصاً أولياً: 'rejection' أو 'deletion'. */
function open({ post = null, owner = null, name = '', suggest = '' } = {}) {
  if (dialog || !host.signedIn()) return;
  const { admin } = host;
  const opened = generation;
  const thread = { post, owner };
  const root = (dialog = document.createElement('dialog'));
  root.className = 'sheet';
  document.body.append(root);

  const head = add(root, 'div', '', { cls: 'between' });
  add(head, 'h2', admin ? 'الرد على ' + (name || 'العضو') : post ? 'استفسار عن سبب الرفض' : 'مراسلة الإدارة');
  add(head, 'button', 'إغلاق', { cls: 'alt mini', click: () => close() });
  add(root, 'small', admin ? 'يظهر ردّك باسم إدارة Elixir.' : 'يقرأ فريق الإدارة هذه المراسلة. تجنّب إرفاق بيانات المرضى.');
  const subject = add(root, 'details');
  subject.hidden = true;
  add(subject, 'summary', 'عرض المنشور المرتبط');
  const subjectText = add(subject, 'p');
  const older = add(root, 'button', 'رسائل أقدم', { cls: 'alt mini', click: () => load(true) });
  older.hidden = true;
  const log = add(root, 'div', 'جارٍ التحميل…', { cls: 'log' });
  log.setAttribute('role', 'log');
  log.tabIndex = 0;
  const form = add(root, 'form');
  const input = add(add(form, 'label', admin ? 'رد الإدارة' : 'رسالتك'), 'textarea');
  Object.assign(input, { rows: 3, required: true, maxLength: 2000 });
  if (suggest === 'deletion') input.value = deletionRequest;
  const status = add(form, 'p');
  status.setAttribute('role', 'status');
  const formActions = add(form, 'div', '', { cls: 'form-actions' });
  const send = add(formActions, 'button', admin ? 'إرسال الرد' : 'إرسال إلى الإدارة');
  send.type = 'submit';
  send.disabled = true;
  add(formActions, 'button', 'تحديث', { cls: 'alt', click: () => load() });

  let serial = 0;
  let first = true;
  let rows = [];
  let pending = null;
  let busy = false;
  let seen = 0;
  const current = () => opened === generation && dialog === root;
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 32;

  function close() {
    const untouched = !input.value.trim() || input.value === rejectionQuestion || input.value === deletionRequest;
    if (!busy && (untouched || confirm('إغلاق الرسالة دون إرسال التعديلات؟'))) root.close();
  }
  root.oncancel = event => {
    event.preventDefault();
    close();
  };
  const poll = setInterval(() => {
    if (current() && !document.hidden) load();
  }, 15000);
  root.onclose = () => {
    clearInterval(poll);
    root.remove();
    if (!current()) return;
    dialog = null;
    count();
    if (byId('supportBox')?.open) list(0);
  };

  async function markRead() {
    const last = rows.at(-1)?.id;
    if (!current() || !last || last <= seen || document.hidden || !document.hasFocus() || !atEnd()) return;
    seen = last;
    try {
      await support('read', { ...thread, through: last });
      if (current()) count();
    } catch {
      seen = 0;
    }
  }
  log.onscroll = markRead;

  function drawRows(past) {
    const stick = first || atEnd();
    const previousHeight = log.scrollHeight;
    log.textContent = rows.length ? '' : 'اكتب رسالتك أدناه، وسيظهر الرد هنا.';
    for (const row of rows) {
      const line = add(log, 'div', '', { cls: 'bubble' + (row.staff === admin ? ' mine' : '') });
      add(line, 'small', (row.staff ? 'إدارة Elixir' : admin ? name || 'العضو' : 'أنت') + ' · ' + dateTime(row.sent));
      add(line, 'div', row.body).dir = 'auto';
    }
    if (past) log.scrollTop += log.scrollHeight - previousHeight;
    else if (stick) log.scrollTop = log.scrollHeight;
  }

  async function load(past = false) {
    const request = ++serial;
    try {
      const page = await support('thread', { ...thread, before: past ? rows[0]?.id : null });
      if (!current() || request !== serial) return;
      if (first && post) {
        subject.hidden = false;
        subjectText.textContent = page.subject || 'المنشور لم يعد متاحاً';
        if (!admin && suggest === 'rejection' && !page.rows.length && !input.value) input.value = rejectionQuestion;
      }
      if (first || past) older.hidden = page.rows.length < threadSize;
      if (first || past || rows.at(-1)?.id !== page.rows.at(-1)?.id) {
        rows = [...new Map([...rows, ...page.rows].map(row => [row.id, row])).values()].sort((a, b) => a.id - b.id);
        drawRows(past);
      }
      first = false;
      send.disabled = busy;
      markRead();
    } catch {
      if (current() && request === serial) status.textContent = 'تعذّر تحديث الاستفسار. تحقق من الاتصال واضغط تحديث.';
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const body = input.value.trim();
    if (first || busy || !body) return;
    if (pending?.body !== body) pending = { body, nonce: crypto.randomUUID() };
    busy = send.disabled = input.disabled = true;
    status.textContent = 'جارٍ الإرسال…';
    try {
      await support('send', { ...thread, ...pending });
      if (!current()) return;
      pending = null;
      input.value = '';
      status.textContent = 'تم الإرسال.';
      log.scrollTop = log.scrollHeight;
      await load();
    } catch {
      if (current()) status.textContent = 'تعذّر تأكيد الإرسال. احتفظنا بالنص لإعادة المحاولة.';
    } finally {
      busy = send.disabled = input.disabled = false;
    }
  };
  root.showModal();
  load();
}

actions('click', {
  supportOpen: () => open(),
  supportRejected: ({ arg }) => open({ post: arg, suggest: 'rejection' }),
  supportDeletion: () => open({ suggest: 'deletion' }),
  supportList: () => list(),
});
actions('toggle', { supportList: ({ node }) => node.open && list() });

export const supportDesk = { start, reset, showCount };
