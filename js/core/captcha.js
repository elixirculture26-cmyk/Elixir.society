import { turnstileSiteKey } from './config.js';
import { add } from './dom.js';

const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const loadLimit = 15000;
const solveLimit = 120000;
let loading = null;

const failure = code => Object.assign(new Error('captcha'), { captcha: String(code) });

function loadTurnstile() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      script.remove();
      loading = null;
      reject(failure('load'));
    };
    const timer = setTimeout(fail, loadLimit);
    script.src = scriptUrl;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    script.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.head.append(script);
  });
  return loading;
}

/** يحل اختباراً جديداً داخل box ويعيد رمزاً يصلح لطلب واحد. لا يظهر للزائر إلا إذا احتاج إلى تفاعل. */
async function solve(box) {
  const turnstile = await loadTurnstile();
  const container = add(box, 'div');
  let widget;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(failure('timeout')), solveLimit);
      widget = turnstile.render(container, {
        sitekey: turnstileSiteKey,
        appearance: 'interaction-only',
        size: 'flexible',
        theme: 'light',
        language: 'ar',
        retry: 'never',
        callback: resolve,
        'error-callback': code => {
          reject(failure(code || 'unknown'));
          return true;
        },
        'timeout-callback': () => reject(failure('timeout')),
        'unsupported-callback': () => reject(failure('unsupported')),
      });
    });
  } finally {
    clearTimeout(timer);
    if (widget !== undefined) turnstile.remove(widget);
    container.remove();
  }
}

/** يضيف إثبات أن المرسل إنسان إلى طلب دخول أو تسجيل أو استعادة. يتحقق منه Supabase. */
export async function withCaptcha(box, body) {
  if (!turnstileSiteKey) return body;
  return { ...body, gotrue_meta_security: { captcha_token: await solve(box) } };
}

/** نص المشكلة إذا كان الخطأ من اختبار الأمان، وإلا نص فارغ. */
export function captchaProblem(error) {
  if (error.captcha === 'load') return 'تعذّر تحميل اختبار الأمان. تحقق من اتصالك أو أوقف مانع الإعلانات ثم أعد المحاولة.';
  if (error.captcha === 'timeout') return 'انتهت مهلة اختبار الأمان. أعد المحاولة.';
  if (error.captcha) return `تعذّر إكمال اختبار الأمان (الرمز ${error.captcha}). حدّث الصفحة ثم أعد المحاولة.`;
  if (error.reason === 'captcha_failed') return 'لم يقبل الخادم اختبار الأمان. أعد المحاولة.';
  return '';
}
