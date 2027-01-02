import {rights} from '../shared/rights10.js';
import {policyVersion} from '../core/policy.js';
async function acceptPolicies(){
 const dialog=document.createElement('dialog');
 dialog.className='sheet';
 dialog.innerHTML=`<form method="dialog"><h2>مراجعة الوثيقتين · ${policyVersion}</h2>
 <p>أضفنا في الإصدار 10.1 ما يحفظه صاحب الصيدلية عن فريقه: الاسم والرقم والمواعيد والحضور والأجر، ومن يراها وكيف تُحذف. وتشرح الوثيقتان مشاركة السيرة والتوثيق والإشعارات والاستضافة خارج سورية. لطلب حقوقك دون الموافقة راسل elixir.culture26@gmail.com.</p>
 <label class="check"><input type="checkbox" required><span>أوافق على <a href="/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية ومعالجة بياناتي</a>.</span></label>
 <label class="check"><input type="checkbox" required><span>أوافق على <a href="/terms.html" target="_blank" rel="noopener">قواعد الاستخدام</a>.</span></label>
 <button value="yes">موافقة ومتابعة</button> <button value="no" formnovalidate class="alt">خروج</button></form>`;
 document.body.append(dialog);
 return new Promise(resolve=>{dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='yes')};dialog.showModal()});
}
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
  try{
    let data=await rights(api,'status');
    if(started!==version)return;
    if(!data?.agreed){
      const agreed=await acceptPolicies();
      if(started!==version)return;
      if(!agreed)return logout();
      data=await rights(api,'accept',{privacy:policyVersion,terms:policyVersion});
    }
    if(started!==version)return;
    if(!data?.agreed)throw Error('consent');
    document.getElementById('rightsAlert10').hidden=!(data.limited||data.blocked.length||data.items.some(x=>x.status==='ready'||x.status==='issued'&&x.kind==='warning'));
  }catch(error){
    if(started===version){
      const kept=savedSession();
      leave('تعذر التحقق من الموافقة. تحقق من الاتصال ثم حدّث الصفحة.');
      // انقطاع الشبكة ليس رفضاً. نُبقي الجلسة المحفوظة ليعيد التحديث المحاولة.
      if(kept&&![401,403].includes(error.status)&&error.message!=='consent')try{sessionStorage.setItem(storageKey,JSON.stringify(kept))}catch{}
    }
    throw error;
  }
  remember(session);
  store.member = user;
  for (const hook of enterHooks) hook(user, notice);
}

export function leave(notice = '') {
  version++;
  refreshing = null;
  remember(null);
  document.getElementById('rightsAlert10').hidden=true;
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
