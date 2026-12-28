import {offerHTML,offerEditor,readOffer} from './opportunity.js';
import { host, rpc } from '../core/host.js';
import { byId, button, esc, isId } from '../core/dom.js';
import { siteUrl } from '../core/config.js';
import { actions } from '../core/actions.js';
import { notify } from '../core/overlay.js';
import { contactHTML, parseContact } from './phone.js';
import { dayOf, stampOf } from './time.js';
import { showReportForm } from './service.js';

const kinds = { job: 'وظائف', shift: 'ورديات', investment: 'استثمار', org: 'مؤسسات', science: 'معرفة صيدلانية', research: 'أبحاث', course: 'دورات', news: 'أخبار' };
const kindTags = { job: 'فرصة عمل', shift: 'وردية', investment: 'استثمار وبيع', org: 'مؤسسة', science: 'معلومة صيدلانية', research: 'بحث علمي', course: 'دورة أو فعالية', news: 'خبر' };
const stages = { pending: 'بانتظار المراجعة', published: 'منشور', archived: 'مؤرشف', expired: 'منتهي' };
const sourceLabels = { job: 'تفاصيل التقديم لدى المصدر', shift: 'تفاصيل الوردية لدى المصدر', course: 'التسجيل لدى المصدر', research: 'قراءة البحث', science: 'قراءة المرجع', investment: 'مراجعة الإعلان الأصلي' };
const feedNames = { jobs: 'الوظائف والورديات', property: 'الاستثمار', news: 'الأخبار والدورات', papers: 'العلوم والأبحاث' };
const sectionKinds = { jobs: ['job', 'shift'], invest: ['investment'], library: ['science'], orgs: ['org'], courses: ['course'], research: ['research'] };
const offers = ['job', 'shift', 'investment'];
export const withContact = [...offers, 'course'];
/** نص يحوي رقماً أو رابطاً أو حساباً. قاعدة البيانات ترفضه في العنوان والملخص. */
export const hasContactText = text => /@|[0-9٠-٩]{8}|https?:\/\//.test(text);
export const contactTextProblem = 'احذف الأرقام والروابط والحسابات من العنوان والملخص، وضع رقم الهاتف في خانة «رقم التواصل».';
export const phoneProblem = 'رقم التواصل غير صحيح. اكتب مثلاً 09XXXXXXXX أو 011XXXXXXX أو رقماً دولياً مع رمز البلد.';
const confirmations = {
  publish: 'هل راجعت المصدر ودقة الملخص وصلاحية العرض وحق عرضه؟ تأكد أن رقم التواصل، إن وُجد، لصاحب الإعلان. سيظهر للأعضاء.',
  archive: 'أرشفة هذه المادة؟',
};
const doneMessages = {
  save: 'حُفظت في «محفوظاتي».', unsave: 'أُلغي الحفظ.', list: '', review: '',
};
const failed = 'تعذّر التحديث.';

let rows = [];
let runs = '';
let message = '';
let serial = 0;
let waiting = false;
let kind = '';
let view = 'all';
let focused = '';
let loadedAt = 0;
const freshFor = 300000;
const pageSize = 20;
let limit = pageSize;

const query = () => byId(host.admin ? 'editorQuery' : 'search').value.trim().toLowerCase();
const matchesQuery = (row, text) => [row.title, row.summary, row.area, row.url].join(' ').toLowerCase().includes(text);
const isSaved = row => row.flags?.includes('save');

function repaint() {
  const root = byId(host.admin ? 'editorList' : 'externalContent');
  if (root) root.innerHTML = page();
}

function reset() {
  serial++;
  rows = [];
  runs = message = kind = focused = '';
  view = 'all';
  waiting = false;
  loadedAt = 0;
  limit = pageSize;
  if (host.admin) {
    byId('editorList').innerHTML = '';
    byId('editorQuery').value = '';
    byId('batchFile').value = '';
  }
}

const day = value => `<bdi class="nowrap" dir="ltr">${esc(value)}</bdi>`;
const runLine = run =>
  `${esc(feedNames[run.feed])} · ${stampOf(run.ran_at)} · ${run.result === 'ok' ? 'الجديد ' + Number(run.added) + '، المتعذر ' + Number(run.skipped) : 'تعذّر الجلب'}`;

