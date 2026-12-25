import { configured } from '../core/config.js';
import { add, byId } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { recovering } from '../shared/recovery.js';
import { accountOf, enter, hasSession, leave, logout, publicCall, revokeAll, savedSession, toSession, version } from './session.js';
import { message, reason } from './messages.js';
import { nameProblem } from './names.js';

let registering = false;
let challenge = '';
let gateSerial = 0;
const gate = (op, args = {}) => publicCall('/rest/v1/rpc/elixir_gate760', 'POST', { op, args });
const policyVersion = '7.6';

const setBusy = busy => {
  byId('submitLogin').disabled = byId('signup').disabled = busy;
};

async function newChallenge() {
  const current = ++gateSerial;
  const status = byId('gateStatus');
  const context = byId('gateImage').getContext('2d');
  challenge = '';
  byId('gateAnswer').value = '';
  status.textContent = 'جارٍ تجهيز الصورة…';
  try {
    context.clearRect(0, 0, 220, 60);
    const image = await gate('new');
    if (current !== gateSerial || !registering) return;
    context.fillStyle = '#bad8d3';
    for (let i = 0; i < 110; i++) context.fillRect(Math.random() * 219, Math.random() * 59, 2, 2);
    context.fillStyle = '#064a46';
    for (const [x, y] of image.pixels) context.fillRect(x, y, 5.5, 5.5);
    challenge = image.id;
    status.textContent = 'صالح لخمس دقائق';
  } catch (error) {
    if (current === gateSerial) status.textContent = error.status === 429 ? 'انتظر خمس دقائق ثم أعد المحاولة.' : 'تعذّر تحميل الاختبار. اضغط تغيير الصورة.';
  }
}

function setMode(signup) {
  registering = signup;
  byId('gate').disabled = byId('gate').hidden = !signup;
  byId('acceptPrivacy').checked = byId('acceptRules').checked = false;
  byId('nameBox').hidden = !signup;
  byId('displayName').required = signup;
  byId('pass').autocomplete = signup ? 'new-password' : 'current-password';
  byId('signup').textContent = signup ? 'لدي حساب بالفعل' : 'إنشاء حساب جديد';
  byId('submitLogin').textContent = signup ? 'إنشاء الحساب' : 'تسجيل الدخول';
  if (signup) newChallenge();
  else {
    gateSerial++;
    challenge = '';
    byId('gateAnswer').value = '';
  }
}

const westernDigits = text => text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));

/** يتحقق من نموذج التسجيل ويعيد إثبات الاختبار، أو يعرض السبب ويعيد null. */
async function registrationProof(email, password, name) {
  const refuse = text => (message(text), null);
  if (Array.from(password).length < 12) return refuse('اختر كلمة مرور من 12 محرفاً على الأقل.');
  const invalidName = nameProblem(name);
  if (invalidName) return refuse(invalidName);
  if (!byId('acceptPrivacy').checked || !byId('acceptRules').checked) return refuse('اقرأ السياستين وأكّد الموافقة للمتابعة.');
  const answer = westernDigits(byId('gateAnswer').value);
  if (!challenge || !/^\d{6}$/.test(answer)) return refuse('أدخل أرقام الصورة الستة، أو اضغط تغيير الصورة.');
  const proof = await gate('check', { id: challenge, answer, email, policy: policyVersion });
  if (proof) return proof;
  newChallenge();
  return refuse('رمز التحقق غير صحيح أو انتهت صلاحيته. جرّب الصورة الجديدة.');
}

