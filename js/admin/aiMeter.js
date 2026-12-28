const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
export function remainingTime(ms){
 const seconds=Math.max(0,Math.ceil(ms/1000));
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function budget(stats){
 const d=stats.daily, used=Number(d.used)+Number(stats.extra);
 if(!Number.isFinite(used)||used<0)throw Error('usage');
 const left=d.quota?0:Math.max(0,10000-used);
 const stopped=d.quota||used+80>9000;
 return {used,left,stopped};
}
export function meterHTML(stats){
 const {used,left,stopped}=budget(stats),d=stats.daily;
 const proposed=Object.values(stats.proposals).filter(p=>p.state==='ready').length;
 const warning=d.quota?'أبلغت الخدمة بنفاد الحصة اليومية.':stopped?'توقّف المحرّر احتياطيًا عند اقتراب الاستهلاك من ٩٠٪.':used>=7500?'تنبيه · استُهلك ثلاثة أرباع الحصة على الأقل.':'';
 return `<div class="between"><b>${stats.enabled?'المعالجة التلقائية مفعّلة':'المعالجة متوقفة'}</b><span>${d.busy?'جارٍ التحرير…':'اعتماد النشر يدوي'}</span></div>
 <div class="notice"><strong>المتبقي التقديري اليوم · <bdi dir="ltr">${number(left)} / 10,000</bdi> Neurons</strong>
 <progress style="width:100%;accent-color:var(--teal-deep)" aria-label="الحصة المجانية المتبقية تقديريًا" max="10000" value="${left}"></progress>
 <div class="between"><span>استهلاك Elixir التقديري · ${number(d.used)}</span><b>${(left/100).toFixed(1)}٪ متاح</b></div>
 ${stats.extra?'<small>استهلاك إضافي أدخلته الإدارة · '+number(stats.extra)+'</small>':''}
 <p>تتجدد الحصة الساعة ٣ صباحًا بتوقيت دمشق. المتبقي <bdi id="aiClock" dir="ltr">${remainingTime(Date.parse(stats.reset)-Date.parse(stats.now))}</bdi></p></div>
 ${warning?'<p class="error" role="alert">'+warning+'</p>':''}
 <p>اليوم · ${Number(d.ready)} اقتراحات ناجحة · ${Number(d.errors)} بحاجة لتدقيق أو إعادة المحاولة</p>
 <p>المسودات المؤهلة حاليًا · ${Object.keys(stats.proposals).length} منها ${proposed} بصياغة مقترحة</p>
 <small>يعتمد التقدير على رموز الإدخال والإخراج، مع حجز ٨٠ وحدة للطلب الجاري أو مجهول الاستهلاك. عدد الحجوزات اليوم ${Number(d.reserved)}. لا تُقرأ استخدامات التطبيقات الأخرى تلقائيًا. آخر تحديث ${new Date(stats.now).toLocaleTimeString('ar-SY',{timeZone:'Asia/Damascus'})}.</small>`;
}
