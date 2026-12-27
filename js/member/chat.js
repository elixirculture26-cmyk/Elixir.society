import { add, byId, button, dateTime, esc } from '../core/dom.js';
import { notify } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { rpc as call } from '../core/host.js';
import { members } from '../shared/directory.js';
import { supportDesk, unread as supportUnread, unreadLabel } from '../shared/support.js';
import { pulse } from './pulse.js';
import { store } from './store.js';
import { go, setUnread } from './shell.js';

const rpc = (op, args = {}) => call('elixir_chat757', op, args);
const pageSize = 50;

let peer = '';
let peerName = '';
let inbox = [];
let inboxLoaded = false;
let unread = 0;
let history = [];
let hasOlder = false;
let generation = 0;
let serial = 0;
const drafts = new Map();
const sending = new Set();
const pending = new Map();

export const openPeer = (id, name) => {
  peer = id;
  peerName = name;
  history = [];
  hasOlder = false;
  go('messages');
};

function reset() {
  supportDesk.reset();
  generation++;
  serial++;
  peer = peerName = '';
  inbox = [];
  history = [];
  hasOlder = inboxLoaded = false;
  unread = 0;
  drafts.clear();
  sending.clear();
  pending.clear();
  drawUnread();
}

const drawUnread = () => setUnread(supportUnread + unread);

/** عدد جديد من النبضة. يحدّث قائمة المحادثات إذا كانت معروضة. */
function showCount(value) {
  const changed = value !== unread;
  unread = value;
  drawUnread();
  if (changed && store.tab === 'messages' && !peer) refresh();
}

function start(id) {
  const person = members.find(m => m.contact === id) || inbox.find(row => row.peer === id);
  if (person) openPeer(id, person.display_name || person.name || 'عضو');
}

function inboxHTML() {
  const query = byId('search').value.trim().toLowerCase();
  const rows = inbox.filter(row => [row.name, row.preview].join(' ').toLowerCase().includes(query));
  if (!rows.length) return `<p class="empty">${!inboxLoaded ? 'جارٍ تحميل المحادثات…' : query ? 'لا توجد محادثة مطابقة.' : 'لا توجد محادثات بعد. اختر عضواً من الدليل لبدء محادثة.'}</p>`;
  return rows.map(row => `<button type="button" class="thread" data-click="chatStart" data-arg="${esc(row.peer)}"><strong>${esc(row.name || 'عضو')}</strong>${row.unread ? `<span class="pill urgent">${Number(row.unread)} جديدة</span>` : ''}<small>${dateTime(row.sent)}</small><div>${esc(row.preview)}</div></button>`).join('');
}

const privacyNote = '<p class="muted">عند الحظر تُبلّغ الإدارة بهوية الطرفين دون نصوص. عند الإبلاغ يطّلع المشرف على الرسالة المحددة فقط. تجنّب مشاركة بيانات المرضى والمعلومات الحساسة.</p>';

const listPage = () => `<section class="card chat"><div class="between"><h2>الرسائل المهنية</h2>${button('＋ مراسلة عضو', 'section', { arg: 'people', cls: 'mini' })}</div>${privacyNote}
  <p id="chatError" class="error" role="status"></p><div id="chatInbox">${inboxHTML()}</div>
  <h3>الإدارة</h3>${button('مراسلة الإدارة مباشرة', 'supportOpen', { cls: 'alt' })}
  <details id="supportBox" data-toggle="supportList"><summary>رسائل الإدارة ومنشوراتي المرفوضة<span id="supportCount">${unreadLabel()}</span></summary><div id="supportList"></div></details>
  <details data-toggle="blockedList"><summary>المحظورون</summary><div></div></details>
  ${button('تحديث الرسائل', 'chatRefresh')}</section>`;

const threadPage = () => `<section class="card chat"><div class="between"><h2>${esc(peerName)}</h2>${button('كل المحادثات', 'chatBack')}</div>${privacyNote}
  <p id="chatError" class="error" role="status"></p>
  <div class="between"><button type="button" id="chatOlder" class="alt mini" data-click="chatOlder" hidden>رسائل أقدم</button><button type="button" id="chatBlock" class="quiet mini" hidden></button></div>
  <div id="chatLog" class="log" role="log" tabindex="0">جارٍ التحميل…</div><p id="chatInfo" class="muted"></p>
  <form id="chatForm" hidden><label>رسالتك<textarea required maxlength="2000" rows="3" id="chatBody" placeholder="اكتب رسالة…" data-input="chatDraft">${esc(drafts.get(peer) || '')}</textarea></label><div class="form-actions"><button type="submit">إرسال</button>${button('تحديث الرسائل', 'chatRefresh', { cls: 'alt' })}</div></form></section>`;

