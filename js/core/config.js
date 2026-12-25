const settings = window.ELIXIR || {};

export const base = String(settings.url || '').replace(/\/$/, '');
export const publishableKey = settings.publishableKey || '';
export const turnstileSiteKey = settings.turnstileSiteKey || '';
export const configured =
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && /^sb_publishable_[\w-]+$/.test(publishableKey);

// عنوان الموقع المنشور. يُستخدم في روابط المشاركة ورابط استعادة كلمة المرور.
export const siteUrl = 'https://elixir-society.elixir-culture26.workers.dev/';
