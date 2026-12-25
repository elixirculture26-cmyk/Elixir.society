import { base, publishableKey } from './config.js';

/** طلب واحد إلى Supabase. يرمي خطأ يحمل status و reason عند الفشل. */
export async function http(path, { method = 'GET', body, bearer = '', timeout } = {}) {
  const headers = { apikey: publishableKey, 'Content-Type': 'application/json' };
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  if (path.startsWith('/rest/') && (method === 'POST' || method === 'PATCH')) headers.Prefer = 'return=representation';
  const response = await fetch(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: timeout ? AbortSignal.timeout(timeout) : undefined,
  });
  const raw = await response.text();
  let result = null;
  try {
    if (raw) result = JSON.parse(raw);
  } catch {
    if (response.ok) throw new Error('network');
  }
  if (!response.ok) {
    throw Object.assign(new Error('request'), { status: response.status, reason: result?.error_code || result?.code });
  }
  return result;
}