function drawLog(log, past) {
  const nearEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
  const previousHeight = log.scrollHeight;
  const html = history.map(row => `<div class="bubble ${row.mine ? 'mine' : ''}"><div dir="auto">${esc(row.body)}</div><small>${esc(row.mine ? 'أنت' : peerName)} · ${dateTime(row.sent)}${row.mine ? (row.seen ? ' · قُرئت' : ' · أُرسلت') : ''}</small>${row.mine ? '' : button('إبلاغ عن الرسالة', 'chatReport', { arg: Number(row.id), cls: 'quiet mini' })}</div>`).join('') || 'ابدأ المحادثة برسالة مهنية.';
  if (log.lastHTML === html) return;
  const first = !log.lastHTML;
  log.innerHTML = log.lastHTML = html;
  if (past) log.scrollTop += log.scrollHeight - previousHeight;
  else if (nearEnd || first) log.scrollTop = log.scrollHeight;
}

function mergeThread(thread, past) {
  const { rows } = thread;
  if (past || !history.length || history[0].id >= rows[0]?.id) hasOlder = rows.length === pageSize;
  const gap = !past && history.length && rows.length && !history.some(row => row.id === rows[0].id);
  if (gap) {
    history = [];
    hasOlder = rows.length === pageSize;
  }
  history = [...new Map([...history, ...rows].map(row => [row.id, row])).values()].sort((a, b) => a.id - b.id);
}

function drawThreadControls(id, thread) {
  byId('chatOlder').hidden = !hasOlder;
  const form = byId('chatForm');
  form.hidden = !thread.allowed;
  form.onsubmit = send;
  form.querySelector('[type=submit]').disabled = sending.has(id);
  const block = byId('chatBlock');
  block.hidden = false;
  block.textContent = thread.blocked ? 'إلغاء الحظر' : 'حظر العضو';
  block.onclick = () => changeBlock(id, thread.blocked, block);
  byId('chatInfo').textContent = thread.allowed ? '' : thread.blocked ? 'حظرت هذا العضو.' : store.data.profile.privacy === 'private' ? 'فعّل ظهور ملفك للأعضاء للمراسلة.' : 'المراسلة غير متاحة حالياً.';
}

const canSee = log => {
  const box = log.getBoundingClientRect();
  return !document.hidden && document.hasFocus() && box.top < innerHeight && box.bottom > 0 && log.scrollHeight - log.scrollTop - log.clientHeight < 48;
};

async function refresh(past = false) {
  if (!store.member || document.hidden) return;
  const current = ++serial;
  const id = peer;
  const log = byId('chatLog');
  const live = () => current === serial && store.member && store.tab === 'messages' && id === peer;
  if (!live()) return;
  try {
    if (!id) {
      const rows = await rpc('inbox');
      if (!live()) return;
      if (!Array.isArray(rows)) throw new Error('inbox');
      inbox = rows;
      inboxLoaded = true;
      unread = rows.reduce((sum, row) => sum + Number(row.unread), 0);
      drawUnread();
      byId('chatInbox').innerHTML = inboxHTML();
      byId('chatError').textContent = '';
      return;
    }
    if (!log?.isConnected) return;
    const thread = await rpc('thread', { peer: id, before: past ? history[0]?.id : null });
    if (!live() || !log.isConnected) return;
    mergeThread(thread, past);
    drawLog(log, past);
    drawThreadControls(id, thread);
    byId('chatError').textContent = '';
    if (!past && canSee(log) && history.some(row => !row.mine && !row.seen)) {
      await rpc('read', { peer: id, through: history.at(-1).id });
      if (current !== serial) return;
      for (const row of history) if (!row.mine) row.seen = true;
      pulse();
    }
  } catch {
    if (current === serial && byId('chatError')) byId('chatError').textContent = 'تعذّر تحديث المحادثات. تحقق من الاتصال ثم أعد المحاولة.';
  }
}