/** ينفّذ عملية ويحدّث القائمة. يعيد عدد المواد المضافة، أو null عند الفشل. */
async function run(op, args = {}) {
  if (waiting) return null;
  const current = ++serial;
  waiting = true;
  message = 'جارٍ التحديث…';
  repaint();
  try {
    const data = await rpc('elixir_content_v7', op, args);
    if (current !== serial) return null;
    if (data?.items === null && Array.isArray(data.flags)) {
      rows = rows.map(row => (row.id === args.id ? { ...row, flags: data.flags } : row));
      message = doneMessages[op] ?? 'تم التحديث.';
      return 0;
    }
    if (!Array.isArray(data?.items)) throw new Error('items');
    loadedAt = Date.now();
    const inDamascus = row => Number(/دمشق/.test(row.area));
    rows = data.items.sort((a, b) => inDamascus(b) - inDamascus(a));
    if (host.admin) runs = (data.runs || []).map(runLine).join('<br>') || 'لم يصل أي جمع تلقائي بعد. تحقق من صفحة Actions في GitHub.';
    message = op === 'import' ? `أضيفت ${Number(data.inserted)} مسودات جديدة. تم تجاوز المكرر والمنتهي.` : doneMessages[op] ?? 'تم التحديث.';
    return Number(data.inserted) || 0;
  } catch (error) {
    if (current !== serial) return null;
    message = error.reason==='PT409' && host.admin ? 'راجع تنبيه الإعلان في المراقبة الذكية قبل اعتماده.' : failed + (host.admin ? ' تحقّق من الاتصال وتنفيذ Elixir-Content.sql وصلاحية الجلسة والبيانات.' : ' تحقّق من اتصالك ثم أعد المحاولة.');
    if (op === 'review' || op === 'list') rows = [];
    return null;
  } finally {
    if (current === serial) {
      waiting = false;
      repaint();
    }
  }
}

const load = () => run(host.admin ? 'review' : 'list');
/** أول المواد فقط، مع زر لعرض بقيتها. */
const cards = items => items.slice(0, limit).map(card).join('') + (items.length > limit ? button(`عرض المزيد · بقي ${items.length - limit}`, 'content', { arg: 'more', cls: 'alt wide' }) : '');

const control = (action, label, arg = '', selected = false) =>
  button(esc(label), 'content', { arg: action, extra: arg, cls: 'mini' + (selected ? '' : ' alt'), attrs: (waiting ? 'disabled ' : '') + (action === 'view' || action === 'kind' ? `aria-pressed="${selected}"` : '') });

function sourceLink(row) {
  try {
    const url = new URL(row.url);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return `<a class="source" rel="noopener noreferrer nofollow" target="_blank" href="${esc(url.href)}">${sourceLabels[row.kind] || 'فتح المصدر'} ↗ <bdi>${esc(url.hostname)}</bdi></a>`;
  } catch {
    return '';
  }
}

function summaryHTML(text) {
  return String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const fact = line.match(/^([^:：]{2,26})[:：]\s*(.+)$/);
    return fact ? `<div class="fact"><b>${esc(fact[1])}</b><span>${esc(fact[2])}</span></div>` : `<p>${esc(line)}</p>`;
  }).join('');
}

function shareHTML(row) {
  const url = siteUrl + '#item=' + row.id;
  const title = 'Elixir · ' + row.title;
  return `<details class="share"><summary>مشاركة</summary><div class="row">
    <a target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${encodeURIComponent(title + ' ' + url)}">واتساب</a>
    <a target="_blank" rel="noopener noreferrer" href="https://t.me/share/url?url=${encodeURIComponent(url)}&amp;text=${encodeURIComponent(title)}">تليغرام</a></div>
    <small>يفتح الرابط داخل Elixir بعد تسجيل الدخول.</small></details>`;
}

function editorTools(row) {
  let tools = '';
  const prepared=!offers.includes(row.kind)||(/^عن الفرصة: .{8,}/u.test(row.summary)&&/\nالمنطقة: .+/u.test(row.summary));
  if (row.stage === 'pending' && prepared) tools += control('publish', 'اعتماد ونشر', row.id, true);
  if (['pending', 'published'].includes(row.stage)) {
    const phone = withContact.includes(row.kind) ? `<label>رقم التواصل (اختياري)<input id="phone-${row.id}" type="tel" dir="ltr" maxlength="24" value="${esc(row.phone || '')}" placeholder="09XXXXXXXX"></label>` : '';
    const template=offers.includes(row.kind);
    const description=template?offerEditor(row):`<label>الملخص<textarea rows="4" id="body-${row.id}" maxlength="800">${esc(row.summary)}</textarea></label>`;
    if(template&&row.stage==='pending'&&!prepared)tools+='<small>حرّر صياغة الفرصة واحفظها قبل الاعتماد.</small>';
    tools += `<details data-input="previewOffer" data-extra="${row.id}"><summary>${row.stage === 'pending' ? 'تحرير المسودة' : 'تعديل الإعلان المنشور'}</summary>${template&&row.stage==='pending'?(host.aiTools?.(row)||''):''}<label>العنوان<input id="title-${row.id}" value="${esc(row.title)}" maxlength="145"></label>${description}${phone}${template?`<h4>معاينة قبل الحفظ</h4><div class="card" id="preview-${row.id}">${offerHTML(row)}</div>`:''}${control('edit', 'حفظ التحرير', row.id)}</details>`;
  }
  if (['pending', 'published'].includes(row.stage)) tools += control('archive', 'أرشفة', row.id);
  if (row.stage === 'archived') tools += control('restore', 'إعادة للمراجعة', row.id);
  return tools;
}

