import { byId, button, esc } from '../core/dom.js';
import { openModal,notify } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { store } from './store.js';
import { download } from './shell.js';

const join = (parts, separator = ' | ') => parts.filter(Boolean).join(separator);
const stopWords = new Set('the for and with from that are you our this will have must job years work required your who has في علي على الى الى عن هذا هذه لدى عمل او خبرة سنوات مطلوب شركة مجال ضمن يجب شرط للعمل تقديم قدرة'.split(' '));

/** كلمات دالّة فريدة بعد توحيد الهمزات وحذف التشكيل و«ال» التعريف. */
function keywords(text) {
  const normal = text.toLowerCase().normalize('NFKC').replace(/[أإآ]/g, 'ا').replace(/[ً-ْ]/g, '');
  const words = (normal.match(/[\p{L}\p{N}]+/gu) || []).map(word => word.replace(/^ال(?=.{3})/, ''));
  return [...new Set(words.filter(word => word.length >= 3 && !/^\p{N}+$/u.test(word) && !stopWords.has(word)))];
}

const completeness = value => [
  [5, value('name').split(/\s+/).length >= 2, 'الاسم الكامل'],
  [5, value('title').length >= 3, 'المسمى المستهدف'],
  [5, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email')), 'بريد صحيح الصيغة'],
  [5, /^[+()\d٠-٩ .-]+$/.test(value('phone')) && value('phone').replace(/[^\d٠-٩]/g, '').length >= 8, 'رقم هاتف للتواصل'],
  [10, value('summary').length >= 65 && value('summary').length <= 600, 'ملخص من 65 إلى 600 حرف'],
  [10, value('work').length >= 65, 'تفاصيل الخبرة أو التدريب العملي'],
  [5, /(?:19|20)\d{2}|[١٢][٠-٩]{3}/.test(value('work')), 'تاريخ الخبرة'],
  [5, /\d+\s*(?:%|٪|مرضى|وصفة|طلب|مريض|عبوة|موظف|patients|orders|prescriptions|staff|batches)/i.test(value('work')), 'نتائج رقمية موثّقة عند توفرها'],
  [10, value('edu').length >= 12, 'المؤهل والجهة المانحة'],
  [10, keywords(value('skills')).length >= 4, 'مهارات تخصصية متنوعة'],
  [5, value('lic').length >= 5, 'بيانات الترخيص أو الشهادات إن وجدت'],
  [5, value('lang').length >= 3, 'اللغات ومستوى الإتقان'],
];

/** حقول المحرر: [المفتاح، العنوان، القيمة، العنوان الإنجليزي للحقول الطويلة]. */
export function resumeFields() {
  const { member, data: { profile } } = store;
  const work = [...(profile.jobs || [])]
    .sort((a, b) => (+b.from || 0) - (+a.from || 0))
    .map(row => join([join([row.role, row.company, join([row.from, row.to], ' – ')]), row.description], '\n'));
  const studies = [join([profile.degree, profile.university, profile.year]), ...(profile.studies || []).map(row => join([row.degree, row.school, row.year]))];
  return [
    ['name', 'الاسم الكامل', profile.name], ['title', 'المسمى المستهدف', profile.role], ['city', 'المدينة والدولة', profile.city],
    ['email', 'البريد المهني', member.email], ['phone', 'الهاتف مع رمز البلد', ''],
    ['summary', 'الملخص المهني', profile.bio, 'Professional Summary'],
    ['work', 'الخبرة والتدريب العملي', join(work, '\n\n') || join([profile.role, profile.work]), 'Professional Experience'],
    ['edu', 'التعليم', join([...new Set(studies)], '\n'), 'Education'],
    ['lic', 'التراخيص المهنية والشهادات', profile.training, 'Licenses and Certifications'],
    ['skills', 'المهارات الفنية', profile.skills, 'Technical Skills'], ['lang', 'اللغات', profile.languages, 'Languages'],
    ['job', 'وصف الوظيفة للمقارنة فقط', '', 'Job description'],
  ];
}

const input = ([key, label, value, long]) => `<label>${label}${long
  ? `<textarea dir="auto" maxlength="8000" rows="${key === 'work' ? 7 : 3}" id="cv-${key}">${esc(value || '')}</textarea>`
  : `<input dir="auto" maxlength="180" id="cv-${key}" value="${esc(value || '')}">`}</label>`;

let draft='';
export const resetDraft94=()=>{draft='';};
export const applicationText=()=>draft||resumeFields().filter(([key,,v])=>v&&!['email','phone','job'].includes(key)).map(([,label,v])=>label+' — '+v).join('\n');
function openResume() {
  if (!store.member) return;
  let edited = false;
  const fields = resumeFields();
  const sections = fields.filter(([key, , , long]) => long && key !== 'job');
  openModal(`<section id="resumeEditor"><div class="between"><h2>سيرتي الذاتية</h2>${button('إغلاق', 'closeModal')}</div>
    <p>عدّل النسخة هنا ثم نزّلها قبل الإغلاق. تغييراتك محلية ومؤقتة. ابدأ بأحدث وظيفة، واكتب جهة العمل والفترة والإنجازات القابلة للقياس دون معلومات مرضى.</p>
    <label>لغة العناوين واتجاه الصفحة (دون ترجمة النص)<select id="cvLanguage"><option value="ar">العربية</option><option value="en">English</option></select></label>${fields.map(input).join('')}
    <div class="notice"><strong id="cvScore" aria-live="polite"></strong><progress id="cvBar" max="100"></progress><p>مؤشر إرشادي لاختبار اكتمال النص وتوافقه مع أنظمة ATS، وليس احتمال القبول أو نتيجة فحص من شركة توظيف. تُحسب الجودة من 80 نقطة وتحوّل إلى نسبة عند غياب وصف كافٍ. للمطابقة 20 نقطة عند إدخال وصف كافٍ.</p><div id="cvAdvice"></div></div>
    <p>راجع البيانات واحذف أي عبارة لا تنطبق عليك. عند الطباعة اختر حفظ بصيغة PDF وعطّل رؤوس الصفحة وتذييلاتها.</p>
    <div class="form-actions"><button type="button" id="cvApply94">استخدام للتقديم في هذه الجلسة</button><button type="button" id="cvPrint">طباعة / حفظ PDF</button><button type="button" class="alt" id="cvText">تنزيل نص TXT</button></div>
    <h3>معاينة السيرة</h3><article id="resume"></article></section>`, { guard: () => !edited || confirm('ستُفقد تعديلات السيرة غير المنزّلة. إغلاق المحرّر؟') });

  const value = key => byId('cv-' + key).value.trim();

  function drawPreview() {
    const english = byId('cvLanguage').value === 'en';
    const preview = byId('resume');
    preview.dir = english ? 'ltr' : 'rtl';
    preview.lang = english ? 'en' : 'ar';
    const line = text => (text ? `<p>${esc(text)}</p>` : '');
    const contact = join([esc(value('city')), ...['phone', 'email'].map(key => value(key) && `<bdi dir="ltr">${esc(value(key))}</bdi>`)]);
    preview.innerHTML = `<h1>${esc(value('name'))}</h1>${line(value('title'))}${contact ? `<p>${contact}</p>` : ''}` +
      sections.map(([key, label, , englishLabel]) => (value(key) ? `<h2>${english ? englishLabel : label}</h2>${line(value(key))}` : '')).join('');
  }

  function drawScore() {
    const checks = completeness(value);
    const base = checks.reduce((sum, [points, passed]) => sum + (passed ? points : 0), 0);
    const wanted = keywords(value('job'));
    const have = new Set(keywords(['title', ...sections.map(([key]) => key)].map(value).join(' ')));
    const missing = wanted.filter(word => !have.has(word));
    const comparable = wanted.length >= 5;
    const match = comparable ? Math.round(20 * (1 - missing.length / wanted.length)) : 0;
    const score = comparable ? base + match : Math.round((base * 100) / 80);
    byId('cvScore').textContent = (comparable ? 'التوافق التقديري مع الوظيفة' : 'جاهزية السيرة العامة') + ' · ' + score + '%';
    byId('cvBar').value = score;
    const comparison = comparable
      ? ` · تطابق الكلمات ${match}/20 (${wanted.length - missing.length} من ${wanted.length})${missing.length ? `<p>كلمات غير موجودة، أضف ما يطابق خبرتك فقط — ${esc(missing.slice(0, 16).join('، '))}</p>` : ''}`
      : ' · أدخل وصفاً يحوي خمس كلمات دالّة مختلفة على الأقل لتفعيل المطابقة.';
    byId('cvAdvice').innerHTML = `الاكتمال ${base}/80${comparison}<ul>${checks.filter(([, passed]) => !passed).map(([points, , label]) => `<li>${label} (+${points})</li>`).join('')}</ul>`;
  }

  const draw = () => {
    drawPreview();
    drawScore();
  };
  byId('resumeEditor').oninput = event => {
    if (event.target.id !== 'cvLanguage') edited = true;
    draw();
  };
  byId('cvApply94').onclick=()=>{
    draft=fields.filter(([k])=>!['phone','email','job'].includes(k)&&value(k)).map(([k,label])=>label+' — '+value(k)).join('\n');
    edited=false;notify('جُهزت نسخة للتقديم دون حقلي الهاتف والبريد. راجعها عند إرفاقها.');
  };
  byId('cvPrint').onclick = () => window.print();
  byId('cvText').onclick = () => {
    download('Elixir-CV.txt', ['\uFEFF' + byId('resume').innerText], 'text/plain;charset=utf-8');
    edited = false;
  };
  draw();
}

actions('click', { openResume });