async function send(event) {
  event.preventDefault();
  const id = peer;
  const started = generation;
  const body = byId('chatBody').value.trim();
  const submit = event.currentTarget.querySelector('[type=submit]');
  if (!body || !id || sending.has(id)) return;
  const last = pending.get(id);
  const nonce = last?.body === body ? last.nonce : crypto.randomUUID();
  pending.set(id, { body, nonce });
  sending.add(id);
  submit.disabled = true;
  try {
    if ((await rpc('send', { peer: id, body, nonce })) !== true) throw new Error('send');
    if (started !== generation) return;
    pending.delete(id);
    if (drafts.get(id)?.trim() === body) {
      drafts.delete(id);
      if (peer === id && byId('chatBody')) byId('chatBody').value = '';
    }
    if (peer === id && byId('chatLog')) byId('chatLog').lastHTML = null;
  } catch (error) {
    if (started === generation) notify(error.reason==='EX097' ? 'هذا الإجراء موقوف لحسابك. يمكنك مراسلة الإدارة للمراجعة.' : error.status === 429 ? 'انتظر دقيقة قبل إعادة المحاولة.' : 'تعذّر تأكيد الإرسال. احتفظنا بمسودتك حتى تعيد المحاولة.');
  } finally {
    if (started === generation) {
      sending.delete(id);
      submit.disabled = false;
      refresh();
    }
  }
}

async function changeBlock(id, undo, control, list) {
  if (!confirm(undo ? 'إلغاء حظر هذا العضو؟ سيظهر رفع الحظر للإدارة.' : 'إيقاف المراسلة بينكما؟ ستُبلّغ الإدارة بالحظر واسمَي الطرفين دون محتوى المحادثة.')) return;
  const started = generation;
  control.disabled = true;
  try {
    await rpc(undo ? 'unblock' : 'block', { peer: id });
    if (started !== generation) return;
    notify(undo ? 'أُلغي الحظر' : 'تم الحظر وإبلاغ الإدارة');
    if (list) await blocked(list);
    else await refresh();
  } catch {
    if (started === generation) notify('تعذّر تحديث الحظر. حاول مجدداً.');
  } finally {
    control.disabled = false;
  }
}

async function blocked(box) {
  const started = generation;
  box.textContent = 'جارٍ التحميل…';
  try {
    const rows = await rpc('blocked');
    if (started !== generation || !box.isConnected) return;
    box.textContent = rows.length ? '' : 'لم تحظر أي عضو.';
    for (const row of rows) {
      const line = add(box, 'div', row.name || 'عضو · ' + row.peer.slice(0, 8), { cls: 'between' });
      const undo = add(line, 'button', 'إلغاء الحظر', { cls: 'alt mini', click: () => changeBlock(row.peer, true, undo, box) });
    }
  } catch {
    box.textContent = 'تعذّر تحميل المحظورين. أغلق القائمة وافتحها مجدداً.';
  }
}

async function report({ node, arg }) {
  if (!peer || !confirm('إرسال هذه الرسالة وحدها مع اسمَي الطرفين وتاريخها إلى الإدارة للمراجعة؟ لا يؤدي الإبلاغ إلى الحظر تلقائياً.')) return;
  const started = generation;
  node.disabled = true;
  try {
    await rpc('report', { mid: Number(arg), peer });
    if (started !== generation) return;
    node.textContent = 'تم الإبلاغ';
    notify('وصل البلاغ إلى الإدارة');
  } catch {
    node.disabled = false;
    if (started === generation) notify('تعذّر الإبلاغ. حاول مجدداً.');
  }
}

const back = () => openPeer('', '');

export const chat = {
  page: () => (peer ? threadPage() : listPage()),
  reset, refresh, back, drawUnread, showCount,
  search: () => byId('chatInbox') && (byId('chatInbox').innerHTML = inboxHTML()),
};

export function setupChat() {
  // محادثة مفتوحة فقط. ما عداها يصل عبر النبضة المشتركة.
  setInterval(() => peer && store.tab === 'messages' && refresh(), 15000);
  document.addEventListener('visibilitychange', () => refresh());
}

actions('click', {
  chatStart: ({ arg }) => start(arg),
  chatBack: back,
  chatOlder: () => refresh(true),
  chatRefresh: () => refresh(),
  chatReport: report,
});
actions('input', { chatDraft: ({ value }) => drafts.set(peer, value) });
actions('toggle', { blockedList: ({ node }) => node.open && blocked(node.lastElementChild) });
