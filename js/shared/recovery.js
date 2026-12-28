import {passwordProblem} from '../core/password101.js';
import { captchaProblem, withCaptcha } from '../core/captcha.js';
import { http } from '../core/http.js';
import { siteUrl } from '../core/config.js';
import { byId } from '../core/dom.js';

const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);

/** هل فُتحت الصفحة من رابط استعادة كلمة المرور؟ */
export const recovering =
  hash.get('type') === 'recovery' || query.get('type') === 'recovery' || [hash, query].some(p => p.get('error_code') === 'otp_expired');

let token = recovering ? hash.get('access_token') : null;
let busy = false;
let dialog;

const auth = (path, method, body, bearer) => http('/auth/v1/' + path, { method, body, bearer, timeout: 20000 });

function close() {
  if (busy) return;
  token = null;
  dialog.close();
  dialog.replaceChildren();
  if (recovering) location.replace(location.pathname);
}

function view(title, body, { back = true } = {}) {
  dialog.innerHTML = `<h2 id="recoveryTitle" tabindex="-1"></h2>${body}<p class="error" role="alert" id="recoveryError"></p>
    <button class="link" type="button" id="recoveryBack">العودة لتسجيل الدخول</button>`;
  byId('recoveryTitle').textContent = title;
  byId('recoveryBack').hidden = !back;
  byId('recoveryBack').onclick = close;
  if (!dialog.open) dialog.showModal();
  byId('recoveryTitle').focus();
}

function errorText(error) {
  const captcha = captchaProblem(error);
  if (captcha) return captcha;
  if (error.status === 429) return 'طلبات كثيرة. انتظر قليلاً ثم حاول مجدداً.';
  if (error.reason === 'same_password') return 'اختر كلمة مختلفة عن السابقة.';
  if (error.reason === 'weak_password') return 'اختر كلمة أطول تجمع حروفاً وأرقاماً ورموزاً.';
  if (error.status) return 'تعذّر إتمام الطلب. تحقق من البيانات أو اطلب رابطاً جديداً.';
  return 'تعذّر تأكيد النتيجة. تحقق من اتصالك ومن بريدك قبل المحاولة مجدداً.';
}

function onSubmit(task) {
  byId('recoveryForm').onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const submit = byId('recoverySend');
    busy = submit.disabled = true;
    byId('recoveryError').textContent = 'جارٍ تنفيذ الطلب…';
    try {
      await task();
    } catch (error) {
      if (token && [401, 403].includes(error.status)) expired();
      else byId('recoveryError').textContent = errorText(error);
    } finally {
      busy = submit.disabled = false;
    }
  };
}

function ask() {
  token = null;
  view('استعادة كلمة المرور', `<p>أدخل بريد حسابك في Elixir وسنرسل إليه رابطاً لتعيين كلمة مرور جديدة.</p>
    <form id="recoveryForm"><label for="recoveryMail">البريد الإلكتروني</label><input id="recoveryMail" type="email" dir="ltr" autocomplete="email" required><div id="recoveryCaptcha" class="captcha"></div><button id="recoverySend">إرسال رابط الاستعادة</button></form>`);
  byId('recoveryMail').value = byId('mail').value.trim();
  onSubmit(async () => {
    const body = await withCaptcha(byId('recoveryCaptcha'), { email: byId('recoveryMail').value.trim() });
    await auth('recover?redirect_to=' + encodeURIComponent(siteUrl), 'POST', body);
    view('تحقّق من بريدك', '<p>إذا كان البريد مسجلاً، سيصلك رابط الاستعادة. افتح أحدث رسالة وتحقق من مجلد الرسائل غير المرغوب فيها. لا تشارك الرابط مع أحد.</p>');
  });
}

function expired() {
  token = null;
  view('تعذّر استخدام الرابط', '<p>قد يكون الرابط ناقصاً أو منتهي الصلاحية أو سبق استخدامه.</p><button type="button" id="recoveryAgain">طلب رابط جديد</button>');
  byId('recoveryAgain').onclick = ask;
}

async function change() {
  if (!token || hash.has('error') || query.has('error')) return expired();
  view('التحقق من الرابط', '<p>يرجى الانتظار…</p>');
  let user;
  try {
    user = await auth('user', 'GET', undefined, token);
  } catch (error) {
    if (!token) return;
    if ([401, 403].includes(error.status)) return expired();
    view('تعذّر التحقق من الرابط', '<button type="button" id="recoveryRetry">إعادة المحاولة</button>');
    byId('recoveryRetry').onclick = change;
    return;
  }
  if (!token) return;
  if (!user?.email) return expired();
  view('تعيين كلمة مرور جديدة', `<p>تأكد أن هذا بريدك قبل المتابعة</p><p id="recoveryWho" dir="ltr"></p>
    <form id="recoveryForm"><label for="recoveryNew">كلمة جديدة من 12 محرفاً على الأقل</label><input id="recoveryNew" type="password" dir="ltr" minlength="12" autocomplete="new-password" required>
    <label for="recoveryRepeat">تأكيد كلمة المرور</label><input id="recoveryRepeat" type="password" dir="ltr" autocomplete="new-password" required><button id="recoverySend">حفظ كلمة المرور</button></form>`);
  byId('recoveryWho').textContent = user.email;
  revealToggle(byId('recoveryRepeat'), byId('recoveryNew'));
  onSubmit(async () => {
    const password = byId('recoveryNew').value;
    const issue=passwordProblem(password);
    if(issue)return void (byId('recoveryError').textContent=issue);
    if (password !== byId('recoveryRepeat').value) return void (byId('recoveryError').textContent = 'كلمتا المرور غير متطابقتين.');
    const updated = await auth('user', 'PUT', { password }, token);
    if (!updated.id || updated.id !== user.id) throw new Error('mismatch');
    auth('logout?scope=global', 'POST', undefined, token).catch(() => {});
    token = null;
    view('تم تغيير كلمة المرور', '<p>سجّل الدخول بكلمة المرور الجديدة.</p><a class="button" href="/">دخول الأعضاء</a><a class="button alt" href="/admin/">دخول الإدارة</a>', { back: false });
  });
}

/** زر إظهار كلمة المرور أو إخفائها بعد الحقل الأول. */
function revealToggle(input, ...others) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'link';
  toggle.textContent = 'إظهار كلمة المرور';
  toggle.onclick = () => {
    const show = input.type === 'password';
    for (const field of [input, ...others]) field.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
  };
  input.after(toggle);
}

export function setupRecovery() {
  if (recovering) history.replaceState(null, '', location.pathname);
  dialog = document.createElement('dialog');
  dialog.className = 'sheet narrow';
  dialog.setAttribute('aria-labelledby', 'recoveryTitle');
  dialog.oncancel = event => {
    event.preventDefault();
    close();
  };
  document.body.append(dialog);
  revealToggle(byId('pass'));
  byId('forgot').onclick = ask;
  if (recovering) change();
}
