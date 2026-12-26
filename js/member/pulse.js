import { api, version } from './session.js';
import { store } from './store.js';

const every = 60000;
const listeners = [];
let last = 0;
let timer;

/** يستدعى مع { chat, support, jobs } بعد كل نبضة ناجحة. */
export const onPulse = listener => listeners.push(listener);

/** طلب واحد صغير يعيد كل عدّادات التنبيه. */
export async function pulse() {
  if (!store.member || document.hidden) return;
  const started = version;
  last = Date.now();
  try {
    const counts = await api('/rest/v1/rpc/elixir_pulse83', 'POST', {});
    if (started !== version || !counts) return;
    for (const listener of listeners) listener(counts);
  } catch { /* تحاول النبضة التالية */ }
}

export function startPulse() {
  clearInterval(timer);
  timer = setInterval(pulse, every);
  return pulse();
}

export function setupPulse() {
  document.addEventListener('visibilitychange', () => {
    if (Date.now() - last > every / 2) pulse();
  });
}
