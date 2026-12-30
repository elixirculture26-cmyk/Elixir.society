import {esc,button,byId} from '../core/dom.js';
import {stampOf} from './time.js';
import {openModal,notify} from '../core/overlay.js';
export const links='<a href="/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a> · <a href="/terms.html" target="_blank" rel="noopener">قواعد الاستخدام</a>';
const kinds={warning:'إنذار',suspend:'تعليق مؤقت',ban:'حظر الأنشطة',lift:'رفع التعليق أو الحظر',appeal:'اعتراض',privacy:'طلب خصوصية',delete:'حذف الحساب'};
const labels={issued:'صادر',ready:'بانتظار تأكيد العضو',open:'قيد المراجعة',cancelled:'ملغى',accepted:'مقبول',rejected:'مرفوض',overturned:'أُلغي القرار'};
const caps={jobs:'نشر الفرص',posts:'نشر المحتوى',apply:'التقديم',relief:'دعوات البديل',chat:'المراسلة',links:'طلبات التواصل'};
export const rights=(api,op,args={})=>api('/rest/v1/rpc/elixir_rights10','POST',{op,args});
const act=(op,title,id='')=>`<button type="button" class="alt mini" data-op="${op}" data-id="${esc(id)}">${title}</button>`;
const reason='<label>التفاصيل دون بيانات حساسة<textarea name="text" minlength="5" maxlength="700" required rows="3"></textarea></label>';
const card=(x,actions='')=>`<article class="card"><strong>${x.kind==='ban'&&x.until_at?'حذف مبدئي':kinds[x.kind]} · ${labels[x.status]}</strong>
<p>${esc(x.body)}</p><small>${stampOf(x.created)}${x.until_at?(x.kind==='ban'?' · نهاية الاعتراض ':' · حتى ')+stampOf(x.until_at):''}</small>
${x.response?'<p>رد الإدارة · '+esc(x.response)+'</p>':''}${actions}</article>`;
export async function showRights({api,valid,member,people,erase}){
 const admin=!!people,queue=admin&&!member,person=member?.id;
 openModal('<section id="rights10">جارٍ التحميل…</section>');
 const root=byId('rights10'),live=()=>valid()&&root.isConnected;
 const call=(op,args)=>rights(api,op,{person,...args});
 const close=button('إغلاق','closeModal');
 let data,busy=false;
 const show=html=>{root.innerHTML=html+'<p class="error" role="alert"></p>'+close;};
 function render(){
  if(queue){
   show('<h2>الاعتراضات والخصوصية والحذف</h2>'+ (data.map(x=>card(x,act('review',esc(people.find(p=>p.id===x.person)?.name||'عضو')+' · مراجعة',x.id))).join('')||'<p>لا توجد طلبات مفتوحة.</p>'));return;
  }
  const {items,blocked,limited,agreed}=data;
  const limitedText=limited?'إرسال المنشورات والفرص والدعوات والرسائل وطلبات التواصل والتقديم متوقف حالياً.':'لا يوجد تعليق شامل ساري.';
  const pending=k=>items.some(x=>x.kind===k&&['open','ready'].includes(x.status));
  let html='<h2>'+esc(admin?member.name:'حقوقي وقرارات الإدارة')+'</h2><p>'+limitedText+'</p>';
  const stages={active:'نشط',warning:'١ · إنذار',suspend:'٢ · تعليق مؤقت',preliminary:'٣ · حذف مبدئي',legacy:'حظر سابق'};
  if(data.stage12)html+='<h3>'+stages[data.stage12]+'</h3>';
  if(data.stage12==='preliminary'){
   html+='<p>يُخفى الحساب من دليل الأعضاء ومنشوراته من موجز الأعضاء. تنتهي مهلة الاعتراض بعد ١٦٨ ساعة · '+stampOf(data.deadline12)+' بتوقيت دمشق.</p>';
   if(pending('appeal'))html+='<p>اعتراض قيد المراجعة.</p>';
   if(!data.canAppeal12)html+='<p>انتهت مهلة الاعتراض. لا يحدث حذف تلقائي.</p>';
   html+='<p>٤ · الحذف النهائي مقفل حتى تفعيل واتساب والتحقق من إرسال الإنذار الأخير.</p>';
   if(admin)html+='<button type="button" disabled>الحذف النهائي غير متاح</button>';
  }
  if(blocked.length)html+='<p>قيود منفصلة · '+blocked.map(k=>caps[k]).join('، ')+'</p>'+(!admin&&!pending('appeal')?act('appeal','اعتراض على قيود الخدمات'):'');
  if(admin){
   html+='<p>تظل البلاغات ومراسلة الإدارة والاطلاع على الطلبات السابقة متاحة. رفع التعليق لا يغيّر قيود الخدمات المنفصلة.</p>'+(data.stage12?act('rule','إدارة القرار'):'يرجى تحديث الخادم أولًا.');
  }else{
   html+='<p>'+links+'</p><p>موافقتك على الوثيقتين · 10.0 · '+stampOf(agreed)+'</p>';
   if(!data.admin){
    if(!pending('privacy'))html+=act('privacy','طلب بياناتي أو تصحيحها أو سحب الموافقة');
    if(!pending('delete'))html+=act('delete','طلب حذف الحساب');
   }else html+='<p>لحماية صلاحيات الإدارة تتم مراجعة حساب المدير عبر البريد الوارد في السياسة.</p>';
  }
  html+='<h3>آخر القرارات والطلبات · توقيت دمشق</h3>';
  show(html+(items.map(x=>{
   let tools='';
   if(!admin&&['ready','open'].includes(x.status))tools+=act('cancel','إلغاء الطلب',x.id);
   if(!admin&&x.status==='ready')tools+=act('erase','متابعة الحذف النهائي',x.id);
   if(!admin&&!pending('appeal')&&(data.stage12!=='preliminary'||data.canAppeal12&&x.id===data.revision12)&&x.status==='issued'&&(x.kind==='warning'||(x.id===data.last&&limited)))tools+=act('appeal','اعتراض',x.id);
   return card(x,tools);
  }).join('')||'<p>لا يوجد سجل بعد.</p>'));
 }
 async function refresh(){
  data=await call(queue?'queue':admin?'inspect':'status');
  if(live())render();
 }
 try{await refresh()}catch{if(live())show('<p>تعذّر تحميل السجل. أعد فتح النافذة.</p>');return}
 root.onclick=async ev=>{
  const b=ev.target.closest('[data-op]');if(!b||busy||!live())return;
  const {op,id}=b.dataset;
  if(op==='back')return render();
  const x=(queue?data:data.items).find(r=>r.id===id);
  let fields=reason,title=kinds[op]||'مراجعة الطلب',submit='إرسال';
  if(op==='review'){
   busy=true;
   try{
    const detail=await call('inspect',{person:x.person});
    if(!live())return;
    const related=detail.items.find(y=>y.id===x.related);
    fields=card(x)+(related?card(related):'')+'<p>العضو · '+esc(people.find(p=>p.id===x.person)?.name)+' · '+esc(x.person.slice(0,8))+'</p>'+
    (x.revision?'<p>قبول الاعتراض يرفع قيود الخدمات للنسخة المعترض عليها · '+detail.blocked.map(k=>caps[k]).join('، ')+'</p>':'')+
    (x.kind==='delete'?'<p>تحقق من الالتزامات والبلاغات. الموافقة تتيح للعضو وحده تأكيد الحذف.</p>':x.kind==='privacy'?'<p>نفّذ الطلب بعد التحقق من الهوية ثم وثّق الرد. لا تضع بيانات خاصة هنا.</p>':'')+
    '<label>القرار<select name="decision" required><option value="">اختر</option><option value="accept">قبول</option><option value="reject">رفض</option></select></label>'+reason;
   }catch{if(live())notify('تعذر فتح الطلب');return}finally{busy=false}
  }
  if(op==='rule'){
   title='قرار إداري · '+esc(member.name);
   const next={active:'warning',warning:'suspend',suspend:'ban'}[data.stage12];
   const options=next&&!data.items.some(x=>x.kind==='appeal'&&x.status==='open')?'<option value="'+next+'">'+(next==='ban'?'حذف مبدئي · أسبوع للاعتراض':kinds[next])+'</option>':'';
   fields='<label>الإجراء<select name="kind" required><option value="">اختر</option>'+options+(data.stage12!=='active'?'<option value="lift">إلغاء القرار واستعادة النشاط</option>':'')+'</select></label><label hidden>مدة التعليق بالأيام<select name="days"><option>1</option><option>3</option><option>7</option><option>30</option></select></label>'+reason;
  }
  if(op==='delete'||op==='erase'){
   const final=op==='erase',word=final?'حذف نهائي':'حذف';
   title=final?'حذف الحساب نهائياً':'طلب حذف الحساب';
   fields='<p>سيُحذف الحساب ومنشوراته والطلبات المرتبطة بها وسير التقديم والمحادثات لدى الطرفين. احتفظ بما تحتاجه أولاً. قد تبقى سجلات تدقيق منفصلة ونسخ احتياطية. '+(final?'هذا الإجراء لا يمكن التراجع عنه.':'يمكن إلغاء الطلب حتى تأكيد الحذف بعد مراجعة الإدارة.')+'</p><label>اكتب «'+word+'»<input required name="confirm" pattern="'+word+'" autocomplete="off"></label>'+(final?'<label>كلمة المرور الحالية<input type="password" dir="ltr" autocomplete="current-password" name="password" required></label><div class="captcha"></div>':'');
   submit=title;
  }
  if(op==='cancel'){title='إلغاء الطلب';fields=card(x);submit='تأكيد الإلغاء'}
  if(op==='privacy')fields='<p>حدّد طلبك بدقة. تُراجع طلبات سحب الموافقة من الإدارة، ويمكنك إيقاف الاستخدام والخروج فوراً.</p>'+reason;
  show('<h2>'+title+'</h2><form method="post">'+fields+(['rule','review'].includes(op)?'<p>يظهر ردك للعضو. لا تكشف هوية المبلّغ.</p>':'')+'<button type="submit">'+submit+'</button> '+act('back','رجوع')+'</form>');
  const form=root.querySelector('form');
  if(op==='rule')form.elements.kind.onchange=()=>form.elements.days.parentNode.hidden=form.elements.kind.value!=='suspend';
  form.onsubmit=async ev=>{
   ev.preventDefault();if(busy||!live())return;
   const f=form.elements,info=root.querySelector('[role=alert]');
   if(f.text&&f.text.value.trim().length<5){info.textContent='أدخل خمسة أحرف على الأقل.';return}
   if(['rule','review','erase'].includes(op)&&!confirm('تأكيد تنفيذ الإجراء المحدد؟'))return;
   busy=true;form.querySelector('[type=submit]').disabled=true;
   try{
    if(op==='erase'){await erase(id,f.password.value,form.querySelector('.captcha'),live);return}
    const args={id:id||undefined,text:f.text?.value.trim(),kind:f.kind?.value,days:f.days?.value,decision:f.decision?.value,confirm:f.namedItem('confirm')?.value};
    if(op==='review')args.person=x.person;
    if(op==='rule'){args.last=data.last;args.revision12=data.revision12}
    if(op==='appeal'){args.related=id||null;args.rev=data.rev}
    await call(op==='review'?'decide':op,args);
    if(live()){await refresh();notify('تم حفظ الإجراء')}
   }catch(err){
    if(f.password)f.password.value='';
    if(live())info.textContent=err.status===409?'راجع الطلبات المفتوحة والورديات المؤكدة قبل الحذف.':err.status===429?'بلغت حد الطلبات. حاول لاحقاً.':op==='erase'?'تعذر تأكيد الحذف. تحقق من كلمة المرور وحالة الطلب.':'تعذّر تأكيد الإجراء. أعد فتح السجل وتحقّق من الحالة.';
   }finally{busy=false;form.querySelector('[type=submit]').disabled=false}
  };
 };
}
