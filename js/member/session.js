import { base } from '../core/config.js';
import { http } from '../core/http.js';
import { store } from './store.js';

const storageKey = 'elixir:member:' + base;
let session = null;
let refreshing = null;

/** يتغير مع كل دخول أو خروج. تقارنه الطلبات المعلّقة لتتجاهل نتائج جلسة سابقة. */
export let version = 0;

const enterHooks = [];
const leaveHooks = [];
export const onEnter = hook => enterHooks.push(hook);
export const onLeave = hook => leaveHooks.push(hook);

export const publicCall = (path, method = 'GET', body) => http(path, { method, body });

function remember(value) {
  session = value;
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch { /* الجلسة تبقى في الذاكرة */ }
}

export function savedSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    return saved?.access && saved.refresh ? saved : null;
  } catch {
    return null;
  }
}

export function toSession(tokens) {
  if (!tokens?.access_token || !tokens.refresh_token) throw new Error('incomplete');
  return {
    access: tokens.access_token,
    refresh: tokens.refresh_token,
    until: Number(tokens.expires_at) * 1000 || Date.now() + 1000 * (Number(tokens.expires_in) || 3600),
  };
}

export const accountOf = candidate => http('/auth/v1/user', { bearer: candidate.access });

function renew() {
  if (refreshing) return refreshing;
  const started = version;
  refreshing = publicCall('/auth/v1/token?grant_type=refresh_token', 'POST', { refresh_token: session.refresh })
    .then(tokens => {
      if (started !== version) throw new Error('stale');
      remember(toSession(tokens));
    })
    .catch(error => {
      if (started === version && [400, 401, 403].includes(error.status)) leave('انتهت الجلسة. سجّل الدخول مجدداً.');
      throw error;
    })
    .finally(() => {
      if (started === version) refreshing = null;
    });
  return refreshing;
}

/** طلب باسم العضو الحالي، مع تجديد الجلسة عند الحاجة. */
export async function api(path, method = 'GET', body) {
  const started = version;
  const guard = () => {
    if (started !== version || !session) throw new Error('stale');
  };
  guard();
  if (session.until < Date.now() + 45000) await renew();
  guard();
  const send = () => http(path, { method, body, bearer: session.access });
  try {
    return await send();
  } catch (error) {
    if (started !== version || error.status !== 401) throw error;
    await renew();
    guard();
    return send();
  }
}

export async function enter(candidate, notice = '') {
  const started = ++version;
  refreshing = null;
  session = candidate;
  const user = await api('/auth/v1/user');
  if (started !== version) return;
  if (!user?.id) throw new Error('invalid');
  remember(session);
  store.member = user;
  for (const hook of enterHooks) hook(user, notice);
}

export function leave(notice = '') {
  version++;
  refreshing = null;
  remember(null);
  store.member = null;
  for (const hook of leaveHooks) hook(notice);
}

export async function logout() {
  const access = session?.access;
  leave('تم تسجيل الخروج من هذا التبويب.');
  if (access) await http('/auth/v1/logout?scope=local', { method: 'POST', bearer: access }).catch(() => {});
}

export const revokeAll = () => http('/auth/v1/logout?scope=global', { method: 'POST', bearer: session.access });
export const hasSession = () => !!session;
