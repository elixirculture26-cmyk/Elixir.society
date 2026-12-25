import { byId } from '../core/dom.js';

/** رسالة الحساب أعلى الصفحة. */
export function message(text) {
  byId('feedback').textContent = text;
}

/** يحوّل خطأ الخادم إلى جملة مفهومة للعضو. */
export function reason({ reason: code, status }) {
  if (code === 'PT429') return 'بلغت حد النشر. انتظر دقيقة قبل إعادة المحاولة.';
  if (code === 'PT422') return 'اسم العرض غير مسموح. عدّله من الإعدادات ثم أعد المحاولة.';
  if (code === 'email_not_confirmed') return 'أكّد البريد قبل تسجيل الدخول.';
  if (code === 'invalid_credentials') return 'تحقق من البريد وكلمة المرور.';
  if (status === 429) return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
  if (status === 403 || code === '42501') return 'ليست لديك صلاحية لإتمام هذه العملية.';
  if (status === 404 || code === 'PGRST205') return 'الخدمة غير متاحة حالياً. حاول لاحقاً.';
  if (status === 401) return 'انتهت الجلسة أو تعذّر التحقق منها. سجّل الدخول مجدداً.';
  if (status === 422 || status === 400) return 'تحقق من صحة البيانات المدخلة.';
  return 'تعذّر الاتصال بالخدمة. تحقق من الشبكة ثم أعد المحاولة.';
}
