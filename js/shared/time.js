const timeZone = 'Asia/Damascus';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const dayOf = time => dayFormat.format(new Date(time));
export const clockOf = time => clockFormat.format(new Date(time));
export const stampOf = time => (time ? dayOf(time) + ' ' + clockOf(time) : '—');
export const weekdayOf = day => new Date(day + 'T12:00Z').toLocaleDateString('ar-SY', { weekday: 'short', timeZone });

export function period(slot) {
  if (!slot?.starts) return '';
  const end = dayOf(slot.ends) === dayOf(slot.starts) ? clockOf(slot.ends) : stampOf(slot.ends);
  return `<bdi class="period" dir="ltr">${stampOf(slot.starts)} → ${end}</bdi>`;
}

export function progressOf(application, slot) {
  if (application.stage === 'withdrawn') return 'ملغى أو مسحوب';
  if (application.stage === 'declined') return 'لم يُقبل';
  if (application.confirmed) return 'مثبّت';
  if (slot?.starts && +new Date(slot.starts) <= Date.now()) return 'انقضى موعد التثبيت';
  if (application.stage === 'accepted') return slot?.starts ? 'بانتظار تثبيت الصيدلي' : 'قُبل التواصل';
  return 'بانتظار الناشر';
}

export const trail = application =>
  [['التقديم', application.date], ['القرار', application.decided], ['التثبيت', application.confirmed], ['الإلغاء', application.cancelled]]
    .filter(([, time]) => time)
    .map(([label, time]) => `${label} <bdi dir="ltr">${stampOf(time)}</bdi>`)
    .join(' · ');
