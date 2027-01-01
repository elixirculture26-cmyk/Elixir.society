import {refreshWatch,clearWatch} from './supervisor11.js?v=112b';
import {showRights} from '../shared/rights10.js';
import {permissions97} from './permissions97.js';
import {credentials94} from './credentials94.js';
import { configureMatch } from './matching86.js';
import './main.js';
import { byId as $, esc as e, chip } from '../core/dom.js';
import { openModal,closeModal,notify } from '../core/overlay.js';
import { stampOf,dayOf } from '../shared/time.js';
import { routeOf } from '../shared/routes.js';
import { onEnter,onLeave,api,epoch,signedIn,report } from './session.js';
import { loadQueue } from './queue.js';
import { cases } from '../shared/service.js';

let db, rows=[], active=0, seq=0, limit=15, filter={}, historyFilter='', period=30;
const live={pending:'بانتظار النشر',published:'منشور',expired:'منتهي',archived:'مؤرشف',rejected:'مرفوض',private:'مسودة داخلية'};
const status={draft:'مسودة',pending:'قيد المراجعة',approved:'معتمد',deferred:'مؤجل',rejected:'مرفوض'};
const kinds={job:'فرص عمل',shift:'ورديات',investment:'استثمار',science:'محتوى علمي',discussion:'نقاش',experience:'تجربة مهنية',org:'مؤسسات',research:'أبحاث',course:'دورات',news:'أخبار'};
const origins={draft:'مسودات الفريق',external:'مصادر خارجية',member:'منشورات الأعضاء'};
const areas=['دمشق','ريف دمشق','حلب','حمص','حماة','اللاذقية','طرطوس','درعا','السويداء','القنيطرة','إدلب','الرقة','دير الزور','الحسكة'];
const rpc=(op='read',data={})=>api('/rest/v1/rpc/elixir_desk85','POST',{op,data});
const btn=(label,a,k='',main=false)=>`<button type="button" class="mini ${main?'':'alt'}" data-act="${a}" data-key="${e(k)}">${e(label)}</button>`;
const opts=(obj,value)=>Object.entries(obj).map(([v,t])=>`<option value="${e(v)}" ${value===v?'selected':''}>${e(t)}</option>`).join('');
const kind=x=>kinds[x.kind]||routeOf(x.kind).kind||'أخرى';
const activeDue=x=>x.stage==='deferred'&&x.due<=db.today;
const group=x=>/ريف دمشق/.test(x.area)?'ريف دمشق':areas.find(a=>x.area?.includes(a))||'أخرى';
const link=url=>/^https:\/\/[a-z0-9.-]+\.[a-z]+(\/|$)/i.test(url||'')?`<a href="${e(url)}" target="_blank" rel="noopener noreferrer">المصدر الأصلي ↗</a>`:'';
const time=t=>t?stampOf(t):'—';
const decision=x=>x==='accepted'?'مقبول':x==='dismissed'?'مرفوض':'قيد المراجعة';
const titleOf=id=>rows.find(x=>x.ref===id)?.title||db.people.find(x=>x.id===id)?.name||'مادة سابقة';
const card=(title,body)=>`<section class="card"><h3>${e(title)}</h3>${body}</section>`;
function normalize(){
 const latest=new Map();
 for(const ev of db.events) if(!latest.has(ev.ref))latest.set(ev.ref,ev);
 const drafts=[...latest.values()].filter(x=>x.origin==='draft').map(x=>({...x.draft,ref:x.ref,origin:'draft',state:'private',at:x.logged}));
 rows=[...db.external.map(x=>({...x,origin:'external'})),...db.members.map(x=>({...x,origin:'member'})),...drafts].map(x=>{
  const last=latest.get(x.ref);
  return {...x,stage:last?.state||({published:'approved',rejected:'rejected'}[x.state]||'pending'),last,due:last?.due,rev:last?.rev||0};
 });
 rows.sort((a,b)=>Number(activeDue(b))-Number(activeDue(a))||Number(b.state==='pending')-Number(a.state==='pending')||Number(/دمشق/.test(b.area))-Number(/دمشق/.test(a.area))||b.at.localeCompare(a.at));
}
function navigate(i){
 active=i;
 if(i===8||i===0)refreshWatch();
 document.querySelectorAll('#deskNav button').forEach((b,j)=>{
  b.setAttribute('aria-current',String(i===j));$('tab'+j).hidden=i!==j;
  if(i===j)$('page85').textContent=b.lastChild.textContent;
 });
 if([3,4,5].includes(i))$('tab'+i).querySelector('details').open=true;
 if(db)render();
}
function render(){
 if(active===0){
 const counters=[
 ['بانتظار قرار النشر',rows.filter(x=>x.state==='pending').length,'pending'],
 ['منشور وساري العرض',rows.filter(x=>x.state==='published').length,'published'],
 ['حان موعد متابعتها',rows.filter(activeDue).length,'due'],
 ['حسابات نشطة',db.people.filter(p=>p.active).length,'1'],
 ['مصادر مفعّلة',db.sources,'3'],['بلاغات وطلبات مفتوحة',db.cases.filter(c=>c.state==='open').length,'4'],
 ['رسائل دعم غير مقروءة',db.unread,'5'],['منتهي أو مؤرشف',rows.filter(x=>['archived','expired'].includes(x.state)).length,'6']];
 $('kpis').innerHTML='<div class="metrics85">'+counters.map(([label,count,key])=>`<button type="button" data-act="metric" data-key="${key}">${label}<b>${count}</b></button>`).join('')+'</div>'+card('أولوية اليوم',rows.filter(x=>activeDue(x)||x.state==='pending'&&x.stage==='pending').slice(0,5).map(line).join('')||'لا توجد مراجعات عاجلة.')+card('اختصارات',`<div class="row">${btn('مسودة جديدة','draft','',true)}${btn('مركز المراجعة','metric','2')}${btn('تقرير النشاط','metric','7')}</div>`);
 }
 if(active===1){
 $('roles').innerHTML=card('صلاحيات الحسابات',`<p>اختر «تعديل الصلاحيات» لتحديد الخدمات المتاحة لكل عضو. تُطبّق التغييرات بعد الحفظ ولا تمنح دخولاً إلى الإدارة.</p>${btn("طلبات التحقق","credentials")} ${btn("الاعتراضات والخصوصية والحذف","queue10")}<label>بحث في الحسابات<input id="roleQ" type="search"></label><div id="roleList"></div>`);
 $('roleQ').oninput=roleList;roleList();
 }
 if(active===2){filters();list();}
 if(active===6)archive();
 if(active===7)stats();
}
function roleList(){
 $('roleList').innerHTML=db.people.filter(u=>u.name.includes($('roleQ').value.trim())||u.id.startsWith($('roleQ').value.trim().toLowerCase())).map(u=>`<div class="line85"><div>${e(u.name)} · ${u.active?'نشط':'غير نشط'}<br><small>${e(u.id.slice(0,8))}</small></div>${chip(u.admin?'مدير':'عضو')}${btn('التوثيق والمؤسسون','credentials',u.id)}${u.admin?'':btn('تعديل الصلاحيات','role',u.id,true)+btn('القرارات والعقوبات','rule10',u.id)}</div>`).join('')||'لا توجد نتائج.';
}
function line(x){
 return `<div class="line85"><div><b>${e(x.title)}</b><br><small>${e(kind(x))} · ${e(x.area||origins[x.origin])} ${x.due?' · '+e(x.due):''}</small></div>${chip(status[x.stage],activeDue(x)?'late':'')}${btn('مراجعة','edit',x.ref)}</div>`;
}
function filters(){
 const select=(key,label,values)=>`<label>${label}<select name="${key}">${opts({'':'الكل',...values},filter[key])}</select></label>`;
 $('deskFilter').innerHTML=card('قائمة المراجعة الموحّدة',`<div class="row">${btn('＋ مسودة جديدة','draft','',true)}${btn('المتابعة المستحقة','metric','due')}${btn('مسح التصفية','metric','2')}${btn('أدوات النشر','tools')}${btn('أوزان المطابقة','weights')}</div>
 <p class="muted">قرار المراجعة داخلي. يبقى النشر الفعلي يدوياً في أدوات النشر.</p>
 <label>البحث في العنوان والملخص والمصدر والملاحظات<input name="q" type="search" value="${e(filter.q)}"></label>
 <div class="filter85">${select('origin','المصدر',origins)}${select('stage','المراجعة',{...status,due:'حان موعد المتابعة'})}${select('state','حالة النشر',live)}
 ${select('kind','التصنيف',Object.fromEntries([...new Set(rows.map(kind))].sort().map(v=>[v,v])))}${select('area','المحافظة',Object.fromEntries([...areas,'أخرى'].map(v=>[v,v])))}</div>`);
 $('deskFilter').oninput=({target:t})=>{if(t.name){filter[t.name]=t.value;limit=15;list();}};
}
function list(){
 const found=rows.filter(x=>Object.entries(filter).every(([k,v])=>!v||(k==='q'?[x.title,x.summary,x.url,x.area,x.source,x.last?.note,x.last?.reason].join(' ').toLowerCase().includes(v.toLowerCase().trim()):k==='area'?group(x)===v:k==='kind'?kind(x)===v:k==='stage'&&v==='due'?activeDue(x):x[k]===v)));
 $('reviewCards').innerHTML=`<p role="status">${found.length} نتيجة · دمشق وريفها أولاً ضمن الأولوية نفسها</p>`+found.slice(0,limit).map(x=>`<article class="card">
 <div class="between"><small>${e(origins[x.origin])} · ${e(kind(x))} · ${e(x.area||'غير محدد')}</small>${chip(live[x.state]||x.state)}</div>
 <h3>${e(x.title)}</h3><div class="copy85">${e(x.summary?.slice(0,230))}${x.summary?.length>230?'…':''}</div>
 <p>${link(x.url)} ${e(x.source)} <small>${x.until?' · نهاية العرض '+e(x.until):''}</small></p>
 <div class="row">${chip('المراجعة · '+status[x.stage],activeDue(x)?'late':'')}${e(x.due)}${btn('مراجعة وتاريخ القرارات','edit',x.ref,true)}${x.origin==='external'&&['pending','published'].includes(x.state)&&['job','shift'].includes(x.kind)?btn('شروط المطابقة','conditions',x.ref):''}${btn(x.origin==='draft'?'نقل لأداة الإدخال':'فتح أدوات النشر','tools',x.ref)}</div></article>`).join('')+(found.length>limit?btn('عرض المزيد','more'):'');
}
function editor(x){
 const role=x.origin==='role',draft=x.origin==='draft',last=x.last||{};
 const formField=(label,key,max,value,required=false)=>`<label>${label}<input name="${key}" maxlength="${max}" value="${e(value)}" ${required?'required':''}></label>`;
 const trail=db.events.filter(z=>z.ref===x.ref);
 openModal(`<form id="deskEditor"><h2>${draft?'مسودة الفريق':e(x.title)}</h2>
 ${draft?formField('العنوان','title',145,x.title,true)+`<div class="pair"><label>التصنيف<select name="kind">${opts(kinds,x.kind)}</select></label>${formField('المحافظة والمنطقة','area',90,x.area,true)}</div>
 <label>الملخص<textarea required minlength="8" maxlength="800" name="summary" rows="5">${e(x.summary)}</textarea></label>
 ${formField('اسم المصدر','source',100,x.source,true)}${formField('رابط الأصل HTTPS','url',1600,x.url,true)}<small id="dupe85"></small>`:
 `<p class="copy85">${e(x.summary)}</p>${link(x.url)}`}
 <p class="notice warning">${role?'هذه توصية فقط. لا تمنح أي وصول للحساب.':'التقييم داخلي، وحفظه لا ينشر أو يسحب المحتوى.'}</p>
 <div class="pair"><label>حالة المراجعة<select name="state">${opts(status,x.stage)}</select></label>
 <label id="due85">موعد المتابعة<input type="date" name="due" min="${db.today}" value="${e(x.due)}"></label></div>
 ${formField('سبب الرفض أو التأجيل','reason',500,last.reason)}
 <label>${role?'الصلاحية المقترحة ومبرراتها':'ملاحظة جديدة'}<textarea name="note" maxlength="1000" ${role?'required minlength="3"':''}></textarea></label>
 <p role="alert" class="error" id="err85"></p><div class="row"><button type="submit">حفظ المراجعة</button>${btn('إلغاء','close')}</div>
 <h3>سجل المراجعة</h3><div class="history85">${trail.map(historyLine).join('')||'لا توجد قرارات سابقة في هذا المركز.'}</div></form>`);
 const f=$('deskEditor'),field=k=>f.elements.namedItem(k);
 function check(){
  const s=field('state').value;
  $('due85').hidden=s!=='deferred';field('due').required=s==='deferred';field('due').disabled=s!=='deferred';
  field('reason').required=['deferred','rejected'].includes(s);
  if(draft)$('dupe85').textContent=field('url').value&&rows.some(z=>z.ref!==x.ref&&z.url===field('url').value.trim())?'سبق تسجيل هذا الرابط. راجع التكرار.':'';
 }
 check();f.oninput=check;
 f.onsubmit=async ev=>{
  ev.preventDefault();
  const v=Object.fromEntries([...new FormData(f)].map(([k,val])=>[k,val.trim()]));
  const {state,reason,note,due,...body}=v;
  const err=$('err85');
  if(['rejected','deferred'].includes(state)&&reason.length<3)return void(err.textContent='أدخل سبباً من ثلاثة أحرف على الأقل.');
  if(draft&&(!link(body.url)||body.title.length<4||body.summary.length<8||!body.source||!body.area))return void(err.textContent='راجع العنوان والملخص والمصدر والمنطقة والرابط.');
  if(state==='approved'&&!confirm('تأكيد الاعتماد الداخلي دون نشر؟'))return;
  ev.submitter.disabled=true;
  const session=epoch;
  try{
   await rpc('record',{origin:x.origin,ref:x.ref,rev:x.rev||0,state,reason,note,due,draft:draft?body:null});
   if(session!==epoch)return;
   if(f.isConnected)closeModal({force:true});
   notify('حُفظ القرار الداخلي');await refresh();
  }catch(ex){
   if(ex.status===401)report(ex);
   err.textContent=ex.status===409?'عُدّل السجل في جلسة أخرى. حدّث القائمة قبل إعادة المراجعة.':'تعذّر الحفظ. تحقق من الحقول والاتصال والصلاحية.';
  }finally{ev.submitter.disabled=false;}
 };
}
function historyLine(z){
 return `<p><b>${e(status[z.state])}</b> · ${time(z.logged)} · ${e(db.people.find(p=>p.id===z.author)?.name||'الإدارة')}<br>${e([z.reason,z.note,z.due].filter(Boolean).join(' · '))}</p>`;
}
function archive(){
 $('archive85').innerHTML=card('المنشورات المؤرشفة والمنتهية',rows.filter(x=>['archived','expired','rejected'].includes(x.state)).map(line).join('')||'لا توجد مواد.')+
 card('تنبيهات الاحتفاظ',db.alerts.map(x=>`<p>${e(x.title)} · أقرب موعد للمراجعة ${e(x.earliest)}</p>`).join('')||'لا توجد تنبيهات معلّقة. لا يتم الحذف من هذه الصفحة.')+
 card('سجل القرارات',`<label>بحث في القرارات والملاحظات<input type="search" id="historyQ" value="${e(historyFilter)}"></label><div id="historyList"></div>`);
 $('historyQ').oninput=ev=>{historyFilter=ev.target.value;historyList();};historyList();
}
function historyList(){
 const entries=db.events.map(z=>({at:z.logged,html:`<b>${e(titleOf(z.ref))}</b>${historyLine(z)}`}))
 .concat(db.cases.filter(c=>c.decided).map(c=>({at:c.decided,html:`${c.verb==='claim'?'ملكية':'بلاغ'} · ${e(titleOf(c.ref))} · ${decision(c.state)} · ${time(c.decided)}`})))
 .sort((a,b)=>b.at.localeCompare(a.at));
 $('historyList').innerHTML='<p class="muted">يشمل قرارات المركز منذ بدء استخدامه ونتائج البلاغات وطلبات الملكية المسجلة.</p>'+ (entries.filter(x=>x.html.toLowerCase().includes(historyFilter.trim().toLowerCase())).map(x=>'<div class="history85">'+x.html+'</div>').join('')||'لا توجد قرارات مطابقة.');
}
function reportData(){
 const from=dayOf(Date.parse(db.today+'T12:00Z')-(period-1)*86400000);
 const during=t=>!period||dayOf(t)>=from;
 const set=rows.filter(x=>during(x.at));
 return [['المواد حسب تاريخ الإدخال',set.length],...Object.entries(live).map(([k,t])=>[t,set.filter(x=>x.state===k).length]),['حسابات انضمت',db.people.filter(x=>during(x.joined)).length],['قرارات المراجعة',db.events.filter(x=>during(x.logged)).length],['بلاغات وطلبات ملكية واردة',db.cases.filter(x=>during(x.at)).length],...[...new Set(set.map(kind))].map(k=>['قسم · '+k,set.filter(x=>kind(x)===k).length])];
}
function stats(){
 const report=reportData();
 $('stats85').innerHTML=card('تقرير النشاط',`<div class="row"><label>الفترة بتوقيت دمشق<select id="period85">${opts({1:'اليوم',7:'آخر 7 أيام',30:'آخر 30 يوماً',0:'كل الوقت'},String(period))}</select></label>${btn('تنزيل CSV','csv')}</div>
 <small>حالات النشر الحالية للمواد المدخلة ضمن الفترة. مسودات الفريق بتاريخ آخر تعديل.</small>${report.map(([label,count])=>`<div class="line85"><span>${e(label)}</span><b>${count}</b></div>${label.startsWith('قسم')?`<progress max="${Math.max(1,report[0][1])}" value="${count}"></progress>`:''}`).join('')}`);
 $('period85').onchange=ev=>{period=Number(ev.target.value);stats();};
}
function liveTools(x){
 if(x?.origin==='draft'&&!['job','shift','investment','science','course','org','news','research'].includes(x.kind))return notify('النقاش والتجربة المهنية من فئات الأعضاء. تبقى المسودة في المركز.');
 const tool=$('liveTools');tool.open=true;
 $(x?.origin==='member'?'membersButton':'sourcesButton').click();
 if(x?.origin==='draft'){
  const f=$('manualForm');
  if(f.elements.namedItem("title").value&&!confirm('استبدال الحقول غير المحفوظة في نموذج الإدخال؟'))return;
  f.reset();f.closest('details').open=true;
  for(const key of ['title','kind','area','summary','url'])f.elements.namedItem(key).value=x[key]||'';
  f.elements.namedItem('date').value='';
  $('manualStatus').textContent='أدخل تاريخ المصدر ثم أضف المادة للمراجعة. النشر يتطلب قراراً منفصلاً.';
 }else if(x){
  const member=x.origin==='member', q=$(member?'queueSearch':'editorQuery');
  if(member){$('sectionFilter').value=$('statusFilter').value='';}
  else document.querySelector('#editorList [data-arg="view"][data-extra="all"]')?.click();
  q.value=x.title.slice(0,55);q.dispatchEvent(new Event('input',{bubbles:true}));
 }
 tool.scrollIntoView();
}
async function refresh(){
 if(!signedIn())return;
 const current=++seq;
 $('updated85').textContent='جارٍ تحديث المؤشرات…';
 try{
  const result=await rpc();
  if(current!==seq)return;
  db=result;normalize();render();
  $('warning85').hidden=true;$('updated85').textContent='آخر تحديث · '+time(db.at)+' · دمشق';
 }catch(err){
  if(current!==seq)return;
  if(err.status===401)return report(err);
  $('updated85').textContent='تعذر التحديث';
  $('warning85').hidden=false;$('warning85').textContent='تعذر جلب بيانات المركز. '+(db?'تظهر آخر قراءة ناجحة. ':'')+'تحقق من الصلاحيات ثم حدّث البيانات.';
 }
}
$('deskNav').onclick=ev=>{const b=ev.target.closest('[data-tab]');if(b)navigate(+b.dataset.tab);};
$('reload85').onclick=()=>{refreshWatch();refresh();loadQueue();cases.start();if(active===3)document.querySelector('[data-click="loadSources"]').click();if(active===5)document.querySelector('[data-click="supportList"]').click();};
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-act]');if(!b||!signedIn()||!db)return;
 const {act:a,key:k}=b.dataset,x=rows.find(r=>r.ref===k);
 if(a==='metric'){
   if(['pending','published','due','2'].includes(k)){filter=k==='2'?{}:k==='due'?{stage:k}:{state:k};limit=15;navigate(2);}
   else navigate(Number(k));
 }
 if(a==='more'){limit+=15;list();}
 if(a==='close')closeModal();
 if(a==='edit'&&x)editor(x);
 if(a==='draft')editor({origin:'draft',area:'دمشق',stage:'draft'});
 if(a==='credentials')credentials94(db.people,db.people.find(p=>p.id===k));
 if(a==='queue10'||a==='rule10'){
  const v=epoch;
  showRights({api,people:db.people,member:a==='rule10'?db.people.find(p=>p.id===k):null,valid:()=>epoch===v&&signedIn()});
 }
 if(a==='role')permissions97(db.people.find(p=>p.id===k));
 if(a==='weights')configureMatch();
 if(a==='conditions'&&x)configureMatch(x);
 if(a==='tools'){if(active!==2)navigate(2);liveTools(x);}
 if(a==='csv'){
  const csv=[['المؤشر','القيمة','الفترة بالأيام','تاريخ التقرير'],...reportData().map(r=>[...r,period||'الكل',db.today])].map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})), el=document.createElement('a');
  el.href=url;el.download='Elixir-'+db.today+'.csv';el.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
});
$('refreshAll85').onclick=()=>$('reload85').click();
onEnter(()=>{$('deskIntro').hidden=true;navigate(0);refresh();});
onLeave(()=>{clearWatch();
 $('deskIntro').hidden=false; ++seq;db=null;rows=[];filter={};historyFilter='';limit=15;period=30;
 closeModal({force:true});
 for(const id of ['kpis','roles','reviewCards','deskFilter','stats85','archive85'])$(id).replaceChildren();
 $('liveTools').open=false;$('manualForm').reset();
});
