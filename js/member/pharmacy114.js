import {esc as e} from '../core/dom.js';
import {dayOf,weekdayOf,stampOf,period} from '../shared/time.js';
import {api,version} from './session.js';
import {totals,range,addDays} from './pay114.js';
import {parsePhone} from '../shared/phone.js';
import {siteUrl} from '../core/config.js';

const call=(op,args)=>api('/rest/v1/rpc/elixir_pharmacy114','POST',{op,args});
const btn=(label,op,id='',main=false)=>'<button type="button" class="mini '+(main?'':'alt')+'" data-rx="'+op+'" data-id="'+e(id)+'">'+e(label)+'</button>';
const field=(name,label,value='',type='text',opts='required')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+e(value)+'" '+opts+'></label>';
const box=(title,body)=>'<article class="rxBox"><strong>'+e(title)+'</strong>'+body+'</article>';
const money=n=>Number(n).toLocaleString('en-US')+' ل.س';
const local=t=>stampOf(t).replace(' ','T');
const states={planned:'مجدولة',absent:'غائب',present:'حاضر',cancelled:'ملغاة'};
const tabs={home:'نظرة عامة',team:'الفريق',calendar:'الجدول',attendance:'الدوام',pay:'الأجور والتقارير',settings:'الإعدادات'};
const summary=r=>'<p>'+r.present+' حضور · '+r.absent+' غياب · '+r.late+' دقيقة تأخير</p><p>'+Math.floor(r.minutes/60)+' س و'+r.minutes%60+' د · '+r.closed+' مكتملة · <b>'+money(r.pay)+'</b></p>';
const status=d=>'<p>'+period(d)+' · '+money(d.pay)+'</p><small>'+states[d.status]+(d.arrived?' · دخول '+stampOf(d.arrived):'')+(d.left_at?' · خروج '+stampOf(d.left_at):'')+'</small>';
export function workspace(root,branch,refresh){
 const v=version,alive=()=>root.isConnected&&v===version;
 let data,carried=[],tab=branch?'home':'mine',day=dayOf(Date.now()),mode=branch?'day':'week',busy=false,notice='';
 const staff=id=>data.staff.find(x=>x.id===id);
 const name=id=>staff(id)?.label||'—';
 const active=()=>data.staff.filter(x=>x.active);
 const duty=id=>[...data.duties,...carried].find(x=>x.id===id);
 const dateBar=()=>{
  const r=range(day,mode);
  return '<div class="rxDates">'+Object.entries({day:'يوم',week:'أسبوع',month:'شهر'}).map(([k,t])=>btn(t,'mode',k,k===mode)).join('')+
   btn('اليوم','today')+'</div><div class="rxDates">'+btn('السابق','prev')+'<input aria-label="تاريخ الجدول" type="date" value="'+day+'">'+btn('التالي','next')+'</div><small>بتوقيت دمشق · '+r.date+(r.days>1?' حتى '+addDays(r.date,r.days-1):'')+'</small>';
 };
 function staffCard(s){
  const actions=!s.active?'':s.linked?btn('فصل الحساب','revoke',s.id):s.candidate?
   '<p>طلب ربط من '+e(s.who||'عضو')+' · تحقّق من هويته قبل الموافقة</p>'+btn('تأكيد الربط','approve',s.id,true)+btn('رفض','revoke',s.id):
   btn(s.invited?'تجديد الدعوة':'دعوة للانضمام','invite',s.id)+ (s.invited?btn('إلغاء الدعوة','revoke',s.id):'');
  return box(s.label+' · '+(!s.active?'سابق':s.linked?'مرتبط':'سجل داخلي'),'<p>'+e(s.specialty)+' <bdi>'+e(s.phone)+'</bdi></p>'+actions+btn('تعديل','staff',s.id)+btn(s.active?'إيقاف':'إعادة تفعيل','toggle',s.id)+(s.active?'':btn('حذف نهائي','remove',s.id)));
 }
 function shiftCard(d){
  const pending=d.status==='planned',started=Date.parse(d.starts)<=Date.now();
  let controls='';
  if(pending)controls+=btn('تعديل','plan',d.id)+btn('إلغاء المناوبة','cancel',d.id);
  if(pending&&Date.parse(d.ends)>Date.now())controls+=d.substitute?'<p>بانتظار '+e(name(d.substitute))+'</p>'+btn('سحب الطلب','withdraw',d.id):btn('طلب بديل','replace',d.id);
  if(started&&d.status!=='cancelled')controls+=btn(d.arrived?'تعديل الحضور والانصراف':'تسجيل الدوام','clock',d.id,true)+btn('غياب','absent',d.id);
  return box(name(d.worker)+(d.previous?' · بدل '+name(d.previous):''),status(d)+'<div>'+controls+'</div>');
 }
 function calendar(){
  const r=range(day,mode),groups=new Map();
  for(const d of data.duties){
   const key=dayOf(d.starts);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(d);
  }
  return Array.from({length:r.days},(_,i)=>{
   const date=addDays(r.date,i),list=groups.get(date)||[];
   return '<div class="rxDay"><b>'+weekdayOf(date)+' · '+date+'</b>'+btn('＋ مناوبة','newDate',date)+'</div>'+list.map(shiftCard).join('');
  }).join('');
 }
 function content(){
  if(tab==='mine')return '<h3>فريقي ومناوباتي الداخلية</h3>'+btn('إدخال رمز دعوة','join','',true)+dateBar()+
   (data.teams.map(t=>box(t.title,(t.linked?t.duties.map(d=>box(d.offer?'طلب تغطية مناوبة':'مناوبتي',status(d)+(d.offer?btn('قبول','accept',t.id+':'+d.id,true)+btn('اعتذار','decline',t.id+':'+d.id):''))).join('')||'<p>لا مواعيد في الفترة.</p>':'<p>بانتظار تأكيد صاحب الصيدلية</p>')+btn('إلغاء الربط','unlink',t.id))).join('')||'<p>يمكنك ربط سجلّك الداخلي بالرمز الذي يرسله صاحب الصيدلية.</p>');
  if(tab==='settings')return form('settings',field('title','اسم الصيدلية',branch.title,'text','required maxlength="80" minlength="2"')+field('place','المنطقة والعنوان',branch.place,'text','required maxlength="160" minlength="2"')+field('hours','أوقات عمل الصيدلية',data.hours||'','text','maxlength="140"'));
  if(tab==='team')return btn('إضافة صيدلي','staff','',true)+'<p>يمكن إضافة الموظف دون حساب. لا تُدخل بياناته دون إذنه. لحذف سجل موظف أوقفه أولاً، ثم اختر «حذف نهائي».</p>'+data.staff.map(staffCard).join('');
  const rows=data.duties.filter(d=>d.status!=='cancelled');
  if(tab==='pay')return dateBar()+box('إجمالي الفترة',summary(totals(rows)))+
   '<small>يُحسب الأجر المتفق عليه كاملًا بعد تسجيل الدخول والخروج، حسب يوم بداية المناوبة، دون خصم تلقائي للتأخير. لا تشمل الأرقام الإعلانات.</small>'+
   data.staff.map(s=>{const list=rows.filter(d=>d.worker===s.id);return list.length?box(s.label,summary(totals(list))):''}).join('');
  const night=carried.length?'<h3>مستمرة من الأمس</h3>'+carried.map(shiftCard).join(''):'';
  if(tab==='attendance')return dateBar()+'<p>تسجيل يدوي بعد بدء الموعد</p>'+night+(rows.filter(d=>Date.parse(d.starts)<=Date.now()).map(shiftCard).join('')||'<p>لا توجد مناوبات بدأت في هذه الفترة.</p>');
  const tools='<div class="rxDates">'+btn('＋ مناوبة داخلية','plan','',true)+btn('إضافة صيدلي','staff')+'</div>';
  if(tab==='calendar')return tools+dateBar()+calendar();
  const stats=totals(rows);
  return '<h3>'+e(branch.title)+'</h3><small>'+e(branch.place)+(data.hours?' · '+e(data.hours):'')+'</small>'+
   '<p>اليوم · '+day+' بتوقيت دمشق</p><div class="rxMetrics">'+[['الفريق',active().length],['المناوبات',rows.length],['الحضور',stats.present],['الغياب',stats.absent]].map(([t,n])=>'<div><strong>'+n+'</strong>'+t+'</div>').join('')+'</div>'+
   tools+'<small>تُحفظ المناوبات داخل الفرع فورًا دون نشر أو مراجعة.</small>'+
   (data.staff.some(x=>x.candidate)?'<p>'+btn('طلبات ربط بانتظارك','tab','team')+'</p>':'')+
   night+(rows.map(shiftCard).join('')||'<p>لا توجد مناوبات تبدأ اليوم.</p>');
 }
 function form(op,body,id=''){
  return '<form data-save="'+op+'" data-id="'+e(id)+'">'+body+'<div class="rxDates"><button type="submit">حفظ</button>'+btn('رجوع','back')+'</div></form>';
 }
 function show(body){
  if(!alive())return;
  root.innerHTML=(branch?'<div class="rxTabs">'+Object.entries(tabs).map(([k,t])=>btn(t,'tab',k,k===tab)).join('')+'</div>':'')+
   '<p role="status">'+e(notice)+'</p>'+(body??content());
  notice='';
 }
 function editor(op,id){
  const s=id&&op==='staff'?staff(id):null,d=id&&op!=='staff'?duty(id):null;
  const select='<label>الصيدلي<select required name="staff"><option value="">اختر من الفريق</option>'+active().filter(x=>op!=='replace'||x.id!==d.worker).map(x=>'<option value="'+x.id+'" '+(x.id===d?.worker?'selected':'')+'>'+e(x.label)+(x.linked?' · مرتبط':'')+'</option>').join('')+'</select></label>';
  if(op==='staff')return show(form(op,'<h3>بيانات الصيدلي</h3>'+field('label','الاسم',s?.label,'text','required minlength="2" maxlength="80"')+field('phone','الهاتف (اختياري)',s?.phone,'tel','maxlength="30"')+field('specialty','الاختصاص أو الدور (اختياري)',s?.specialty,'text','maxlength="80"')+(s?'':'<label class="check"><input type="checkbox" required><span>أخبرته بأن الصيدلية تحفظ اسمه ورقمه ومواعيده وأجره في Elixir، ووافق.</span></label>'),id));
  if(op==='join')return show(form('claim','<p>سيظهر اسمك لصاحب الصيدلية لتأكيد الربط. لا تشارك الرمز.</p>'+field('code','رمز الدعوة','','text','required minlength="32" maxlength="32"')));
  if(op==='clock')return show(form('attendance','<h3>'+e(name(d.worker))+'</h3>'+field('arrived','وقت الدخول',local(d.arrived||Date.now()),'datetime-local')+field('left_at','وقت الخروج (يمكن تسجيله لاحقًا)',d.left_at?local(d.left_at):'','datetime-local','')+'<small>بتوقيت دمشق. يُحسب الأجر بعد تسجيل الخروج.</small>',id));
  if(!active().length)return show('<p>أضف أول صيدلي قبل جدولة المناوبة.</p>'+btn('إضافة صيدلي','staff','',true)+btn('رجوع','back'));
  if(op==='replace')return show('<p>يُرسل الطلب للحساب المرتبط ليقبله داخل «فريقي». إذا كان السجل داخليًا فقط، يُعيّن البديل فورًا بعد اتفاقكما. للبحث خارج الفريق استخدم قسم الإعلانات.</p>'+form(op,select,id)+btn('إضافة صيدلي','staff'));
  show(form(op,'<h3>مناوبة داخلية · توقيت دمشق</h3>'+select+field('starts','تاريخ ووقت البداية',d?local(d.starts):day+'T08:00','datetime-local')+field('ends','تاريخ ووقت النهاية',d?local(d.ends):day+'T16:00','datetime-local')+field('pay','أجر المناوبة بالليرة السورية',d?.pay,'number','required min="0" max="99999999999" step="1"')+(d?'<small>التعديل لهذا الموعد فقط ويلغي أي طلب بديل معلّق.</small>':field('weeks','عدد الأسابيع مع الأسبوع الأول',1,'number','required min="1" max="12"')),id));
 }

 function warn(msg){if(alive())root.querySelector('[role=status]').textContent=msg}
 async function run(op='',args={}){
  if(busy||!alive())return;
  busy=true;
  root.setAttribute('aria-busy','true');
  warn('جارٍ التحديث…');
  let saved=false;
  try{
   if(op){
    const result=await call(op,{...args,branch:branch?.id});
    if(!alive())return;
    saved=true;
    if(op==='invite'){
     const msg='دعوة فريق '+branch.title+' في Elixir. سجّل الدخول أو أنشئ حسابك عبر '+siteUrl+' ثم اختر «فريقي ودعواتي» وأدخل الرمز خلال ٧٢ ساعة: '+result.code;
     return show('<h3>دعوة خاصة إلى '+e(staff(args.staff).label)+'</h3><p>انسخ الدعوة وأرسلها لصاحبها فقط. بعد قبولها راجع طلب الربط من الفريق. الرمز لمرة واحدة.</p><textarea readonly rows="5">'+e(msg)+'</textarea>'+btn('نسخ الدعوة','copy','',true)+btn('العودة للفريق','reload'));
    }
    if(op==='settings')return refresh();
    if(op==='staff')tab='team';
    if(op==='plan'){day=args.starts.slice(0,10);tab='calendar'}
    notice=op==='claim'?'أُرسل طلب الربط لصاحب الصيدلية.':op==='replace'&&staff(args.staff)?.linked?'بانتظار قبول البديل من «فريقي ودعواتي».':'تم الحفظ';
   }
   if(op==='approve'||op==='revoke'||op==='toggle'||op==='remove')tab='team';
   // عرض اليوم يشمل أمس، لتبقى المناوبة الليلية المستمرة ظاهرة لتسجيل الانصراف.
   const daily=branch&&mode==='day';
   const next=await call(branch?'load':'mine',{branch:branch?.id,...(daily?{date:addDays(day,-1),days:2}:range(day,mode))});
   if(!alive())return;
   data=next;carried=[];
   if(daily){
    carried=next.duties.filter(d=>dayOf(d.starts)<day&&dayOf(d.ends)>=day&&!d.left_at&&!['cancelled','absent'].includes(d.status));
    data.duties=next.duties.filter(d=>dayOf(d.starts)===day);
   }
   show();
  }catch(err){
   if(!alive())return;
   if(saved||!op){
    root.innerHTML='<p role="status">'+(saved?'تم الحفظ. ':'')+'تعذّر تحميل الجدول.</p>'+btn('إعادة المحاولة','reload');return;
   }
   warn(({409:'تأكد من عدم تداخل المواعيد أو وجود مناوبات قادمة عند الإيقاف.',410:'الرمز غير صالح أو انتهت صلاحيته.',403:'لا تملك صلاحية هذا الإجراء.',429:'بلغت الحد المسموح.'})[err.status]||'تعذّر الحفظ. راجع البيانات والأوقات وحدّث اللوحة قبل التكرار.');
  }finally{busy=false;root.removeAttribute('aria-busy')}
 }
 root.onsubmit=event=>{
  event.preventDefault();event.stopPropagation();
  const f=event.target,{save:op,id}=f.dataset,a=Object.fromEntries(new FormData(f));
  if(op==='staff'){
   if(a.phone&&!parsePhone(a.phone))return warn('أدخل رقم محمول سوري أو دولي صالحًا أو اتركه فارغًا.');
   a.phone=parsePhone(a.phone);if(id)a.staff=id;
  }
  if(op==='plan'&&a.starts>=a.ends)return warn('حدّد نهاية بعد البداية، وفي اليوم التالي للمناوبة الليلية.');
  if(op==='attendance'){a.status='present';a.left_at=a.left_at||null}
  if(id&&op!=='staff')a.duty=id;
  run(op,a);
 };
 root.onchange=ev=>{
  if(ev.target.type==='date'&&ev.target.value&&!busy){day=ev.target.value;run()}
 };
 root.onclick=async ev=>{
  const button=ev.target.closest('button[data-rx]');if(!button||busy)return;
  ev.stopPropagation();
  const {rx:op,id}=button.dataset;
  if(op==='copy'){
   const area=root.querySelector('textarea');area.select();
   try{await navigator.clipboard.writeText(area.value);warn('نُسخت الدعوة.')}catch{warn('انسخ النص المحدّد يدويًا.')}return;
  }
  if(op==='back')return show();
  if(op==='newDate'){day=id;return editor('plan','')}
  if(['plan','staff','clock','join','replace'].includes(op))return editor(op,id);
  if(op==='tab'){tab=id;if(tab==='home'){mode='day';day=dayOf(Date.now())}if(['calendar','pay'].includes(tab)&&mode==='day')mode=tab==='pay'?'month':'week'}
  if(op==='mode')mode=id;
  if(op==='today')day=dayOf(Date.now());
  if(op==='next'||op==='prev'){const r=range(day,mode);day=addDays(r.date,op==='next'?r.days:-1)}
  const prompts={approve:'هل تحققت من هوية العضو؟ سيرى مواعيد هذا السجل وأجوره.',revoke:'إلغاء الدعوة أو فصل الحساب عن هذا السجل؟',toggle:'تغيير حالة الموظف؟ عند الإيقاف يفصل الحساب وتبقى السجلات السابقة.',unlink:'فصل حسابك عن الفريق؟',remove:'حذف سجل الموظف نهائيًا؟ يُحذف اسمه ورقمه وكل مناوباته وحضوره وأجوره، وتتغير تقارير الفترات السابقة. لا يمكن التراجع.',absent:'تسجيل غياب وإلغاء أي أوقات حضور لهذا الموعد؟',cancel:'إلغاء هذه المناوبة فقط؟',accept:'قبول تغطية المناوبة بالأجر المعروض؟',decline:'الاعتذار عن تغطية المناوبة؟'};
  if(prompts[op]&&!confirm(prompts[op]))return;
  if(['invite','approve','toggle','revoke','unlink','remove'].includes(op))return run(op,{staff:id,candidate:op==='approve'?staff(id).candidate:undefined});
  if(op==='accept'||op==='decline'){const [staff,duty]=id.split(':');return run(op,{staff,duty})}
  if(op==='cancel'||op==='withdraw')return run(op,{duty:id});
  if(op==='absent')return run('attendance',{status:'absent',duty:id});
  run();
 };
 root.innerHTML='<p role="status"></p>';run();
}
