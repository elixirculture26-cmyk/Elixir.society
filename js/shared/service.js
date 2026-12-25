import { host, rpc } from '../core/host.js';
import { byId, button, esc, isId } from '../core/dom.js';
import { closeModal, notify, openModal } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { base } from '../core/config.js';
import { stampOf } from './time.js';

const service = (op, args) => rpc('elixir_service75', op, args);
const decisions = { open: 'قيد المراجعة', accepted: 'مقبول', dismissed: 'مرفوض' };
const reasons = {
  claim: ['تأكيد ملكية الإعلان', 'تصحيح تفاصيل الإعلان', 'طلب سحب الإعلان'],
  report: ['الفرصة منتهية', 'معلومات غير دقيقة', 'احتيال أو تضليل', 'انتهاك الخصوصية', 'محتوى غير مناسب', 'سبب آخر'],
};

let queue = [];
let serial = 0;
let timer;

export function showReportForm(verb, kind, id) {
  const claim = verb === 'claim';
  openModal(`<form id="caseForm"><h2>${claim ? 'طلب إثبات ملكية الإعلان' : 'إبلاغ عن إعلان أو منشور'}</h2>
    <p>${claim ? 'يظهر اسمك ومعرّف حسابك للإدارة للتحقق. يمكنك طلب التصحيح أو السحب. لا ينتقل إليك التحكم بالإعلان تلقائياً.' : 'يراجع المدير البلاغ دون عرض اسمك في قائمته. لا يُحذف الإعلان تلقائياً.'}</p>
    <label>نوع الطلب<select id="caseReason">${reasons[verb].map(text => `<option>${text}</option>`).join('')}</select></label>
    <label>${claim ? 'اذكر صلتك بالجهة وما يتيح التحقق من طلبك' : 'تفاصيل تساعد على المراجعة'}<textarea id="caseNote" rows="4" maxlength="500" ${claim ? 'required' : ''}></textarea></label>
    <small>لا ترسل وثائق أو بيانات حساسة.</small><p role="status" id="caseStatus"></p>
    <div class="form-actions"><button>إرسال للإدارة</button>${button('إلغاء', 'closeModal', { cls: 'alt' })}</div></form>`);
  const form = byId('caseForm');
  const status = byId('caseStatus');
  form.onsubmit = async event => {
    event.preventDefault();
    const note = byId('caseNote').value.trim();
    const reason = byId('caseReason').value;
    if ((claim || reason === 'سبب آخر') && note.length < 6) {
      status.textContent = 'أضف تفاصيل كافية للمراجعة.';
      return;
    }
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const result = await service(verb, { kind, id, reason, note });
      if (form !== byId('caseForm')) return;
      closeModal();
      notify(result.created ? 'وصل الطلب للإدارة. تابعه في «بلاغاتي وطلباتي».' : 'لديك طلب مفتوح لهذا الإعلان.');
    } catch {
      status.textContent = 'تعذّر تأكيد الإرسال. راجع طلباتك واتصالك.';
      submit.disabled = false;
    }
  };
}

function card(row) {
  const { admin } = host;
  const claim = row.verb === 'claim';
  const link = admin && /^https:\/\/[^\s]+$/.test(row.url || '') ? `<a target="_blank" rel="noopener noreferrer" href="${esc(row.url)}">المصدر الأصلي ↗</a>` : '';
  const decide = admin && row.decision === 'open' && isId(row.id)
    ? `<div class="row">${button(claim ? 'تأكيد بعد التحقق' : 'قبول البلاغ', 'decideCase', { arg: 'accepted', extra: row.id, cls: 'mini' })}${button('رفض', 'decideCase', { arg: 'dismissed', extra: row.id })}</div>` : '';
  return `<article class="ticket"><small>${claim ? 'طلب ملكية' : 'بلاغ'} · ${esc(stampOf(row.created))} · ${esc(decisions[row.decision])}</small><h3>${esc(row.title)}</h3>
    ${admin && claim ? `<p>صاحب الطلب · ${esc(row.claimant)}</p><small dir="ltr">${esc(row.account)}</small>` : ''}
    <p><b>${esc(row.reason)}</b></p><p>${esc(row.note)}</p>
    ${admin ? `<details><summary>استعراض المحتوى</summary><p>${esc(row.body)}</p>${link}</details>` : ''}
    ${row.decided ? `<small>القرار · ${esc(stampOf(row.decided))}</small>` : ''}${decide}</article>`;
}

