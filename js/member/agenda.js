import {booked,conflict,reliefCard} from './relief87.js';
import { button, esc } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { routeOf } from '../shared/routes.js';
import { clockOf, dayOf, period, stampOf, weekdayOf } from '../shared/time.js';
import { store } from './store.js';
import { findPost, formFor, needPosts } from './posts.js';
import { jobButtons, jobIssue, jobState, searchText } from './jobs.js';
import { render } from './shell.js';

const maxSlots = 30;
let chosenDay = '';
let weekOffset = 0;
let mode = 'free';

export function resetAgenda() {
  chosenDay = '';
  weekOffset = 0;
  mode = 'free';
}

export const slotFor = id => jobState?.slots?.find(slot => slot.job === id);

export function timeEditor(form) {
  const rows = form.slots.map((slot, i) => `<div class="times">${[['start', 'البداية'], ['end', 'النهاية']]
    .map(([key, label]) => `<label>${label}<input type="datetime-local" dir="ltr" required value="${esc(slot[key])}" data-input="slotTime" data-arg="${i}" data-extra="${key}"></label>`).join('')}${button('حذف', 'removeSlot', { arg: i })}</div>`).join('');
  return `<fieldset class="time-box"><legend>مواعيد العمل بتوقيت دمشق</legend><p class="muted">${form.route_code === 'shift' ? 'أضف موعداً واحداً على الأقل.' : 'اختياري للوظيفة ذات الساعات المحددة. اتركه فارغاً للوظيفة المستمرة.'} كل موعد بطاقة مستقلة لمقعد واحد. اختر تاريخ اليوم التالي لنهاية الوردية الليلية.</p>
    ${rows}${form.slots.length < maxSlots ? button('+ إضافة موعد', 'addSlot') : ''}</fieldset>`;
}

export function validateTimes({ route_code, slots }) {
  if (route_code === 'shift' && !slots.length) return 'أضف موعد الوردية.';
  const now = stampOf(Date.now());
  if (slots.some(({ start, end }) => !start || !end || start >= end || start.replace('T', ' ') <= now)) return 'تحقق من البداية والنهاية. يجب أن تبدأ المواعيد في المستقبل بتوقيت دمشق.';
  if (new Set(slots.map(({ start, end }) => start + end)).size !== slots.length) return 'أزل الموعد المكرر.';
  return '';
}

const dayAt = index => dayOf(Date.parse(dayOf(Date.now()) + 'T12:00:00Z') + (weekOffset * 7 + index) * 86400000);
const isMine = slot => jobState.requests.some(request => !request.incoming && request.job === slot.job && request.confirmed && request.stage === 'accepted');

/** هل يتعارض الموعد مع وردية ثبّتها العضو؟ */
export const overlaps = slot => conflict(slot)||
  jobState.slots.some(other => other.job !== slot.job && isMine(other) && Date.parse(other.starts) < Date.parse(slot.ends) && Date.parse(other.ends) > Date.parse(slot.starts));

const inDay = (slot, day) => dayOf(slot.starts) <= day && (dayOf(slot.ends) > day || (dayOf(slot.ends) === day && clockOf(slot.ends) !== '00:00'));
const isOpen = slot => slot.state === 'free' && jobState.active.includes(slot.job) && !jobState.mine.includes(slot.job);

export function drawAgenda() {
  if (!jobState) return jobIssue ? '' : '<p>جارٍ تحميل المفكرة…</p>';
  const mine = mode === 'mine';
  const query = searchText();
  const days = Array.from({ length: 7 }, (_, i) => dayAt(i));
  const slots = (jobState.slots || []).filter(slot => (mine ? isMine(slot) : isOpen(slot)) && days.some(day => inDay(slot, day)));
  needPosts(slots.map(slot => slot.job));
  const rows = slots.map(slot => ({ slot, post: findPost(slot.job) }))
    .filter(({ post }) => post?.status === 'approved' && (!query || [post.body, post.author, routeOf(post.route_code).text].join(' ').toLowerCase().includes(query)));
  if(mine)for(const slot of booked()){
    if(days.some(day=>inDay(slot,day))&&(!query||[slot.location,slot.name,slot.area].join(' ').toLowerCase().includes(query)))rows.push({slot});
  }
  rows.sort((a,b)=>Date.parse(a.slot.starts)-Date.parse(b.slot.starts));
  const shown = rows.filter(({ slot }) => days.some(day => (!chosenDay || chosenDay === day) && inDay(slot, day)));
  const control = (label, action, arg, active) => button(label, action, { arg, cls: 'mini' + (active ? '' : ' alt'), attrs: active === undefined ? '' : `aria-pressed="${!!active}"` });
  const week = days.map(day => control(`<span>${weekdayOf(day)}</span><bdi>${day.slice(5)}</bdi><b>${rows.filter(({ slot }) => inDay(slot, day)).length}</b>`, 'agendaDay', day, day === chosenDay)).join('');
  return `<section class="card"><h2>مفكرة العمل · دمشق</h2>
    <div class="row filters">${control('المتاح', 'agendaMode', 'free', !mine)}${control('وردياتي المثبّتة', 'agendaMode', 'mine', mine)}</div>
    <div class="row">${control('السابق', 'agendaWeek', '-1')}${control('من اليوم', 'agendaWeek', '0')}${control('التالي', 'agendaWeek', '1')}${control('الأسبوع كاملاً', 'agendaDay', '', !chosenDay)}</div>
    <div class="week">${week}</div><small>عدد المواعيد في كل يوم. تظهر الوردية الليلية في اليومين.</small></section>` +
    (shown.map(({ slot, post }) => !post?reliefCard(slot):`<article class="card">${period(slot)}<b>${esc(post.author)} · ${routeOf(post.route_code).text}</b><p class="post-body">${esc(post.body)}</p><div class="row">${jobButtons(post.id)}</div></article>`).join('') ||
      '<section class="card empty">لا توجد مواعيد مطابقة للفترة المحددة.</section>');
}

actions('click', {
  addSlot: () => {
    formFor(store.tab).slots.push({ start: '', end: '' });
    render();
  },
  removeSlot: ({ arg }) => {
    formFor(store.tab).slots.splice(Number(arg), 1);
    render();
  },
  agendaMode: ({ arg }) => {
    mode = arg;
    render();
  },
  agendaWeek: ({ arg }) => {
    weekOffset = arg === '0' ? 0 : weekOffset + Number(arg);
    chosenDay = '';
    render();
  },
  agendaDay: ({ arg }) => {
    chosenDay = arg;
    render();
  },
});
actions('input', {
  slotTime: ({ arg, extra, value }) => {
    const slot = formFor(store.tab).slots[Number(arg)];
    if (slot && (extra === 'start' || extra === 'end')) slot[extra] = value;
  },
});
