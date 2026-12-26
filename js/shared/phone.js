const toWestern = text => text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
const plain = value => toWestern(String(value || '')).replace(/[\s()./-]/g, '').replace(/^00/, '+');

/** رقم جوال سوري أو رقم دولي بصيغته الدولية، أو نص فارغ إذا كان غير صحيح. */
export function parsePhone(value) {
  let phone = plain(value);
  if (/^09\d{8}$/.test(phone)) phone = '+963' + phone.slice(1);
  if (/^9639\d{8}$/.test(phone)) phone = '+' + phone;
  if (phone.startsWith('+963') && !/^\+9639\d{8}$/.test(phone)) return '';
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : '';
}

/** مثل parsePhone، ويقبل أيضاً الهاتف الأرضي السوري مع رمز المحافظة. */
export function parseContact(value) {
  const phone = plain(value).replace(/^963/, '+963');
  if (/^0[1-8]\d{7,8}$/.test(phone)) return '+963' + phone.slice(1);
  if (/^\+963[1-8]\d{7,8}$/.test(phone)) return phone;
  return parsePhone(phone);
}

/** أزرار الاتصال بصاحب الإعلان. رقم غير صالح لا يُعرض. */
export function contactHTML(value) {
  const phone = parseContact(value);
  if (!phone) return '';
  const label = phone.startsWith('+963') ? '0' + phone.slice(4) : phone;
  const whatsapp = phone === parsePhone(phone) ? `<a class="button alt mini" target="_blank" rel="noopener noreferrer" href="https://wa.me/${phone.slice(1)}">واتساب</a>` : '';
  return `<div class="row contact"><a class="button mini" href="tel:${phone}">اتصال <bdi dir="ltr">${label}</bdi></a>${whatsapp}</div>`;
}