function memberTools(row) {
  const flags = row.flags || [];
  let tools = isSaved(row) ? control('unsave', 'إلغاء الحفظ', row.id) : control('save', 'حفظ', row.id, true);
  if (!flags.includes('report')) tools += control('report', 'إبلاغ', row.id);
  if (offers.includes(row.kind)) tools += flags.includes('claim') ? '<span class="muted">طلب الملكية قيد المراجعة</span>' : control('claim', 'أنا صاحب الإعلان', row.id);
  return tools;
}

function card(row) {
  const offer=offers.includes(row.kind);
  const checked = row.automatic ? ` · تم التحقق ${day(row.checked)} · إغلاق التقديم ${day(row.closing)}` : '';
  return `<article class="card publication ${esc(row.kind)}"><header><strong>${esc(kindTags[row.kind])}</strong>${offer?'':'<span>'+esc(row.area)+'</span>'}</header>
    ${offer ? offerHTML(row) : `<h3>${esc(row.title)}</h3>${summaryHTML(row.summary)}`}
    ${offers.includes(row.kind) ? '<p class="caution">تأكد من استمرار العرض وشروطه لدى المصدر، ولا تدفع أي مبلغ قبل التحقق. لا يتوفر الحجز أو الدفع هنا.</p>' : ''}${!offer && withContact.includes(row.kind) ? contactHTML(row.phone) : ''}${sourceLink(row)}
    <small>${esc(host.admin ? stages[row.stage] : 'مصدر خارجي')} · تاريخ المصدر ${row.date ? day(row.date) : 'غير محدد'} · آخر يوم للعرض ${day(row.until)}${checked}</small>
    <div class="row">${host.admin ? editorTools(row) : memberTools(row)}</div>${host.admin ? '' : shareHTML(row)}</article>`;
}

function updateSourceCount(valid) {
  const count = byId('sourceCount');
  if (!count) return;
  const total = stage => valid.filter(row => row.stage === stage).length;
  count.textContent = waiting ? '…' : message.startsWith(failed) ? '—' : `${total('published')} منشور · ${total('pending')} للمراجعة`;
}

export function page() {
  const text = query();
  const section = host.section();
  const status = `<p role="status">${esc(message)}</p>`;
  const allowed = sectionKinds[section];
  const visible = rows.filter(row => isId(row.id) && Object.hasOwn(kinds, row.kind) && (host.admin || row.until >= dayOf(Date.now())));

  if (focused && section === 'discover') {
    const found = visible.find(row => row.id === focused);
    return `<div class="between section-head"><b>مادة مشتركة</b>${control('back', 'كل المختارات')}</div>` +
      (found ? card(found) : `<p role="status">${esc(message || 'المادة غير متاحة أو انتهى عرضها.')}</p>`);
  }
  if (section === 'feed') {
    const found = visible.filter(row => host.feedAccepts(row.kind) && matchesQuery(row, text));
    return status + (found.length ? `<h2>مختارات Elixir · ${found.length}</h2>` + cards(found) : '');
  }

  const savedJobs = host.savedJobs?.() ?? false;
  const savedOnly = savedJobs || section === 'saved';
  const valid = visible.filter(row => (!allowed || allowed.includes(row.kind)) && (!savedOnly || isSaved(row)));
  const inView = (row, name) => name === 'all' || (host.admin ? row.stage === name : isSaved(row));
  const items = valid.filter(row => inView(row, view) && (savedJobs || !kind || row.kind === kind) && matchesQuery(row, text));

  if (savedJobs) return '<h2>محفوظات المصادر الخارجية</h2>' + status + cards(items);
  if (host.admin) {
    const rank = { pending: 0, published: 1, expired: 2, archived: 3 };
    items.sort((a, b) => rank[a.stage] - rank[b.stage]);
    updateSourceCount(valid);
  }

  const views = section === 'saved' ? { all: 'المواد المحفوظة' } : host.admin ? { all: 'الكل', ...stages } : { all: 'الكل', saved: 'محفوظاتي' };
  const viewButtons = Object.entries(views).map(([name, label]) => control('view', `${label} · ${valid.filter(row => inView(row, name)).length}`, name, name === view)).join('');
  const kindOptions = Object.entries(kinds).filter(([name]) => !allowed || allowed.includes(name));
  const kindButtons = kindOptions.length > 1 ? [['', 'كل الأقسام'], ...kindOptions].map(([name, label]) => control('kind', label, name, name === kind)).join('') : '';
  return (host.admin ? `<details class="card"><summary>آخر جمع آلي بتوقيت دمشق</summary><p>${runs}</p></details>` : '') +
    `<section class="section-head"><div class="between"><h2>${host.admin ? `المعروض ${items.length} من ${valid.length}` : `مختارات Elixir · ${items.length}`}</h2>${control('refresh', 'تحديث')}</div>
    <div class="row filters">${viewButtons}</div>${kindButtons ? `<div class="row filters">${kindButtons}</div>` : ''}${status}</section>` +
    (cards(items) || (waiting || message ? '' : '<section class="card empty">لا توجد مواد مطابقة حالياً.</section>'));
}

