import { policyVersion } from '../core/policy.js';
import {roles,choices,selected,bindChoices} from './roles111.js';
import {passwordProblem} from '../core/password101.js';
import {stopPush} from './push96.js';
import {api} from './session.js';
import { configured } from '../core/config.js';
import { captchaProblem, withCaptcha } from '../core/captcha.js';
import { add, byId } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { recovering } from '../shared/recovery.js';
import { accountOf, enter, hasSession, leave, logout, publicCall, revokeAll, savedSession, toSession, version } from './session.js';
import { message, reason } from './messages.js';
import { cleanName } from './rank84.js';
import { nameProblem } from './names.js';

let registering = false;

const setBusy = busy => {
  byId('submitLogin').disabled = byId('signup').disabled = busy;
};

function setMode(signup) {
  registering = signup;
  byId('terms').disabled = byId('terms').hidden = !signup;
  byId('acceptPrivacy').checked = byId('acceptRules').checked = false;
  byId('nameBox').hidden = !signup;
  byId('displayName').required = signup;
  byId('pass').autocomplete = signup ? 'new-password' : 'current-password';
  byId('signup').textContent = signup ? 'لدي حساب بالفعل' : 'إنشاء حساب جديد';
  byId('submitLogin').textContent = signup ? 'إنشاء الحساب' : 'تسجيل الدخول';
}

/** سبب رفض نموذج التسجيل، أو نص فارغ إذا كان جاهزاً. */
function registrationProblem(password, name) {
  const issue=passwordProblem(password,byId('mail').value);
  if(issue)return issue;
  if (!byId('acceptPrivacy').checked || !byId('acceptRules').checked) return 'اقرأ السياستين وأكّد الموافقة للمتابعة.';
  return nameProblem(name);
}

async function submit(event) {
  event.preventDefault();
  if (!configured || byId('submitLogin').disabled) return;
  const email = byId('mail').value.trim();
  const password = byId('pass').value;
  const paths=selected(byId('roleChoices'));
  if(registering&&!paths.length)return message('اختر حالتك المهنية أولًا.');
  const student=paths.includes('student');
  const doctor=!student&&byId('signupDoctor').checked;
  const name = doctor ? cleanName(byId('displayName').value) : byId('displayName').value.trim();
  const problem = registering && registrationProblem(password, name);
  if (problem) return message(problem);
  setBusy(true);
  message('جارٍ التحقق…');
  try {
    const account = registering ? { email, password, data: { display_name: name, elixir_doctor: doctor, elixir_profession: student?'طالب صيدلة':'صيدلي', elixir_paths111:paths, policy760: policyVersion, terms10: policyVersion } } : { email, password };
    const body = await withCaptcha(byId('captcha'), account);
    const result = await publicCall(registering ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', 'POST', body);
    byId('pass').value = '';
    if (!result?.access_token) {
      setMode(false);
      return message('راجع بريدك لتأكيد الحساب. إن كان بريدك مؤكداً سجّل الدخول مباشرة.');
    }
    await enter(toSession(result));
  } catch (error) {
    message(captchaProblem(error) || reason(error));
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
  const choicesBox=byId('roleChoices');
  choicesBox.innerHTML=choices();
  let entitled=false;
  bindChoices(choicesBox,paths=>{
    const professional=!!paths.length&&!paths.includes('student');
    byId('doctorLabel').hidden=!professional;
    if(professional!==entitled)byId('signupDoctor').checked=professional;
    entitled=professional;
    byId('doctorPreview').hidden=!byId('signupDoctor').checked;
    byId('rolePreview').textContent=paths.length?'ستظهر لك · '+paths.map(k=>roles[k][1]).join('، '):'اختر حالتك المهنية';
  });
  byId('signupDoctor').onchange=()=>{byId('doctorPreview').hidden=!byId('signupDoctor').checked};
  byId('displayName').onblur = e => { if (byId('signupDoctor').checked) e.target.value = cleanName(e.target.value); };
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
    await Promise.allSettled([stopPush(),api('/rest/v1/rpc/elixir_stop96','POST',{})]);
    if(started!==version)return;
    await revokeAll();
    if (started === version) leave('أُلغي تجديد الجلسات على جميع الأجهزة.');
  } catch {
    if (started === version) message('تعذر تأكيد الخروج من جميع الأجهزة. سجّل الدخول مجدداً ثم أعد المحاولة.');
  }
}

actions('click', { logout:async()=>{const v=version;await stopPush().catch(()=>{});if(v===version)await logout();}, logoutEverywhere });

