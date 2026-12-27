import { byId,esc } from '../core/dom.js';
export const labels={time:'التفرغ',area:'المنطقة',sector:'المجال',experience:'الخبرة',pay:'الأجر'};
export const defaults={time:30,area:25,sector:20,experience:15,pay:10};
export const sectors={pharmacy:'صيدلية',industry:'صناعة دوائية',sales:'مبيعات ودعاية',warehouse:'مستودع',hospital:'مشفى',research:'بحث علمي',other:'أخرى'};
export const contracts={full_time:'دوام كامل',part_time:'دوام جزئي',temporary:'مؤقت',internship:'تدريب',shift:'وردية'};
const units={month:'شهرياً',week:'أسبوعياً',day:'يومياً',shift:'للوردية',hour:'للساعة'};
const currencies={SYP:'ل.س',USD:'دولار'};
export const digits=v=>String(v??'').trim().replace(/[٠-٩۰-۹]/g,c=>c.charCodeAt(0)%16).replace('٫','.');
export function fields(id,obj,mode){
 const t=obj||{},pref=mode==='pref';
 const select=(key,label,map)=>`<label>${label}<select id="${id+key}">${Object.entries(map).map(([v,s])=>`<option value="${v}" ${t[key]===v?'selected':''}>${s}</option>`).join('')}</select></label>`;
 const number=(key,label)=>`<label>${label}<input id="${id+key}" dir="ltr" inputmode="${key==='years'?'numeric':'decimal'}" maxlength="15" value="${esc(t[key]??'')}"></label>`;
 return `<h3>${pref?'تفضيلات المطابقة':'شروط الفرصة'} · اختياري</h3>
 <div class="pair">${select('sector','المجال',{'':pref?'كل المجالات':'غير محدد',...sectors})}${mode==='post'?'':select('contract','نمط العمل',{'':pref?'كل الأنماط':'غير محدد',...contracts})}</div>
 ${number('years',pref?'سنوات خبرتي · اتركها فارغة لاستخدام خبرة ملفك':'أدنى خبرة بالسنوات · 0 للمبتدئين')}
 <div class="pair">${number('pay',pref?'أقل أجر أقبله':'الأجر الثابت أو الحد الأدنى')}${pref?'':number('max','الحد الأعلى عند وجود نطاق')}</div>
 <div class="pair">${select('currency','العملة',currencies)}${select('unit','فترة الأجر',units)}</div>
 <small>${pref?'نقارن الأجر عند تطابق العملة والفترة فقط.':'اترك الأجر فارغاً إن لم يُذكر. تحقّق من العملة والفترة.'}</small>`;
}
export function readTerms(id){
 return Object.fromEntries(['sector','contract','years','pay','max','currency','unit'].filter(k=>byId(id+k)).map(k=>[k,digits(byId(id+k).value)]));
}
export function problem(t){
 if(t.years&&!/^([0-9]|[1-7][0-9]|80)$/.test(t.years))return 'أدخل سنوات الخبرة كعدد صحيح بين 0 و80.';
 if([t.pay,t.max].some(n=>n&&!/^\d{1,12}(\.\d{1,2})?$/.test(n)))return 'أدخل الأجر رقماً موجباً أو صفراً دون فواصل الآلاف.';
 if(t.max&&(!t.pay||+t.max<+t.pay))return 'أدخل الحد الأدنى وتحقق أن الحد الأعلى يساويه أو يزيد عليه.';
}
const amount=n=>Number(n).toLocaleString('en-US');
export function summary(t={}){
 return [sectors[t.sector],contracts[t.contract],digits(t.years)&&(+t.years?'الخبرة المطلوبة '+t.years+' سنة':'دون خبرة سابقة'),digits(t.pay)&&`${amount(t.pay)}${digits(t.max)?' – '+amount(t.max):''} ${currencies[t.currency]} ${units[t.unit]}`].filter(Boolean).join(' · ');
}