/** يفحص التعديل قبل إرساله، فيبقى النص في مكانه إذا احتاج إلى تصحيح. */
function saveEdit(row) {
  const title=byId('title-'+row.id).value.trim();
  const typed = byId('phone-' + row.id)?.value.trim() || '';
  const phone = parseContact(typed);
  const draft=offers.includes(row.kind)?readOffer(row,byId('title-'+row.id).closest('details'),title,phone):null;
  if(draft?.issue)return notify(draft.issue);
  const summary=draft?.summary??byId('body-'+row.id).value;
  if (hasContactText(title + ' ' + summary)) return notify(contactTextProblem);
  if (typed && !phone) return notify(phoneProblem);
  return run('edit', { id: row.id, version: row.version, title, summary, phone });
}

function act({ arg: op, extra: value }) {
  if (op === 'refresh') return load();
  if (op === 'back') {
    focused = '';
    return repaint();
  }
  if (op === 'more') {
    limit += pageSize;
    return repaint();
  }
  if (op === 'view' || op === 'kind') {
    limit = pageSize;
    if (host.admin && !waiting && !message.startsWith(failed)) message = '';
    if (op === 'kind') kind = value;
    else {
      view = value;
      if (host.admin) {
        kind = '';
        byId('editorQuery').value = '';
      }
    }
    return repaint();
  }
  const row = rows.find(item => item.id === value);
  if (!row) return;
  if (op === 'claim' || op === 'report') return showReportForm(op, 'item', value);
  if (op === 'edit') return saveEdit(row);
  if(op==='publish'&&byId('title-'+value)?.closest('details')?.dataset.dirty)return notify('احفظ تغييراتك قبل اعتماد الفرصة.');
  if (confirmations[op] && !confirm(confirmations[op])) return;
  return run(op, { id: value, version: row.version, lean: true });
}

async function importFile({ node }) {
  const file = node.files[0];
  if (!file) return;
  const current = serial;
  try {
    if (file.size > 500000) throw new Error('size');
    const batch = JSON.parse(await file.text());
    if (!Array.isArray(batch) || batch.length > 100) throw new Error('batch');
    if (current === serial) await run('import', { batch });
  } catch {
    message = 'اختر ملف JSON يحوي حتى 100 مسودة.';
    repaint();
  } finally {
    node.value = '';
  }
}

/** يجلب المواد إذا مضت مدة على آخر جلب، أو دائماً مع force. */
function refresh(force = false) {
  if (force || Date.now() - loadedAt > freshFor) return load();
}

function route(section) {
  if (section !== 'discover') focused = '';
  kind = '';
  view = 'all';
  limit = pageSize;
  repaint();
  return refresh();
}

actions('click', { content: act });
actions('input', { contentQuery: repaint, previewOffer:({node,extra})=>{
 const row=rows.find(item=>item.id===extra);
 if(!row||!offers.includes(row.kind))return;
 node.dataset.dirty='true';
 const draft=readOffer(row,node,byId('title-'+extra).value.trim(),byId('phone-'+extra).value);
 byId('preview-'+extra).innerHTML=draft.html+(draft.issue?'<p role="status">'+esc(draft.issue)+'</p>':'');
} });
actions('change', { contentImport: importFile });

export const content = { page, load, refresh, repaint, reset, route, importBatch: batch => run('import', { batch }), focus: id => { focused = id; } };
