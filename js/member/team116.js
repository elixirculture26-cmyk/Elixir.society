import { button, chip, esc } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { period, stampOf } from '../shared/time.js';
import { api, onLeave, version } from './session.js';
import { store } from './store.js';

/** تنبيهات فريق الصيدلية: تُجلب عند تغير بصمتها في النبضة، وتظهر في مركز الإشعارات. */
export let teamNotices = [];
let repaint = () => {};
export const onTeam = listener => { repaint = listener; };
onLeave(() => { teamNotices = []; });

const many = {
  planned: n => `أُضيفت لك ${n} مناوبات، أولها`,
  changed: n => `تغيّرت ${n} من مناوباتك، أولها`,
  cancelled: n => `أُلغيت ${n} من مناوباتك، أولها`,
  moved: n => `لم تعد ${n} مناوبات عليك، أولها`,
};
const one = {
  planned: () => 'أُضيفت لك مناوبة',
  changed: () => 'تغيّر موعد مناوبتك أو أجرها. الموعد الآن',
  cancelled: () => 'أُلغيت مناوبتك',
  moved: () => 'لم تعد هذه المناوبة عليك',
  offer: () => 'طُلب منك تغطية مناوبة، بانتظار ردك',
  withdrawn: () => 'سُحب طلب التغطية',
  accepted: who => `قبِل ${who} تغطية المناوبة`,
  declined: who => `اعتذر ${who} عن تغطية المناوبة`,
  claimed: who => `طلب عضو الارتباط بسجل ${who}. تحقّق من هويته قبل الموافقة`,
  left: who => `انفصل حساب ${who} عن الفريق`,
  linked: () => 'وافق صاحب الصيدلية على ربط حسابك بالفريق',
  unlinked: () => 'فُصل حسابك عن فريق الصيدلية',
};
export const teamUnread = () => teamNotices.filter(x => !x.seen);
export const teamUrgent = x => x.kind === 'cancelled' || x.kind === 'offer';

export function teamCard(x) {
  const text = x.n > 1 && many[x.kind] ? many[x.kind](x.n) : one[x.kind]?.(x.who || 'الموظف') || 'تحديث في الفريق';
  return `<article>${x.kind === 'cancelled' ? chip('ملغاة') + ' ' : ''}<b>${esc(x.title)}</b> · ${esc(text)}${x.starts ? ' ' + period(x) : ''}<small class="muted"> · ${stampOf(x.created)}</small>
    <div class="row">${x.own ? button('فتح صيدلياتي', 'paths12', { arg: 'owner' }) : button('فتح فريقي', 'team114')}${button('تحديد كمقروء', 'team116', { arg: x.id })}</div></article>`;
}

export async function refreshTeam(op = 'notices', args = {}) {
  if (!store.member) return;
  const started = version;
  try {
    const rows = await api('/rest/v1/rpc/elixir_pharmacy114', 'POST', { op, args });
    if (started !== version || !Array.isArray(rows)) return;
    teamNotices = rows;
    repaint();
  } catch { /* تحاول النبضة التالية عند أول تغيير */ }
}

actions('click', { team116: ({ arg }) => refreshTeam('seen', arg ? { id: arg } : {}) });
