/**
 * ما تحتاجه الوحدات المشتركة من الصفحة التي تستضيفها.
 * صفحة الأعضاء وصفحة الإدارة تنفّذ كل منهما هذه الواجهة مرة واحدة في main.js.
 */
export const host = {
  admin: false,
  /** طلب مصادَق عليه إلى Supabase. */
  api: async () => { throw new Error('host not configured'); },
  /** هل توجد جلسة نشطة؟ */
  signedIn: () => false,
  /** القسم المعروض الآن. */
  section: () => 'admin',
  onUnread: () => {},
  onExpired: () => {},
  /** صورة العضو نفسه، إن كانت الصفحة تعرفها. */
  ownPicture: null,
  /** تحديث العدّادات بطلب مشترك بدلاً من طلب لكل وحدة. */
  refreshCounts: null,
};

export const configureHost = implementation => Object.assign(host, implementation);

export const rpc = (name, op, args = {}) => host.api('/rest/v1/rpc/' + name, 'POST', { op, args });
