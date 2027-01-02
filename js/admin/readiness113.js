// Operational checks only. No launch decision is inferred from missing telemetry.
export function readiness(h,archive,b){
 const recent=(time,hours)=>{
  const age=Date.parse(h?.checked)-Date.parse(time);
  return Number.isFinite(age)&&age>=-60000&&age<=hours*3600000;
 };
 const checks=[
  ['اتصال القاعدة الأساسية',Number.isFinite(Date.parse(h?.checked))],
  ['اتصال الأرشيف',archive===true],
  ['عمل المراقب خلال عشر دقائق',recent(h?.watch,1/6)],
  ['حماية الحذف ومهام النسخ',b?.guard===true&&b.jobs===3],
  ['تأكيد النقل خلال ٣٦ ساعة',b?.state==='ok'&&recent(b.last,36)&&b.waiting===0],
  ['نسخة أسبوعية خلال ثمانية أيام',recent(b?.backup,192)&&b?.total>0]
 ];
 return {count:checks.filter(([,ok])=>ok).length,checks};
}
