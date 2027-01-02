import {readiness} from './readiness113.js';
import {archive112,copyDay112} from './probe112.js';
import {api,epoch,signedIn} from './session.js';
import {byId as $,esc as e} from '../core/dom.js';

const tabs={alerts:'التنبيهات',members:'العضوية',posts:'المنشورات والتحرير',sources:'المصادر والموارد',rules:'القواعد',audit:'السجل والدقة',day:'يومي',week:'أسبوعي',month:'شهري'};
const labels={members:'إجمالي الحسابات',joined:'تسجيل جديد',active:'نشاط مرصود',returning:'نشط في الفترتين',memberPosts:'منشورات الأعضاء',auto:'جمع آلي',manual:'إدخال الإدارة',legacy:'مصدر إدخال غير محسوم',published:'منها منشور',rejected:'مرفوض للأعضاء',jobs:'فرص الأعضاء',withApps:'فرص تلقّت طلبات',apps:'طلبات تقديم',accepted:'مقبولة',confirmed:'تثبيت',relief:'طلبات بديل',covered:'بديل مقبول',reports:'بلاغات',duplicates:'اشتباه بتكرار',critical:'حرج',checks:'حالات رصد',resolved:'حالات قيّمها مدير',errors:'إنذارات خاطئة',units:'وحدات مقدّرة',ai:'معالجات المحرّر',ready:'مقترحات جاهزة',snapshot_pending:'معلّق عند الإنشاء',all:'الحسابات',inactive:'دون نشاط مرصود ٣٠ يومًا',verified:'توثيق مقبول',badges:'طلبات توثيق',requests:'طلبات حقوق',pending:'قيد المراجعة',open:'مفتوح',mb:'حجم القاعدة MB',audit:'أحداث المصادقة خلال ٢٤ ساعة'};
const actions={log:'تسجيل فقط',alert:'تنبيه',hold:'تعليق الاعتماد',archive:'أرشفة',pause:'حدّ التوقف'};
const levels=['','معلومة','متوسط','مرتفع','حرج'];
const dt=v=>v?new Date(v).toLocaleString('ar-SY',{timeZone:'Asia/Damascus',dateStyle:'medium',timeStyle:'short'}):'لم يُسجّل';
const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_watch11','POST',{op,args});
const button=(k,label)=>'<button type="button" class="'+(k===tab?'':'alt')+'" data-watch="'+k+'">'+e(label)+'</button>';
const jump=(n,label)=>'<button type="button" class="alt" data-act="metric" data-key="'+n+'">'+label+'</button>';
const card=(title,s)=>'<article class="card"><h3>'+e(title)+'</h3>'+s+'</article>';
const grid=(m,keys,prev={})=>'<div class="metrics85">'+keys.split(' ').map(k=>{
 const delta=m[k]-prev[k];
 return '<div>'+e(labels[k])+'<b>'+e(m[k]??'—')+'</b>'+(Number.isFinite(delta)?'<small>التغير <bdi>'+(delta>0?'+':'')+Number(delta.toFixed(2))+'</bdi></small>':'')+'</div>';
}).join('')+'</div>';
const activity='members joined active returning',posts='memberPosts auto manual legacy published rejected jobs withApps apps accepted confirmed relief covered reports duplicates critical checks resolved errors ai ready units';
const market=m=>Object.entries({areas:'المناطق في الفرص الخارجية',types:'التقديم حسب نوع فرصة العضو',wages:'متوسط الأجر عند توفر ٣ قيم متجانسة',sources:'المصادر · الإجمالي والمنشور',flags:'أكثر القواعد ظهورًا',rejections:'أسباب الرفض المسجلة'}).map(([k,t])=>card(t,(m[k]||[]).map(x=>'<div class="between"><span>'+e(x.name||[x.currency,x.unit].filter(Boolean).join(' / ')||'غير محدد')+'</span><b>'+e(x.n)+(x.accepted!=null?' · نُشر '+e(x.accepted):'')+(x.avg_pay!=null?' · المتوسط '+e(x.avg_pay):'')+'</b></div>').join('')||'لا توجد عينة كافية.')).join('');
let data,tab='alerts',seq=0,list=[],idx=0;
const reporting=()=>['day','week','month'].includes(tab);
const reason='<label>سبب القرار<input name="reason" minlength="4" maxlength="400" required></label>';
const ruleName=c=>data.rules.find(r=>r.code===c)?.title||c;
function alertBox(a){
 const item=['member','external'].includes(a.scope);
 const link=item?'<button type="button" data-act="tools" data-key="'+e(a.ref)+'">أدوات المنشور</button>':jump(({account:1,access:1,messages:5,rights:1,source:3})[a.scope]??0,'فتح القسم');
 return card(levels[a.severity]+' · '+a.code+' · '+ruleName(a.code),'<p>'+e(a.subject)+' · '+actions[a.effect]+'</p><small>'+dt(a.opened)+' · '+e(a.ref?.slice(0,8))+'</small><div class="row">'+link+'</div><details><summary>تسجيل نتيجة المراجعة</summary><form data-op="resolve" data-id="'+e(a.id)+'">'+reason+'<select name="result"><option value="reviewed">تمت المراجعة</option><option value="false_positive">إنذار خاطئ</option></select><button>إغلاق التنبيه دون نشر</button></form></details>');
}
const opts=(obj,v)=>Object.entries(obj).map(([k,t])=>'<option value="'+e(k)+'" '+(String(v)===k?'selected':'')+'>'+e(t)+'</option>').join('');
function rule(r){
 const n=Number(r.code.slice(1)),fixed=n===10;
 const choices=fixed?{pause:actions.pause}:{log:actions.log,alert:actions.alert};
 if([1,2,3,4,5,7,8,14,15,16,17,23,24].includes(n))choices.hold=actions.hold;
 if(n===6)choices.archive=actions.archive;
 return '<details class="card"><summary>'+e(r.code+' · '+r.title+' — '+(r.enabled?actions[r.action]:'متوقفة'))+'</summary><form data-op="rule" data-id="'+r.code+'">'+
 '<label><input name="enabled" type="checkbox" '+(r.enabled?'checked ':'')+(fixed?'disabled':'')+'> مفعّلة</label>'+
 '<label>الحدّ<input name="threshold" type="number" min="1" max="'+(n===9?89:10000)+'" value="'+r.threshold+'" '+([1,2,3,6,7,9,11,12,19,20,21,22,26,27].includes(n)?'':'readonly')+' required></label>'+
 '<label>الخطورة<select name="level">'+opts({1:levels[1],2:levels[2],3:levels[3],4:levels[4]},r.level)+'</select></label><label>الإجراء<select name="action">'+opts(choices,r.action)+'</select></label>'+
 '<label><input type="checkbox" name="push" '+(r.push?'checked':'')+'> إشعار الهاتف</label><label>المتلقي<select name="recipient">'+opts({'':'كل المديرين',...Object.fromEntries(data.admins.map(id=>[id,'مدير · '+id.slice(0,8)]))},r.recipient||'')+'</select></label>'+reason+'<button>حفظ القاعدة</button></form></details>';
}
function view(){
 const {today:m,summary:s,health:h}=data;
 if(tab==='alerts')return card('الأولوية للأعلى خطورة',grid(s,'critical open pending')+'<p>تظهر أول ٢٠٠ حالة. راجع المنشور قبل رفع التعليق. إغلاق التنبيه لا يعتمد المنشور.</p>')+(data.alerts.map(alertBox).join('')||card('تم الفحص','لا توجد تنبيهات مفتوحة.'));
 if(tab==='members')return card('العضوية والتوثيق',grid(s,'all verified inactive badges requests audit')+grid(m,activity)+'<p>النشاط تقديري من الدخول والنشر والتقديم والتفاعل المسجّل اليوم. غياب أحداث المصادقة لا يثبت غياب محاولات الدخول الفاشلة.</p>'+jump(1,'الأعضاء والصلاحيات'));
 if(tab==='posts')return card('منذ منتصف الليل بتوقيت دمشق',grid(m,posts)+jump(2,'مركز المراجعة'))+market(m);
 if(tab==='sources')return card('آخر اتصال بالجامع · '+dt(h.last_feed),grid(s,'mb pending')+grid(m,'units ai ready')+jump(0,'عداد المحرّر')+jump(3,'إدارة المصادر'))+card('المصادر المفعّلة',(data.sources||[]).map(x=>'<div class="line85"><b>'+e(x.name)+'</b><span>فشل متتالٍ '+e(x.failures??'—')+' · آخر فحص '+dt(x.checked)+' · آخر نجاح '+dt(x.success)+'</span></div>').join('')||'لا مصادر مفعلة');
 if(tab==='rules')return card('ضوابط المراقبة','ينطبق التعديل على الرصد اللاحق. تبقى التنبيهات السابقة في السجل. حدّ المحرّر الاحتياطي ثابت. الأرشفة تخص المواد الخارجية المنتهية دون حفظ أو طلب مفتوح.')+data.rules.map(rule).join('');
 if(tab==='audit')return card('تقييم المدير اليوم',grid(m,'resolved errors')+(m.resolved?'نسبة الحالات التي لم تُصنّف خاطئة '+Math.round(100*(1-m.errors/m.resolved))+'٪':'لا توجد مراجعات كافية لتقدير الدقة.'))+card('آخر ١٠٠ حالة مغلقة',data.history.map(x=>'<p>'+dt(x.closed)+' · '+e(x.code)+' · '+e(x.subject)+' · '+e(({automatic:'آلي',removed:'سحب أو رفض',reviewed:'تمت المراجعة',false_positive:'إنذار خاطئ'})[x.result])+' · '+e(x.reason)+'</p>').join('')||'لا حالات')+card('آخر ١٠٠ تغيير وقرار',data.edits.map(x=>'<details><summary>'+dt(x.at_time)+' · '+e(({rule:'تعديل قاعدة',access:'صلاحيات',resolve:'مراجعة'})[x.kind])+' · '+e(x.who?.slice(0,8))+'</summary><p dir="auto">'+e(JSON.stringify(x.detail))+'</p></details>').join('')||'لا تغييرات');
 const r=list[idx];
 return card('التقارير المحفوظة · ١٢ شهرًا','اليومي والأسبوعي ينتهيان الساعة ٩ مساءً، والأسبوع ينتهي الخميس. الشهري ينتهي عند بداية الشهر التالي بتوقيت دمشق.'+(r?'<label>نهاية الفترة<select id="period11">'+opts(list.map(x=>dt(x.ending)),idx)+'</select></label>'+button('csv','تنزيل CSV')+button('json','تنزيل JSON'):' لا تقارير.'))+(r?card(dt(r.starting)+' — '+dt(r.ending),(r.metrics.partial?'<p>تغطية جزئية لفترة سبقت تشغيل المراقب.</p>':'')+'التغيّر مقارنة بالفترة السابقة وفق السجلات المتاحة عند الإنشاء. حالات المنشورات تخص المواد المدخلة خلال الفترة.'+grid(r.metrics,activity+' '+posts+' snapshot_pending',r.previous))+market(r.metrics):'');
}
function draw(){
 $('monitor11').innerHTML='<div class="row">'+Object.entries(tabs).map(([k,v])=>button(k,v)).join('')+button('scan','فحص الآن')+'</div><p role="status" id="notice11"></p>'+view();
}
export function clearWatch(){
 $('report112').replaceChildren();$('summary112').replaceChildren();seq++;data=null;list=[];tab='alerts';idx=0;
 $('monitor11').replaceChildren();$('health11').replaceChildren();
}
export async function refreshWatch(op='read',args={}){
 if(!signedIn())return;
 const id=++seq,session=epoch,valid=()=>id===seq&&session===epoch&&signedIn();
 try{
  void health112(valid);
  const fresh=await rpc(op,args);
  if(!valid())return;
  data=fresh;
  const {health:h,summary:s}=data;
  $('health11').innerHTML=card((Date.now()-Date.parse(h.last_run)>600000?'تأخّر الفحص':'آخر فحص')+' · '+dt(h.last_run),jump(8,'المراقبة الذكية · '+s.critical+' حرج · '+s.open+' مفتوح')+'<p>'+(data.devices?'أجهزة التنبيه · '+data.devices:'لتلقّي التنبيهات فعّل إشعارات الهاتف من واجهة المستخدم بحساب المدير.')+'</p>');
  const reports=reporting()?await rpc('reports',{kind:tab}):[];
  if(!valid())return;
  list=reports;idx=0;draw();
  if(op!=='read')$('notice11').textContent=op==='scan'?'اكتمل طلب الفحص. راجع توقيت آخر فحص.':'حُفظ القرار.';
 }catch{
  if(!valid())return;
  const msg='تعذّر تأكيد العملية. تحقّق من الاتصال والصلاحية ثم حدّث اللوحة قبل المحاولة مجددًا.';
  $('health11').textContent=msg;
  if($('notice11'))$('notice11').textContent=msg;
  else $('monitor11').textContent=msg;
 }
}
$('monitor11').onsubmit=async ev=>{
 ev.preventDefault();
 const f=ev.target,{op,id}=f.dataset;
 if(!signedIn()||!data||!op)return;
 const args=Object.fromEntries(new FormData(f));
 if(op==='resolve')args.id=id;
 else Object.assign(args,{code:id,rev:data.rules.find(r=>r.code===id).rev,enabled:f.elements.enabled.checked,push:f.elements.push.checked});
 const btn=f.querySelector('button');btn.disabled=true;
 try{await refreshWatch(op,args)}finally{btn.disabled=false}
};
$('monitor11').onchange=ev=>{if(ev.target.id==='period11'){idx=+ev.target.value;draw()}};
$('monitor11').onclick=ev=>{
 const key=ev.target.closest('[data-watch]')?.dataset.watch;
 if(!key||!signedIn())return;
 if(key==='scan')return refreshWatch('scan');
 if(Object.hasOwn(tabs,key)){tab=key;return refreshWatch()}
 const r=list[idx];if(!r)return;
 const csv=[['المؤشر','الفترة','السابقة'],...Object.keys(labels).filter(k=>typeof r.metrics[k]==='number').map(k=>[labels[k],r.metrics[k],r.previous[k]])].map(x=>x.join(',')).join('\r\n');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([key==='csv'?'\ufeff'+csv:JSON.stringify(r,null,2)],{type:key==='csv'?'text/csv;charset=utf-8':'application/json'}));
 link.download='Elixir-'+tab+'-'+r.ending.slice(0,10)+'.'+key;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
};

