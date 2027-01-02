import {draw94,share94} from './community94.js';
import {requests,booked,resetRelief,setRelief,offerInputs,invitePayload,describe,inbox} from './relief87.js';
import {stampOf} from '../shared/time.js';
let search87,reliefSeq=0,changing=false,failed87=false;
import { fields,readTerms,problem,summary,labels,defaults } from '../shared/terms86.js';
import { byId, button, esc, chip } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { notify } from '../core/overlay.js';
import { api, publicCall, version } from './session.js';
import { store } from './store.js';
import { rank } from './rank84.js';
import { content } from '../shared/content.js';
import { go } from './shell.js';
import { openPeer } from './chat.js';
import { needPosts, findPost } from './posts.js';
import { jobButtons, syncJobs, redrawJobs } from './jobs.js';


let data, guest, serial=0, pane='', candidates=[], guestKind='all', lastNotice='', error=false;
const days=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const types={all:'الكل',job:'وظائف',shift:'ورديات'};
const ctl=(title,act,arg='',primary=false)=>button(title,act,{arg,cls:primary?'mini':'mini alt'});
const options=(list,v)=>Object.entries(list).map(([k,label])=>`<option value="${k}" ${String(v)===k?'selected':''}>${label}</option>`).join('');
const rpc=(op,payload={})=>api('/rest/v1/rpc/elixir_match86','POST',{op,payload});
const rpc87=(op,payload={})=>api('/rest/v1/rpc/elixir_relief87','POST',{op,payload});
const expiry=x=>x.closing?'آخر موعد معلن · '+esc(x.closing):x.internal?'فرصة عضو':'تحقق من استمرار التقديم لدى المعلن';
export function resetMatches(){
  resetRelief();reliefSeq++;changing=failed87=false;search87=null;hideGaps=false;
  saving=false; serial++; guest=data=null; pane=lastNotice=''; candidates=[]; error=false;
  byId('matchAlert').innerHTML=''; byId('guestIntro').innerHTML='';
}
export function filterGuest(){
  const root=byId('publicOffers');
  if(!root || !guest) return;
  const term=byId('search').value.trim().toLowerCase();
  const focus=new URLSearchParams(location.hash.slice(1)).get('item');
  const list=guest.filter(x=>(guestKind==='all'||x.kind===guestKind)&&[x.title,x.area].join(' ').toLowerCase().includes(term)).sort((a,b)=>Number(b.id===focus)-Number(a.id===focus));
  if(focus){
   const x=guest.find(r=>r.id===focus);
   root.innerHTML=`<section class="card"><h2>${x?esc(x.title):'المعاينة غير متاحة'}</h2>${x?chip(x.kind==='shift'?'وردية':'وظيفة')+' '+esc(x.area)+'<p>نهاية العرض '+esc(x.expires)+'</p>'+share94(x.id,false):''}${ctl('الدخول للتفاصيل','guestItem',focus)}<a href="#">كل الفرص</a></section>`;
   return;
  }
  root.innerHTML=`<section class="card mx"><h2>فرص عامة · ${list.length}</h2><p>ابحث باسم المنطقة أو الوظيفة. سجّل الدخول للتفاصيل والتقديم والحفظ.</p>
   <div class="row">${Object.entries(types).map(([k,v])=>ctl(v,'guestKind',k,k===guestKind)).join('')}${ctl('تحديث','guestReload')}</div>
 ${list.map(x=>`<article>${chip(x.kind==='shift'?'وردية':'وظيفة')} ${esc(x.area)}<h3>${esc(x.title)}</h3><small>${expiry(x)} · نهاية العرض ${esc(x.expires)}</small><div>${ctl('الدخول للتفاصيل','guestItem',x.id)}${share94(x.id,false)}</div></article>`).join('')||'<p>لا توجد نتائج مطابقة حالياً.</p>'}</section>`;
}
async function preview(){
  const root=byId('publicOffers');
  if(!root) return;
  if(guest) return filterGuest();
  root.textContent='جارٍ تحميل الفرص…';
  try{
    const rows=await publicCall('/rest/v1/rpc/elixir_preview84','POST',{});
    if(!root.isConnected || store.member) return;
    guest=rows; filterGuest();
  }catch{root.innerHTML='تعذر تحميل الفرص. '+ctl('إعادة المحاولة','guestReload');}
}
export const matchPanel=()=>`<section class="card mx" id="mx"><div class="row">${ctl('مناسب لك','mxTab','list',true)}${ctl('تفضيلاتي وتفرغي','mxTab','edit')}${ctl('أحتاج بديلاً','mxTab','find')}${ctl('دعوات البديل','mxTab','relief')}</div><div id="mxBody"></div></section>`;
export function mountMatches(){
  if(!store.member){
    byId('guestIntro').innerHTML=byId('publicOffers')?ctl('تصفّح الفرص دون تسجيل','jumpOffers','',true):'';
    preview();return;
  }
  if(!data) refreshMatches();
  else paint();
}
const ranked=()=>data?rank({...data,busy:[...(data.busy||[]),...booked().filter(r=>!r.outgoing).map(r=>[r.starts,r.ends].map(t=>stampOf(t).replace(' ','T')+':00'))]},store.data.profile):[];
function unread(){
  if(!data?.prefs?.alerts) return [];
  return ranked().filter(x=>(x.exact || (data.prefs.partial && !x.gaps.length && x.why.length))&&!data.seen?.includes(x.id));
}
function alertBar(){
  const list=unread();
  byId('matchAlert').innerHTML=list.length?ctl('فرص مناسبة غير مقروءة · '+list.length,'mxTab','new',true):'';
  const fresh=requests.filter(x=>x.unread);
  if(fresh.length)byId('matchAlert').innerHTML+=ctl((fresh.some(x=>x.urgent&&x.state==='pending')?'دعوة طارئة':'تحديثات البديل')+' · '+fresh.length,'mxTab','relief',true);
  const key=list.map(x=>x.id).sort().join();
  if(key && key!==lastNotice && lastNotice!=='' && list.some(x=>!lastNotice.split(',').includes(x.id))) notify('لديك فرص جديدة ضمن تفضيلاتك');
  draw94();
  lastNotice=key||'-';
}
let saving=false;
export async function refreshMatches(op='load',payload={}){
  if(!store.member || saving) return;
  const seq=++serial;
  saving=op!=='load';
  if(!changing)update87('list');
  try{
    const state=await rpc(op,payload);
    if(seq!==serial) return;
    data=state;error=false;
    if(op==='save'){ pane='list';notify('حُفظ التفرغ والتفضيلات في حسابك'); }
    alertBar();
    if(op!=='load'||!byId('mxForm')&&!byId('mxFind')) paint();
  }catch{
    if(seq!==serial)return;
    error=true;
    if(op==='load'&&!byId('mxForm')&&!byId('mxFind')) paint();
    else notify('تعذّر تحديث التفضيلات. راجع الاتصال وأعد المحاولة.');
  }finally{if(seq===serial)saving=false;}
}
const times=(w={})=>`<div class="mxTime"><label>اليوم<select name="wd">${options(days,w.day??0)}</select></label>
<label>من<input type="time" required value="${esc(w.start||'16:00')}"></label><label>إلى<input type="time" required value="${esc(w.end||'21:00')}"></label>${ctl('حذف','mxRemove')}</div>`;
function editor(){
 const p=data.prefs||{},profile=store.data.profile;
 return `<form id="mxForm"><h3>تفضيلاتي المهنية</h3>
 <label>نوع الفرصة<select id="mxKind">${options(types,p.kind||'all')}</select></label>
 <label>مناطق العمل · افصل بفاصلة<input id="mxAreas" maxlength="220" placeholder="المزة، كفرسوسة" value="${esc(p.areas??profile.city)}"></label>
 <label>مجال أو كلمات مطلوبة · يكفي تطابق إحداها<input id="mxTerms" maxlength="220" placeholder="صيدلية، إنتاج، مستودع" value="${esc(p.terms)}"></label>
 ${fields("mc",p.criteria,"pref")}
 <h3>تفرغي الأسبوعي · بتوقيت دمشق</h3><p>أضف فترة لكل يوم متاح، ويمكن إضافة أكثر من فترة في اليوم نفسه. اترك الجدول فارغاً لإلغاء شرط الوقت.</p>
 <div id="mxHours">${(p.hours||[]).map(times).join('')}</div>${ctl('+ إضافة فترة','mxAdd')}
 <label>أيام مستثناة<input id="mxOff" dir="ltr" placeholder="2027-01-03, 2027-01-05" value="${esc((p.off||[]).join(', '))}"></label>
 <label><input id="mxListed" type="checkbox" ${p.listed?'checked':''}> أنا صيدلي/ة وأوافق على الظهور في بحث البدلاء</label>
 <small>يمكن للأعضاء إرسال دعوة بديل مباشرة إليك، ويرون اسمك عند توافق المنطقة والوقت ويمكنهم مراسلتك. إخفاء الملف يمنع ظهورك. لا يُعرض رقمك أو جدولك الكامل.</small>
 <label><input id="mxAlerts" type="checkbox" ${p.alerts?'checked':''}> تنبيه داخل التطبيق عند وجود فرص مناسبة</label>
 <label><input id="mxPartial" type="checkbox" ${p.partial?'checked':''}> شمل المطابقات الجزئية ذات البيانات الناقصة دون تعارض معروف</label>
 <p role="alert" class="error" id="mxError"></p><button>حفظ وتحديث المطابقات</button></form>`;
}
function finder(){
 return `<form id="mxFind"><h3>ابحث عن صيدلي بديل</h3><label>منطقة العمل<input required minlength="2" maxlength="90" id="mxZone" placeholder="المزة"></label>
 <label>التاريخ بتوقيت دمشق · ضمن اليوم نفسه<input type="date" id="mxDay" required min="${data.today}" value="${data.today}"></label>
 <div class="pair"><label>من<input type="time" id="mxFrom" required></label><label>إلى<input type="time" id="mxTo" required></label></div>
 ${offerInputs()}<button>بحث عن المتاحين</button><p class="muted">التفرغ معلن من العضو. تحقق من المؤهل والاتفاق قبل التثبيت.</p><div id="mxResult" role="status"></div></form>`;
}
let hideGaps=false;
function paint(){
 const el=byId('mxBody'); if(!el)return;
 if(pane==='relief'){el.innerHTML=(failed87?'<p role="alert">تعذر التحديث. قد تكون الحالات قديمة.</p>':'')+inbox();return;}
 if(error){el.innerHTML='تعذر التحديث. '+ctl('إعادة المحاولة','mxRetry');return;}
 if(!data){el.textContent='جارٍ جلب الفرص…';return;}
 if(pane==='edit'){el.innerHTML=editor();byId('mxForm').onsubmit=save;return;}
 if(pane==='find'){el.innerHTML=finder();byId('mxFind').onsubmit=find;return;}
 const list=pane==='new'?unread():ranked().filter(x=>!hideGaps||!x.gaps.length);
 if(!pane){
 const best=store.tab==='feed'&&data.prefs?list.filter(x=>x.exact&&x.score!=null).slice(0,3):[];
 el.innerHTML=`<p>${data.prefs?'نتائج حسب تفضيلاتك · '+list.length:'حدّد مناطقك وتفرغك لتصلك الفرص المناسبة.'}</p>${best.length?'<div class="row">'+best.map(x=>button(esc(x.title.slice(0,45))+' · '+x.score+'٪','hub94',{arg:'offer',extra:x.id})).join('')+'</div>':''}`;return;}
 el.innerHTML=`<div class="row"><h3>${pane==='new'?'تنبيهاتي':'مناسب لك'} · ${list.length}</h3>${pane==='new'&&list.length?ctl('تحديد الكل كمقروء','mxRead'):''}${ctl('تحديث','mxRetry')}${ctl('طيّ','mxTab')}</div>
 ${!data.prefs?'<p>ترتيب أولي حسب ملفك. اضبط تفضيلاتك لتخصيصه.</p>':''}
 ${pane==='new'?'':ctl(hideGaps?'عرض الفرص ذات التعارض':'إخفاء الفرص ذات التعارض','mxGaps')}
 <details><summary>كيف تُحسب النسبة؟</summary><p>${Object.entries(data.weights||defaults).map(([k,v])=>labels[k]+' '+Number(v)+'٪').join(' · ')}</p>
 <p>نقسم أوزان الشروط المتحققة على مجموع أوزان المعايير المستخدمة. البيانات المجهولة لا تضيف نقاطاً. نوع الفرصة ونمط العمل والكلمات شروط تصفية. عند عدم اختيار مجال، قد تُحتسب الكلمات أو مهارة مطابقة بدلاً منه. النسبة لا تتنبأ بالقبول.</p></details>
 ${list.map(x=>`<article>${chip(x.kind==='shift'?'وردية':'وظيفة')} ${esc(x.area)}<h3>${esc(x.title)}</h3>
 ${x.starts?'<bdi>'+esc(x.starts.slice(0,16).replace('T',' ')+' – '+x.ends.slice(11,16))+'</bdi>':''}
 <p>${esc(summary(x.terms))}</p>
 <strong>${x.score==null?'لا تكفي البيانات لحساب النسبة':'التوافق المؤكد '+x.score+'٪'}</strong>
 ${x.why.length?'<p>يتوافق مع '+esc(x.why.join('، '))+'</p>':''}
 ${x.gaps.length?'<p class="error">'+esc(x.gaps.join('، '))+'</p>':''}
 ${x.unknown.length?'<p>بحاجة لتأكيد · '+esc(x.unknown.join('، '))+'</p>':''}
 <small>${expiry(x)}</small><div>${ctl('عرض التفاصيل','mxOpen',x.id)}</div><div id="detail-${esc(x.id)}"></div></article>`).join('')||'<p>لا توجد فرص بهذه الشروط الآن.</p>'}`;
}
async function save(e){
 e.preventDefault();
 const hours=Array.from(byId('mxHours').children,row=>({day:row.querySelector('select').value,start:row.querySelectorAll('input')[0].value,end:row.querySelectorAll('input')[1].value}));
 const off=byId('mxOff').value.split(/[,،\s]+/).filter(Boolean);
 const p={criteria:readTerms("mc"),hours,off,kind:byId('mxKind').value,areas:byId('mxAreas').value.trim(),terms:byId('mxTerms').value.trim(),listed:byId('mxListed').checked,alerts:byId('mxAlerts').checked,partial:byId('mxPartial').checked};
 let msg=problem(p.criteria)||'';
 if(hours.some(w=>w.start>=w.end))msg='اختر وقت نهاية بعد البداية ضمن اليوم نفسه.';
 else if(off.length>60||off.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||isNaN(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))msg='راجع التواريخ المستثناة بصيغة YYYY-MM-DD.';
 else if(p.listed && store.data.profile.privacy==='private')msg='ملفك خاص. غيّر ظهوره من الإعدادات أولاً أو ألغِ الظهور في بحث البدلاء.';
 else if(p.listed && (p.areas.length<2||!hours.length))msg='للظهور في بحث البدلاء أضف منطقة وفترة واحدة على الأقل.';
 byId('mxError').textContent=msg;
 if(!msg) await refreshMatches('save',p);
}
async function find(e){
 e.preventDefault();
 const out=byId('mxResult'),submit=e.submitter;
 const payload={date:byId('mxDay').value,area:byId('mxZone').value.trim(),start:byId('mxFrom').value,end:byId('mxTo').value};
 if(payload.end<=payload.start)return void(out.textContent='وقت النهاية يجب أن يكون بعد البداية.');
 out.textContent='جارٍ البحث…';submit.disabled=true;
 try{
   const rows=await rpc87('find',payload); if(!out.isConnected)return;
   search87=payload;
   candidates=rows;
   out.innerHTML=rows.length?'<p>الأولوية لتطابق المنطقة بدقة ثم تفضيل الورديات. يُعرض الأجر على المدعو ليقرر.</p>'+rows.map(r=>`<article class="row"><b>${esc(r.name)}</b>${ctl('إرسال دعوة','reliefAct',r.id,true)}${ctl('مراسلة','mxChat',r.id)}</article>`).join(''):'<p>لا يوجد بديل متاح بهذه الشروط. جرّب اسم الحي وحده أو غيّر الموعد. يظهر فقط من فعّل الظهور في بحث البدلاء وحدّد تفرغه.</p>'+ctl('ضبط تفرغي كبديل','mxTab','edit');
 }catch{out.textContent='تعذر البحث. اختر موعداً مستقبلياً خلال 180 يوماً وتأكد من الاتصال.';}
 finally{submit.disabled=false;}
}
export const refreshRelief=()=>{if(store.member&&!changing)return update87('list');};
async function update87(op,payload={}){
 const seq=++reliefSeq;
 changing=op!=='list';
 try{
  const rows=await rpc87(op,payload);
  if(seq!==reliefSeq)return;
  const previous=JSON.stringify(requests);
  setRelief(rows);failed87=false;
  if(op==='invite'){pane='relief';notify('أُرسلت الدعوة إلى صندوق البديل');}
  else if(op!=='list'&&op!=='seen')notify('تم تحديث حالة الوردية');
  alertBar();
  if(pane==='relief'||data&&['list','new'].includes(pane))paint();
  if(previous!==JSON.stringify(rows))redrawJobs();
 }catch(ex){
  if(seq!==reliefSeq)return;
  failed87=true;
  if(pane==='relief')paint();
  if(op!=='list')notify(ex.reason==='EX097' ? 'هذا الإجراء موقوف لحسابك. يمكنك مراسلة الإدارة للمراجعة.' : ex.status===409?'تحقق من التفرغ والدعوات المتداخلة وحالة الموعد.':ex.status===429?'بلغت حد الدعوات خلال ساعة.':'تعذّر تأكيد العملية. حدّث الدعوات قبل المحاولة مجدداً.');
 }finally{if(seq===reliefSeq)changing=false;}
}
function reliefAct({arg,extra}){
 if(changing)return;
 if(extra==='list')return update87('list');
 if(extra==='seen')return update87('seen',{ids:requests.filter(r=>r.unread).slice(0,90).map(r=>r.id+r.state)});
 if(!extra){
  const c=candidates.find(r=>r.id===arg),q=search87;
  if(!c||!q||q.date!==byId('mxDay').value||q.area!==byId('mxZone').value.trim()||q.start!==byId('mxFrom').value||q.end!==byId('mxTo').value)return notify('تغيّرت الشروط. أعد البحث أولاً.');
  const payload=invitePayload(arg,q);
  if(!payload)return notify('أدخل اسم الصيدلية والعنوان وأجراً موجباً للوردية.');
  if(confirm(describe(payload,c.name)))update87('invite',payload);
  return;
 }
 const r=requests.find(x=>x.id===arg);if(!r)return;
 if(extra==='chat')return openPeer(r.peer,r.name);
 const question={accept:'تثبيت الوردية ورفض أي دعوات متداخلة تلقائياً؟',decline:'رفض هذه الدعوة؟',cancel:'إلغاء هذا الموعد وإبلاغ الطرف الآخر؟'};
 if(question[extra]&&confirm(r.name+' · '+stampOf(r.starts)+' · '+question[extra]))update87(extra,{id:r.id});
}
actions('click',{
 reliefAct,
 guestKind:({arg})=>{guestKind=arg;filterGuest();},
 guestReload:()=>{guest=null;preview();},
 jumpOffers:()=>byId('publicOffers')?.scrollIntoView({block:'center'}),
 guestItem:({arg})=>{history.replaceState(null,'','#item='+arg);byId('mail').focus();},
 mxTab:({arg})=>{pane=arg;if(arg==='relief'&&!changing)update87('list');if(!byId('mx'))go('jobs');else paint();byId('mx')?.scrollIntoView({block:'nearest'});},
 mxAdd:()=>{if(byId('mxHours').children.length<28)byId('mxHours').insertAdjacentHTML('beforeend',times());else notify('الحد 28 فترة أسبوعياً');},
 mxRemove:({node})=>node.closest('.mxTime').remove(),
 mxChat:({arg})=>{const c=candidates.find(r=>r.id===arg);if(c)openPeer(c.id,c.name);},
 mxGaps:()=>{hideGaps=!hideGaps;paint();},
 mxRead:()=>refreshMatches('read',{ids:unread().map(x=>x.id)}),
 mxRetry:()=>refreshMatches(),
 mxOpen:async({arg})=>{
   const x=data.offers.find(r=>r.id===arg);if(!x)return;
   if(!x.internal){content.focus(arg);go('discover');return;}
   const dest=byId('detail-'+arg);
   await Promise.all([needPosts([arg]),syncJobs({force:true})]);
   if(dest.isConnected)dest.innerHTML=findPost(arg)?`<p class="post-body">${esc(x.body)}</p>${jobButtons(arg)}`:'تعذر تحميل التفاصيل.';
 }
});


export const matchState=()=>({all:ranked(),fresh:unread(),error:error||failed87});
export function readRelief(id){
 if(!changing)return update87('seen',{ids:requests.filter(x=>x.unread&&(!id||x.id===id)).slice(0,90).map(x=>x.id+x.state)});
}
