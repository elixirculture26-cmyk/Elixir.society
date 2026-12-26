import { turnstileSiteKey } from './config.js';
import { add } from './dom.js';

const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const loadLimit = 15000;
const solveLimit = 120000;
const attempts = 3;
const retryDelay = 1500;
// أعطال مؤقتة تنصح Cloudflare بإعادة المحاولة عندها. غيرها خطأ إعداد لا تفيد معه الإعادة.
const temporary = /^(300|600|110600|110620|200500|timeout$|unknown$)/;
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

/** محاولة واحدة لحل الاختبار داخل box. */
async function attempt(turnstile, box, appearance) {
  const container = add(box, 'div');
  let widget;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(failure('timeout')), solveLimit);
      widget = turnstile.render(container, {
        sitekey: turnstileSiteKey,
        appearance,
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

/** يعيد رمزاً يصلح لطلب واحد. المحاولة الأولى مخفية، وما بعدها يظهر للزائر ليتفاعل معه. */
async function solve(box) {
  const turnstile = await loadTurnstile();
  for (let left = attempts - 1; ; left--) {
    try {
      return await attempt(turnstile, box, left === attempts - 1 ? 'interaction-only' : 'always');
    } catch (error) {
      if (!left || !temporary.test(error.captcha)) throw error;
      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }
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
  if (temporary.test(error.captcha || '')) return `لم يكتمل اختبار الأمان (الرمز ${error.captcha}). أوقف إضافات المتصفح وشبكة VPN، أو جرّب نافذة خاصة أو متصفحاً آخر.`;
  if (error.captcha) return `تعذّر إكمال اختبار الأمان (الرمز ${error.captcha}). حدّث الصفحة ثم أعد المحاولة.`;
  if (error.reason === 'captcha_failed') return 'لم يقبل الخادم اختبار الأمان. أعد المحاولة.';
  return '';
}