async function health112(valid){
 const summary=$('summary112'),report=$('report112');
 summary.textContent=report.textContent='جارٍ فحص الاتصال بالقاعدتين…';
 const [h,archive,day,b]=await Promise.all([api('/rest/v1/rpc/elixir_health112','POST',{}).catch(()=>null),archive112(),copyDay112(),api('/rest/v1/rpc/elixir_continuity112','POST',{}).catch(()=>null)]);
 if(!valid())return;
 const warnings=[];
 if(!h)warnings.push('تعذّر تحميل تقرير القاعدة الأساسية. تحقق من الاتصال وصلاحيات المدير.');
 if(!archive)warnings.push('تعذّر تأكيد اتصال الأرشيف. راجع حالته قبل أي حذف.');
 if(day&&h&&Date.parse(h.checked)-Date.parse(day+'T23:59:59+03:00')>=432000000)warnings.push('مضت خمسة أيام على الأقل دون تسجيل نسخة جديدة في الأرشيف. راجع المواد المستحقة للنقل.');
 if(day===false&&archive)warnings.push('تعذّرت قراءة تاريخ آخر نقل.');
 if(!b)warnings.push('تعذّر تحميل إيصالات النسخ. لا يمكن تأكيد الحماية.');
 else {
  if(!b.guard||b.jobs!==3)warnings.push('تحقّق من حماية الحذف وتشغيل مهام النسخ الثلاث.');
  if(b.state==='failed')warnings.push('لم يتأكد استلام آخر دفعة. راجع اتصال الأرشيف.');
  if(!b.last||Date.parse(b.checked)-Date.parse(b.last)>36*3600000)warnings.push('تأخّر تأكيد الاتصال اليومي بالأرشيف.');
  if(!b.backup||Date.parse(b.checked)-Date.parse(b.backup)>8*86400000)warnings.push('النسخة الأسبوعية متأخرة.');
 }
 const days=h?.activity?Math.floor((Date.parse(h.checked)-Date.parse(h.activity))/86400000):null;
 if(h&&days===null)warnings.push('لا يوجد نشاط مسجّل للأعضاء أو المنشورات.');
 if(days>=5)warnings.push('مرّت '+days+' أيام على آخر نشاط مرصود للأعضاء أو إضافة منشور.');
 if(h&&(!h.watch||Date.parse(h.checked)-Date.parse(h.watch)>600000))warnings.push('تأخّر فحص المراقب الداخلي.');
 const weeks=h?.jobs||[];
 if(weeks[0]?.failed)warnings.push('سُجّل فشل في بعض المهام المجدولة. راجع التقرير الأسبوعي.');
 const {count,checks}=readiness(h,archive,b);
 const line='<p>الأساسية · '+(h?'متصلة':'غير مؤكدة')+' &nbsp; الأرشيف · '+(archive?'متصل':'غير مؤكد')+'</p>'+
 warnings.map(x=>'<p role="alert" style="color:#a03928">'+e(x)+'</p>').join('');
 summary.innerHTML=card('سلامة النظام',line+jump(8,'عرض تقرير الاستمرارية'));
 report.innerHTML=card('جاهزية التشغيل · '+count+' من '+checks.length,
 '<ul>'+checks.map(([label,ok])=>'<li>'+e(label)+' · '+(ok?'مؤكّد':'يحتاج تحققًا')+'</li>').join('')+'</ul>'+
 '<small>تخص هذه المؤشرات التشغيل والنسخ فقط. يلزم اختبار تأكيد البريد وتجربة الأعضاء قبل الإطلاق.</small>')+
 card('سلامة النظام واستمرارية التشغيل',line+
 '<p class="muted">آخر فحص · '+dt(h?.checked)+'<br>آخر نشاط للأعضاء أو إضافة منشور · '+dt(h?.activity)+'</p>'+
 '<p>موسوم كمؤرشف في القاعدة الأساسية · '+(h?.marked??'—')+'</p>'+
 '<p>آخر يوم نسخ في الأرشيف الثاني · <bdi>'+e(day===false?'غير متاح':day||'لا توجد نسخ')+'</bdi></p>'+
 (b?'<h4>النسخ المشفّر لمنشورات التحرير</h4><p>آخر نسخة أسبوعية · '+dt(b.backup)+' · '+(b.total??'—')+' منشورًا<br>آخر نقل للمؤرشف · '+dt(b.transfer)+'<br>مؤرشف ينتظر التأكيد · '+b.waiting+'<br>حماية الحذف · '+(b.guard?'مفعّلة':'غير مفعّلة')+'<br>المهام النشطة · '+b.jobs+' من ٣</p>'+
 '<small>تُنقل التغييرات المؤرشفة يوميًا الساعة ٥ و١٥ دقيقة صباحًا، وتُنسخ جميع منشورات التحرير كل اثنين الساعة ٥ و٤٠ دقيقة صباحًا بتوقيت دمشق. لا تشمل النسخة الحسابات والرسائل.</small>':'')+
 '<a href="https://supabase.com/dashboard/project/lykorherglbjrrhrvilj" target="_blank" rel="noopener noreferrer">فتح مشروع الأرشيف في Supabase</a>'+
 '<h4>المهام المجدولة حسب الأسبوع</h4><small>بداية الأسبوع بتوقيت دمشق · ضمن آخر ٢٨ يومًا من السجل المتاح</small>'+
 (weeks.map(w=>'<p><bdi>'+e(w.week)+'</bdi> · نجحت '+Number(w.good)+' · أخفقت '+Number(w.failed)+'</p>').join('')||'<p>لا يوجد سجل متاح.</p>')+
 '<small>نجاح تشغيل المهمة لا يؤكد وصول البيانات إلى الأرشيف.</small>');
}