async function showMine() {
  openModal(`<h2>بلاغاتي وطلباتي</h2><p>الطلبات المفتوحة وقرارات آخر 90 يوماً. القرار لا يغيّر الإعلان أو صلاحياته تلقائياً.</p><div id="myCases">جارٍ التحميل…</div>${button('إغلاق', 'closeModal', { cls: 'alt' })}`);
  const root = byId('myCases');
  try {
    root.innerHTML = (await service('mine')).map(card).join('') || 'لا توجد طلبات.';
  } catch {
    root.textContent = 'تعذّر تحميل الطلبات.';
  }
}

const boxes = [['reports', 'report'], ['claims', 'claim']];

function drawQueue() {
  for (const [id, verb] of boxes) {
    const rows = queue.filter(row => row.verb === verb);
    const open = rows.filter(row => row.decision === 'open');
    const past = rows.filter(row => row.decision !== 'open');
    byId(id + 'Count').textContent = open.length;
    byId(id).innerHTML = (open.map(card).join('') || '<p>لا توجد طلبات مفتوحة.</p>') +
      `<details><summary>قرارات آخر 90 يوماً · ${past.length}</summary>${past.map(card).join('')}</details>`;
  }
}

function drawCapacity(data) {
  const megabytes = Number(data.bytes) / 1000000;
  const percent = megabytes / 5;
  if (!Number.isFinite(megabytes)) throw new Error('capacity');
  const level = data.readonly ? 'الكتابة متوقفة' : percent >= 90 ? 'تحذير عاجل · راجع السعة الآن' : percent >= 75 ? 'تنبيه · خطط للتوسعة' : 'ضمن الحد المرجعي';
  const tone = data.readonly || percent >= 90 ? 'red' : percent >= 75 ? 'amber' : '';
  const project = new URL(base).hostname.split('.')[0];
  byId('capacity').innerHTML = `<div class="meter ${tone}"><b>${level}</b><p dir="ltr">${megabytes.toFixed(1)} / 500 MB · ${percent.toFixed(1)}%</p><progress max="100" value="${Math.min(100, percent)}"></progress></div>
    <small>حجم قاعدة التطبيق فقط. تنبيه عند 75% و90% من مرجع الخطة المجانية. القرص وسجلات الكتابة لها استهلاك مستقل.</small>
    <a href="https://supabase.com/dashboard/project/${esc(project)}/reports/database" target="_blank" rel="noopener">مراجعة القرص في Supabase ↗</a>`;
}

async function refresh() {
  if (!host.admin || !host.signedIn()) return;
  const current = ++serial;
  const loadQueue = service('queue').then(rows => {
    if (current !== serial) return;
    queue = rows;
    drawQueue();
  }).catch(() => {
    if (current !== serial) return;
    for (const [id] of boxes) {
      byId(id).textContent = 'تعذّر جلب الطلبات.';
      byId(id + 'Count').textContent = '—';
    }
  });
  const loadCapacity = service('capacity').then(data => {
    if (current === serial) drawCapacity(data);
  }).catch(() => {
    if (current === serial) byId('capacity').textContent = 'تعذّر قياس السعة. تحقّق من لوحة Supabase.';
  });
  await Promise.all([loadQueue, loadCapacity]);
}

async function decide({ node, arg, extra }) {
  if (!confirm('تسجيل القرار لهذا الطلب فقط؟ لا يغيّر القرار حالة الإعلان أو صلاحياته.')) return;
  node.disabled = true;
  try {
    await service(arg, { id: extra });
  } catch {
    if (host.signedIn()) notify('تحقق من حالة الطلب ثم أعد المحاولة.');
  }
  refresh();
}

function start() {
  clearInterval(timer);
  refresh();
  timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, 300000);
}

function reset() {
  serial++;
  queue = [];
  clearInterval(timer);
  if (host.admin) for (const id of ['capacity', 'reports', 'claims']) byId(id).replaceChildren();
}

actions('click', {
  myCases: showMine,
  refreshCases: refresh,
  decideCase: decide,
  reportPost: ({ arg }) => showReportForm('report', 'post', arg),
});

export const cases = { start, reset };