async function submit(event) {
  event.preventDefault();
  if (!configured || byId('submitLogin').disabled) return;
  const email = byId('mail').value.trim();
  const password = byId('pass').value;
  const name = byId('displayName').value.trim();
  setBusy(true);
  message('جارٍ التحقق…');
  try {
    let result;
    if (registering) {
      const proof = await registrationProof(email, password, name);
      if (!proof) return;
      result = await publicCall('/auth/v1/signup', 'POST', { email, password, data: { display_name: name, signup760: proof, policy760: policyVersion } });
    } else {
      result = await publicCall('/auth/v1/token?grant_type=password', 'POST', { email, password });
    }
    byId('pass').value = '';
    if (!result?.access_token) {
      setMode(false);
      return message('راجع بريدك لتأكيد الحساب. إن كان بريدك مؤكداً سجّل الدخول مباشرة.');
    }
    await enter(toSession(result));
  } catch (error) {
    if (registering) newChallenge();
    message(reason(error));
  } finally {
    setBusy(false);
  }
}

/** يسأل المستخدم قبل قبول جلسة وصلت من رابط، حتى لا يُدخله رابط مزوّر إلى حساب غيره. */
function confirmAccount(email) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet narrow';
    dialog.id = 'confirmAccount';
    add(dialog, 'h2', 'هل هذا حسابك؟');
    add(dialog, 'p', 'سيُدخلك هذا الرابط إلى الحساب التالي. تابع فقط إذا كان هذا بريدك وكنت قد طلبت الرابط بنفسك.');
    add(dialog, 'p', email, { cls: 'account-mail' }).dir = 'ltr';
    const row = add(dialog, 'div', '', { cls: 'form-actions' });
    let accepted = false;
    add(row, 'button', 'ليس حسابي', { click: () => dialog.close() });
    add(row, 'button', 'نعم، هذا بريدي', { cls: 'alt', click: () => { accepted = true; dialog.close(); } });
    dialog.onclose = () => {
      dialog.remove();
      resolve(accepted);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

const callbackKeys = ['access_token', 'refresh_token', 'error', 'error_code', 'code', 'token_hash'];

async function openFromLink(hash) {
  if (!['signup', 'email'].includes(hash.get('type')) || !hash.get('access_token') || !hash.get('refresh_token')) {
    message('تعذّر فتح جلسة من هذا الرابط. إن أكدت بريدك سابقاً سجّل الدخول بالبريد وكلمة المرور.');
    return false;
  }
  const candidate = toSession(Object.fromEntries(hash));
  const account = await accountOf(candidate);
  if (!account?.email) throw new Error('invalid');
  if (!(await confirmAccount(account.email))) {
    message('لم يُفتح الحساب الوارد في الرابط.');
    return false;
  }
  await enter(candidate, 'تم تأكيد بريدك وتسجيل دخولك بنجاح.');
  return true;
}

export async function startAuth() {
  byId('login').onsubmit = submit;
  byId('signup').onclick = () => {
    setMode(!registering);
    message('');
  };
  if (recovering) return;
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const callback = callbackKeys.some(key => hash.has(key) || query.has(key));
  if (callback) history.replaceState(null, '', location.pathname);
  if (!configured) {
    byId('login').hidden = true;
    return message('إعداد الاتصال غير مكتمل. تأكد من وجود config.js الخاص بمشروعك.');
  }
  setBusy(true);
  try {
    if (callback && (await openFromLink(hash).catch(() => (message('تعذّر فتح جلسة من هذا الرابط.'), false)))) return;
    const saved = savedSession();
    if (saved) await enter(saved, callback ? byId('feedback').textContent : '');
  } catch (error) {
    if (error.status === 401 || error.status === 403) leave();
    message('تعذّر استعادة الجلسة. سجّل الدخول بالبريد وكلمة المرور.');
  } finally {
    setBusy(false);
  }
}

async function logoutEverywhere() {
  if (!hasSession() || !confirm('إلغاء تجديد جلساتك على جميع الأجهزة؟ قد يبقى الوصول قائماً حتى انتهاء رمز الجلسة الحالي.')) return;
  const started = version;
  try {
    await revokeAll();
    if (started === version) leave('أُلغي تجديد الجلسات على جميع الأجهزة.');
  } catch {
    if (started === version) message('تعذر تأكيد الخروج من جميع الأجهزة. سجّل الدخول مجدداً ثم أعد المحاولة.');
  }
}

actions('click', { logout, logoutEverywhere, newChallenge });
