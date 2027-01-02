import {workspace} from './pharmacy114.js';
import {actions} from '../core/actions.js';
import {byId,button,chip,esc} from '../core/dom.js';
import {openModal,closeModal} from '../core/overlay.js';
import {postStatus} from '../shared/routes.js';
import {stampOf} from '../shared/time.js';
import {parsePhone} from '../shared/phone.js';
import {store} from './store.js';
import {api,version} from './session.js';
import {jobState,syncJobs,requestCard} from './jobs.js';
import {matchState,refreshMatches} from './match84.js';
import {requests} from './relief87.js';
import {draw94} from './community94.js';

import {roles,validPaths,choices,bindChoices,selected} from './roles111.js';
const labels=Object.fromEntries(Object.entries(roles).map(([id,a])=>[id,a[1]]));
function pathsFor(user,data){
 const meta=user?.user_metadata||{};
 if(data?.student||meta.elixir_paths111?.includes?.('student'))return ['student'];
 return validPaths(data?.prefs?.paths??meta.elixir_paths111);
}
let epoch=0;
function paintHome(user,data){
 const target=byId('pathHome'),paths=pathsFor(user,data);
 target.innerHTML='<div class="between"><b>لوحاتي المهنية</b>'+button(paths.length?'تخصيص':'حدّد حالتك المهنية','paths12',{arg:'prefs'})+'</div><div class="pathTiles">'+paths.map(id=>button('<b>'+labels[id]+'</b><small>'+roles[id][2]+'</small>','paths12',{arg:id,cls:'tile111'})).join('')+'</div>'+(paths.includes('student')?'':button('فريقي ودعواتي','team114'));
 draw94();
}
export async function homePaths(user){
 const target=byId('pathHome'),ticket=++epoch;
 target.hidden=!user;target.innerHTML='';
 if(!user)return;
 try{
  const state=await rpc('load');
  if(ticket===epoch){user.isStudent111=state.student;paintHome(user,state);}
 }catch{if(ticket===epoch)target.innerHTML=button('تعذّر تحميل لوحاتي · إعادة المحاولة','paths12')}
}
const sectors={all:'كل المجالات',industry:'المعامل الدوائية',university:'التدريس الجامعي',sales:'الدعاية العلمية',management:'الإدارة',other:'مجالات أخرى'};
const btn=(t,arg,extra='',active=false)=>button(t,'pathAction12',{arg,extra,cls:active?'mini':'mini alt'});
const link=(t,action,arg='',extra='')=>button(t,action,{arg,extra});
const options=(list,sel)=>Object.entries(list).map(([v,t])=>'<option value="'+esc(v)+'" '+(sel===v?'selected':'')+'>'+esc(t)+'</option>').join('');
const field=(name,title,max=80,value='',type='text')=>'<label>'+title+'<input required type="'+type+'" name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'"></label>';
const card=(title,body)=>'<article class="card"><h3>'+esc(title)+'</h3>'+body+'</article>';
const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_paths12','POST',{op,args});
function relevant(x,path,sector){
 if(path==='shift')return x.kind==='shift';
 if(x.kind==='shift')return false;
 const text=x.title+' '+x.body,training=x.contract==='internship'||x.terms?.contract==='internship'||/تدريب|متدر[ّ]?ب/.test(x.title);
 if(path==='student')return training;
 if(path==='graduate')return training||String(x.terms?.years)==='0'||/دون خبرة|بدون خبرة|حديث[ي ة]+التخرج/.test(text);
 if(sector==='all')return true;
 const tags={industry:/معمل|مصنع|تصنيع/,university:/تدريس|جامع[ةي]|محاضر/,sales:/مندوب|دعاية علمية/,management:/إدار|مدير|مشتريات|منسق/};
 return sector==='other'?(!['industry','sales'].includes(x.terms?.sector)&&!Object.values(tags).some(r=>r.test(text))):x.terms?.sector===sector||!!tags[sector]?.test(text);
}
async function openPaths({arg:initial='' }={}){
 if(!store.member)return;
 const v=version;
 openModal('<section id="paths12">جارٍ تحميل لوحتي…</section>');
 const root=byId('paths12'),live=()=>version===v&&root.isConnected;
 let data,path=initial,sector='all',branch='',busy=false;
 const branches=()=>Object.fromEntries(data.branches.map(b=>[b.id,b.title+' · '+b.place]));
 function show(body,msg=''){
  const paths=pathsFor(store.member,data);
  if(!paths.includes(path))path=paths[0];
  if(path==='owner'&&!data.branches.some(b=>b.id===branch))branch=data.branches[0]?.id||'';
  root.innerHTML='<div class="between"><h2>لوحتي المهنية</h2>'+link('إغلاق','closeModal')+'</div><div class="row">'+paths.map(p=>btn(labels[p],p,'',p===path)).join('')+btn('تخصيص','prefs')+btn('تحديث','refresh')+'</div><p role="status">'+esc(msg)+'</p>'+(body??(!path?'<p>حدّد حالتك من تخصيص.</p>':path==='owner'?owner():member()));
  const panel=root.querySelector('#branchPanel114');
  if(panel)workspace(panel,data.branches.find(b=>b.id===branch),()=>update());
 }
 function member(){
  const m=matchState(),items=m.all.filter(x=>relevant(x,path,sector)),p=data.prefs||{};
  let top='';
  if(path==='student')top='<p>'+esc(p.university||'أضف جامعتك من تخصيص')+' · السنة '+esc(p.year||'—')+'</p><p>تدريب تحت الإشراف وأنشطة تعليمية. راجع شروط السنة الدراسية لكل فرصة.</p>'+link('المجموعات وطرح سؤال','section','groups')+link('الدورات والفعاليات','section','courses')+link('الأبحاث','section','research');
  if(path==='graduate')top='<p>فرص تدريب أو فرص تشير إلى قبول حديثي التخرج. راجع شروط الإعلان قبل التقديم.</p>'+link('إعداد السيرة وتقييمها','openResume')+link('التحقق المهني','hub94','network');
  if(path==='career')top='<p>'+esc(p.specialty||'أضف اختصاصك من تخصيص')+'</p>'+link('ملف الخبرة','openProfile')+link('السيرة الذاتية','openResume')+'<label>المجال<select id="sector12">'+options(sectors,sector)+'</select></label>';
  if(path==='shift'){
   const shifts=(jobState?.slots||[]).filter(s=>Date.parse(s.ends)>Date.now()&&jobState.requests.some(a=>a.job===s.job&&!a.incoming&&a.confirmed&&a.stage==='accepted'));
   const duties=[...shifts,...requests.filter(a=>!a.outgoing&&a.state==='accepted'&&Date.parse(a.ends)>Date.now())].sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts));
   top=link('تفرّغي','mxTab','edit')+link('المفكرة','jobView','agenda')+link('طلب بديل','mxTab','find')+link('الدعوات','mxTab','relief')+card('مواعيدي المؤكدة · '+duties.length,duties.map(s=>'<p>'+esc(jobState?.requests.find(a=>s.job&&a.job===s.job)?.title||s.location||'بديل')+' · '+stampOf(s.starts)+' ← '+stampOf(s.ends)+'</p>').join('')||'لا توجد مواعيد معروضة');
  }
  return '<h3>'+labels[path]+'</h3>'+top+'<div class="row">'+link('متابعة طلباتي','jobView','sent')+link('المحفوظات','jobView','saved')+link('تفضيلات المطابقة','mxTab','edit')+'</div><h3>ضمن نتائج المطابقة · '+items.length+'</h3>'+(m.error?'<p>تعذّر تحديث بعض البيانات. أعد المحاولة.</p>':'')+(items.map(x=>card(x.title,esc(x.area)+' '+(x.score==null?'':chip(x.score+'٪'))+' '+esc(x.terms?.pay?x.terms.pay+' '+x.terms.currency:'')+'<p>'+esc(x.gaps.join(' · '))+'</p>'+link('عرض التفاصيل','hub94','offer',x.id))).join('')||'<p>لا توجد نتائج ضمن تفضيلاتك الحالية.</p>');
 }
 function owner(){
  const rows=data.jobs.filter(j=>!branch||j.branch===branch).sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts));
  const top='<div class="between"><h3>صيدلياتي · '+data.branches.length+'</h3>'+btn('إضافة صيدلية','branch')+'</div>';
  if(!branch)return top+'<p>أضف صيدليتك أولًا لإنشاء الفريق وتنظيم الدوام دون نشر إعلان.</p>';
  return top+'<label>إدارة الفرع<select id="branch12">'+options(branches(),branch)+'</select></label><section class="rx114" id="branchPanel114"></section><details class="rxAds"><summary>الإعلانات وطلبات التوظيف · '+rows.length+'</summary><div class="row">'+btn('نشر إعلان مناوبة','publish')+link('طلبات التوظيف','jobView','inbox')+link('منشوراتي','hub94','mine')+'</div><p>من آخر ٢٠٠ موعد معلن · '+rows.length+' مناوبة · '+rows.filter(j=>j.assigned).length+' مؤكدة · '+rows.filter(j=>j.attendance==='present').length+' حضور · '+rows.filter(j=>j.attendance==='absent').length+' غياب</p>'+rows.map(j=>card(branches()[j.branch],chip(postStatus[j.status]||j.status)+'<p>'+stampOf(j.starts)+' ← '+stampOf(j.ends)+'</p>'+esc(j.assigned||'بانتظار التثبيت')+' '+btn('الطلبات النشطة · '+j.applicants,'applicants',j.job)+(j.assigned&&Date.parse(j.starts)<=Date.now()?'<p>تسجيل يدوي · '+(j.attendance==='present'?'حاضر':j.attendance==='absent'?'غائب':'لم يُسجّل')+'</p>'+btn('حاضر','present',j.job)+btn('غائب','absent',j.job):''))).join('')+'</details>';
 }
 function edit(op){
  let fields='',p=data.prefs||{};
  if(op==='prefs')fields=data.student?field('university','الجامعة',100,p.university)+'<label>السنة<select name="year">'+options({1:1,2:2,3:3,4:4,5:5},p.year)+'</select></label>':'<p>اختر مسارًا أو أكثر</p>'+choices(pathsFor(store.member,data),!p.paths)+'<label>الاختصاص<input name="specialty" maxlength="100" value="'+esc(p.specialty)+'"></label>';
  if(op==='branch')fields=field('title','اسم الصيدلية')+field('place','المنطقة والعنوان',160);
  if(op==='publish')fields='<p>سيُرسل إعلان مستقل لكل فرع وموعد للمراجعة. اختر الفروع التي تملك حق تمثيلها فقط.</p>'+Object.entries(branches()).map(([k,t])=>'<label><input type="checkbox" name="branches" value="'+k+'" '+(branch===k?'checked':'')+'> '+esc(t)+'</label>').join('')+field('body','الوصف والشروط',1500)+field('phone','واتساب للتواصل',24,'','tel')+field('pay','أجر المناوبة بالليرة السورية',11,'','number')+field('start','البداية بتوقيت دمشق',20,'','datetime-local')+field('end','النهاية بتوقيت دمشق',20,'','datetime-local')+'<label>عدد الأسابيع بما فيها الأول<select name="weeks">'+options({1:1,2:2,3:3,4:4},'1')+'</select></label><small>حتى ١٢ إعلانًا في الدفعة.</small>';
  show('<form><h3>'+({prefs:'تخصيص لوحتي',branch:'إضافة فرع',publish:'جدولة المناوبات'})[op]+'</h3>'+fields+'<button type="submit">'+(op==='publish'?'إرسال للمراجعة':'حفظ')+'</button>'+btn('رجوع','back')+'</form>');
  if(op==='prefs'&&!data.student)bindChoices(root.querySelector('form'));
  root.querySelector('form').onsubmit=e=>{
   e.preventDefault();const f=new FormData(e.target),a=Object.fromEntries(f);delete a.memberPath;
   if(op==='prefs')a.paths=data.student?['student']:selected(e.target);
   if(op==='publish'){a.branches=f.getAll('branches');a.phone=parsePhone(a.phone)}
   if(!a.paths?.length&&op==='prefs'||op==='publish'&&(!a.phone||!a.branches.length||a.branches.length*a.weeks>12||a.start>=a.end||a.body.trim().length<8||!/^\d+$/.test(a.pay)||+a.pay<=0)){
    root.querySelector('[role=status]').textContent='راجع الاختيارات والرقم والموعد والأجر والوصف (٨ أحرف على الأقل).';return;
   }
   update(op,a);
  };
 }
 async function update(op='load',args={}){
  if(busy||!live())return;
  busy=true;
  try{
   // Internal scheduling is independent of the public job feed.
   if(op==='load'&&path==='owner')void syncJobs({force:true}).catch(()=>null);
   const [next]=await Promise.all([rpc(op,args),op==='load'&&path!=='owner'?Promise.allSettled([refreshMatches(),syncJobs({force:true})]):null]);
   if(!live())return;
   if(op==='branch')branch=next.branches.find(b=>!data.branches.some(old=>old.id===b.id))?.id||branch;
   data=next;store.member.isStudent111=data.student;epoch++;paintHome(store.member,data);
   if(initial==='prefs'||!pathsFor(store.member,data).length){initial='';return edit('prefs')}
   show(null,op==='load'?'':op==='publish'?'أُرسلت الإعلانات للمراجعة':'حُفظت التغييرات');
  }catch(e){if(live())(root.querySelector('[role=status]')||root).textContent=e.status===409?'يوجد موعد متداخل في أحد الفروع.':'تعذّر تحديث اللوحة. راجع الصلاحيات والبيانات وأعد المحاولة.'}
  finally{busy=false}
 }
 root.onchange=e=>{if(e.target.id==='sector12'){sector=e.target.value;show()}if(e.target.id==='branch12'){branch=e.target.value;show()}};
 root.onclick=e=>{
  if(e.target.closest('#branchPanel114'))return;
  const b=e.target.closest('button');if(!b)return;
  if(b.type==='submit')return;
  if(b.dataset.click!=='pathAction12'){if(b.dataset.click)closeModal();return}
  if(busy||!live())return;
  const {arg,extra}=b.dataset;
  if(arg==='applicants'){
   const list=(jobState?.requests||[]).filter(r=>r.incoming&&r.job===extra);
   return show(btn('رجوع','back')+(list.map(requestCard).join('')||'<p>لا توجد طلبات محمّلة. حدّث اللوحة للمزامنة.</p>'));
  }
  if(arg==='refresh')return update();
  if(['prefs','branch','publish'].includes(arg))return edit(arg);
  if(['present','absent'].includes(arg))return update('attendance',{job:extra,state:arg});
  if(Object.hasOwn(labels,arg))path=arg;
  show();
 };
 await update();
}
actions('click',{paths12:openPaths,team114:()=>{
 if(!store.member)return;
 openModal('<div class="between"><h2>فريقي ودعواتي</h2>'+link('إغلاق','closeModal')+'</div><section class="rx114" id="myTeam114"></section>');
 workspace(byId('myTeam114'),null);
}});
