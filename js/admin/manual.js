import { byId } from '../core/dom.js';
import { contactTextProblem, content, hasContactText, phoneProblem, withContact } from '../shared/content.js';
import { parseContact } from '../shared/phone.js';
import { dayOf } from '../shared/time.js';

const showDays = { job: 14, shift: 14, investment: 30, news: 30, course: 21, science: 180, research: 180, org: 180 };
const addDays = (day, count) => dayOf(Date.parse(day + 'T12:00:00Z') + count * 86400000);

/** سبب رفض المادة، أو نص فارغ. قاعدة البيانات تطبق الشروط نفسها. */
function problem({ title, summary, area, url, date }, today) {
  if (title.length < 4) return 'اكتب عنواناً من 4 أحرف على الأقل.';
  if (summary.length < 8) return 'اكتب ملخصاً من 8 أحرف على الأقل.';
  if (hasContactText([title, summary, area].join(' '))) return contactTextProblem;
  if (!/^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\/[^\s<>]*$/.test(url)) return 'أدخل رابط المنشور كاملاً، ويبدأ بـ https://';
  if (date > today) return 'تاريخ النشر في المستقبل.';
  return '';
}

export function setupManual() {
  const form = byId('manualForm');
  const hint = document.createElement('small');
  hint.textContent = 'للوظائف والورديات والاستثمار، اكتب وصفًا موجزًا ثم ضع كل تفصيل في سطر مثل «الدوام: صباحي» أو «العنوان: قرب الحديقة». ستتمكن من تحرير الحقول ومعاينة البطاقة قبل النشر. لا تضع رقم إدارة المجموعة.';
  form.elements.namedItem('summary').after(hint);
  const field = name => form.elements.namedItem(name).value.trim();
  form.elements.namedItem('date').value = dayOf(Date.now());
  form.onsubmit = async event => {
    event.preventDefault();
    const status = byId('manualStatus');
    const today = dayOf(Date.now());
    const item = Object.fromEntries(['kind', 'title', 'area', 'summary', 'url', 'date'].map(name => [name, field(name)]));
    item.until = addDays(item.date, showDays[item.kind]);
    const typed = withContact.includes(item.kind) ? field('phone') : '';
    item.phone = parseContact(typed);
    const reason = problem(item, today) || (typed && !item.phone ? phoneProblem : '') || (item.until < today ? 'مضت مدة عرض هذه المادة. استخدم منشوراً أحدث.' : '');
    status.textContent = reason;
    if (reason) return;
    const added = await content.importBatch([item]);
    if (added === null) return void (status.textContent = 'تعذّرت الإضافة. تحقق من الجلسة والاتصال ثم أعد المحاولة.');
    status.textContent = added ? 'أُضيفت إلى «بانتظار المراجعة». راجعها أدناه ثم انشرها.' : 'هذه المادة موجودة مسبقاً.';
    if (!added) return;
    const { kind } = item;
    form.reset();
    form.elements.namedItem('kind').value = kind;
    form.elements.namedItem('date').value = today;
  };
}
