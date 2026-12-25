import { captchaProblem, withCaptcha } from '../core/captcha.js';
import { configured } from '../core/config.js';
import { byId } from '../core/dom.js';
import { http } from '../core/http.js';
import { actions } from '../core/actions.js';

const idleLimit = 30 * 60 * 1000;
let token = '';
let lastActivity = 0;

/** يتغير مع كل دخول أو خروج، فتتجاهل الطلبات المعلّقة نتائجها القديمة. */
export let epoch = 0;

const enterHooks = [];
const leaveHooks = [];
export const onEnter = hook => enterHooks.push(hook);
export const onLeave = hook => leaveHooks.push(hook);

export const signedIn = () => !!token;
export const message = text => { byId('feedback').textContent = text; };
export const api = (path, method = 'GET', body) => http(path, { method, body, bearer: token });

function reset() {
  epoch++;
  token = '';
  byId('identity').textContent = '';
  byId('mail').value = byId('pass').value = '';
  byId('login').hidden = false;
  byId('session').hidden = byId('panel').hidden = true;
  for (const hook of leaveHooks) hook();
}

export function expire() {
  reset();
  message('انتهت الجلسة. سجّل الدخول مجدداً.');
}

export function report(error) {
  if (error.status === 401) expire();
  else message('تعذّر تنفيذ الطلب. تحقق من الاتصال وإعدادات المشروع والصلاحيات.');
}

async function logout() {
  const old = token;
  reset();
  message('انتهت الجلسة على هذا الجهاز.');
  if (old) await http('/auth/v1/logout?scope=local', { method: 'POST', bearer: old, timeout: 5000 }).catch(() => {});
}

async function checkIdle(event) {
  if (!token) return;
  if (Date.now() - lastActivity >= idleLimit) {
    // ننتظر إلغاء الجلسة على الخادم قبل إعادة التحميل، وإلا أُلغي الطلب معها.
    await logout();
    location.replace(location.pathname);
  } else if (event?.isTrusted) lastActivity = Date.now();
}

function loginProblem(error) {
  const captcha = captchaProblem(error);
  if (captcha) return captcha;
  if (error.reason === 'invalid_credentials') return 'تحقق من البريد وكلمة المرور أو اختر «نسيت كلمة المرور؟».';
  if (error.reason === 'email_not_confirmed') return 'أكّد بريدك الإلكتروني أولاً.';
  if (error.status === 429) return 'انتظر قليلاً قبل المحاولة مجدداً.';
  return 'تعذّر الاتصال بخدمة الدخول. أعد المحاولة.';
}

async function login(event) {
  event.preventDefault();
  if (!configured || byId('submitLogin').disabled) return;
  const attempt = ++epoch;
  const email = byId('mail').value.trim();
  const password = byId('pass').value;
  byId('submitLogin').disabled = true;
  message('جارٍ التحقق…');
  try {
    const body = await withCaptcha(byId('captcha'), { email, password });
    if (attempt !== epoch) return;
    byId('pass').value = '';
    const result = await http('/auth/v1/token?grant_type=password', { method: 'POST', body });
    if (attempt !== epoch) return;
    // إخفاء اللوحة تنظيم للواجهة فقط. كل عملية يتحقق الخادم من صلاحيتها.
    const roles = await http('/rest/v1/elixir_admins?select=user_id&limit=1', { bearer: result.access_token });
    if (attempt !== epoch) return;
    if (roles[0]?.user_id !== result.user.id) {
      http('/auth/v1/logout?scope=local', { method: 'POST', bearer: result.access_token }).catch(() => {});
      return message('هذا الحساب لا يملك صلاحية الإدارة.');
    }
    token = result.access_token;
    lastActivity = Date.now();
    byId('login').hidden = true;
    byId('session').hidden = byId('panel').hidden = false;
    byId('identity').textContent = email;
    message('');
    for (const hook of enterHooks) hook();
  } catch (error) {
    if (attempt === epoch) message(loginProblem(error));
  } finally {
    byId('submitLogin').disabled = false;
  }
}

export function setupSession() {
  byId('login').onsubmit = login;
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) document.addEventListener(type, checkIdle, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => checkIdle());
  setInterval(checkIdle, 15000);
  window.addEventListener('pagehide', () => token && reset());
  if (configured) return;
  byId('login').hidden = true;
  message('الإدارة مقفلة حتى إعداد Supabase وتعيين المدير.');
}

actions('click', { logout });
