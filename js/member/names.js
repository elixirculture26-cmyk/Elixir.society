const reserved = [
  /elixir|[اآ]لي?كسير/,
  /^(ال)?(ادار[ةه]|مشرف[ةه]?|مدير(الموقع|المنصة|المنصه)|الدعمالفني|فريقالدعم)$/,
  /^(ال)?ادار[ةه](الموقع|المنص[ةه]|المجتمع)/,
  /^(the)?(admin|administrator|administration|moderator|support|supportteam)$/,
];

/** يعيد سبب رفض الاسم، أو نصاً فارغاً. الخادم يكرر الفحص في Elixir-Security-79.sql. */
export function nameProblem(name) {
  if (!name) return 'أدخل الاسم.';
  if (name.includes('@')) return 'اختر اسم عرض دون بريد إلكتروني.';
  const plain = name.normalize('NFKC').toLowerCase().replace(/[أإٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^a-z0-9ء-غف-ي]/g, '');
  if (reserved.some(pattern => pattern.test(plain))) return 'هذا الاسم محجوز لإدارة المنصة. اختر اسمك المهني.';
  return '';
}
