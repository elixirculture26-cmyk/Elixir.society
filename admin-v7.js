const adminPage=!!document.getElementById('panel');
const byId=id=>document.getElementById(id);
const cfg=window.ELIXIR||{};
const ready=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.url)&&/^sb_publishable_[\w-]+$/.test(cfg.publishableKey);
let token='',epoch=0;
const msg=s=>byId('feedback').textContent=s;
async function request(path,method='GET',body,auth=token){
 const headers={apikey:cfg.publishableKey,'Content-Type':'application/json'};
 if(auth)headers.Authorization='Bearer '+auth;
 if(method==='PATCH')headers.Prefer='return=representation';
 const r=await fetch(cfg.url.replace(/\/$/,'')+path,{method,headers,redirect:'error',credentials:'omit',body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const t=await r.text();if(!r.ok){const e=Error(String(r.status));try{e.reason=JSON.parse(t).error_code}catch{}throw e}
 return t?JSON.parse(t):null;
}
function resetSession(){Support764.reset();Feeds760.reset();chatDesk759.reset();if(byId('memberCount')){byId('memberCount').textContent='…';byId('sourceCount').textContent='…'}Service75.reset();Desk.reset();resetAudit();queue=[];for(const id of ["queueSearch","sectionFilter","statusFilter"])byId(id).value="";resetDirectory();byId("adminDirectory").replaceChildren();byId("adminSearch").value="";
 epoch++;token='';byId('identity').textContent='';byId('mail').value='';byId('items').replaceChildren();byId('login').hidden=false;byId('session').hidden=true;
 if(adminPage)byId('panel').hidden=true;
}
let lastActivity77=0;
function checkIdle77(event){
 if(!token)return;
 if(Date.now()-lastActivity77>=1800000){
 void logout();
 location.replace(location.pathname);
 }else if(event?.isTrusted)lastActivity77=Date.now();
}
for(const kind of ['pointerdown','keydown','wheel','touchmove'])document.addEventListener(kind,checkIdle77,true);
document.addEventListener('visibilitychange',()=>checkIdle77());
setInterval(checkIdle77,15000);
async function logout(){
 const old=token;resetSession();msg('انتهت الجلسة على هذا الجهاز.');
 if(old)await request('/auth/v1/logout?scope=local','POST',null,old).catch(()=>{});
}
function err(e){
 if(e.message==='401'){resetSession();msg('انتهت الجلسة. سجّل الدخول مجدداً.')}
 else msg('تعذّر تنفيذ الطلب. تحقق من الاتصال وإعدادات المشروع والصلاحيات.');
}
byId('login').onsubmit=async e=>{
 e.preventDefault();if(!ready)return;
 const signup=e.submitter?.id==='signup', seq=++epoch;
 const email=byId('mail').value.trim(),password=byId('pass').value;
 byId('pass').value='';msg('جارٍ التحقق…');
 try{
 const result=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{email,password},'');
 if(seq!==epoch)return;
 if(!result.access_token){msg('تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول.');return}
 if(adminPage){
 const roles=await request('/rest/v1/elixir_admins?select=user_id&limit=1','GET',null,result.access_token);
 if(seq!==epoch)return;
 if(!roles.length||roles[0].user_id!==result.user.id){msg('هذا الحساب لا يملك صلاحية الإدارة.');return}
 byId('panel').hidden=false;
 }
 lastActivity77=Date.now();token=result.access_token;byId('login').hidden=true;byId('session').hidden=false;
 byId('identity').textContent=email;msg('');Service75.start();chatDesk759.start();Support764.start();loadDirectory();showPosts('sources');await reloadPosts();
 }catch(e){if(seq===epoch)msg(e.reason==='invalid_credentials'?'تحقق من البريد وكلمة المرور أو اختر «نسيت كلمة المرور؟».':e.reason==='email_not_confirmed'?'أكّد بريدك الإلكتروني أولاً.':e.message==='429'?'انتظر قليلاً قبل المحاولة مجدداً.':'تعذّر الاتصال بخدمة الدخول. أعد المحاولة.')}
};
const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'مرفوض'};
let queue=[],requestNumber=0;
async function reloadPosts(){
 const seq=epoch,c=++requestNumber;if(!token)return;
 Desk.load();
 try{
 const rows=await fetchAllPosts(path=>request(path));
 if(seq!==epoch||c!==requestNumber)return;
 await auditLoad();if(seq!==epoch||c!==requestNumber)return;
 if(byId('memberCount'))byId('memberCount').textContent='الإجمالي '+rows.length;
 queue=rows.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
 for(const k in labels)byId(k).textContent=rows.filter(x=>x.status===k).length;
 paintQueue();
 }catch(e){if(seq===epoch){if(e.message==='401')err(e);else msg('تعذّر تحميل الطلبات. تحقق من الاتصال وتنفيذ Elixir-Sections.sql.')}}}
function paintQueue(){
 const seq=epoch,sec=byId('sectionFilter').value,status=byId('statusFilter').value,q=byId('queueSearch').value.trim().toLowerCase();
 const rows=queue.filter(r=>{const dest=routeOf(r.route_code);return (!sec||sec===dest.key)&&(!status||status===r.status)&&[dest.text,r.body,r.author].join(' ').toLowerCase().includes(q)});
 const container=byId('items');container.replaceChildren();
 byId('found').textContent='المعروض '+rows.length+' من '+queue.length;
 if(!rows.length)container.textContent='لا توجد طلبات مطابقة.';
 for(const r of rows){
 const box=document.createElement('article');box.className='card';
 const title=document.createElement('b'),p=document.createElement('p'),meta=document.createElement('small');
 title.textContent=r.author;p.textContent=r.body;meta.textContent=labels[r.status]+' · '+new Date(r.created_at).toLocaleString('ar-SY');
 const destination=document.createElement('div');destination.className='dest';destination.textContent=routeOf(r.route_code).text;
 const entry=auditRows.find(t=>t.id===r.id);if(entry)destination.innerHTML+=' · '+(period(entry)||'دون موعد')+' · عدد الطلبات '+entry.rows.length;
 box.append(destination,title,p,meta);
 if(adminPage){const line=document.createElement('div');box.append(line);
 for(const [status,label] of [['approved','اعتماد ونشر'],['rejected','رفض أو سحب']]){
 if(status===r.status)continue;
 const b=document.createElement('button');b.textContent=label;b.className=status==='approved'?'':'alt';
 b.onclick=async()=>{if(!confirm(label+' · '+routeOf(r.route_code).text+'؟'))return;b.disabled=true;
 try{const changed=await request('/rest/v1/elixir_posts?id=eq.'+encodeURIComponent(r.id)+'&status=eq.'+encodeURIComponent(r.status)+'&select=id','PATCH',{status});
 if(seq!==epoch)return;if(changed?.length!==1)throw Error('denied');msg('تم تحديث حالة المنشور.');await reloadPosts()}
 catch(e){if(seq===epoch)err(e)}finally{b.disabled=false}};
 line.append(b)
 }}
 container.append(box)
 }
}
if(!ready){byId('login').hidden=true;msg(adminPage?'الإدارة مقفلة حتى إعداد Supabase وتعيين المدير.':'المعاينة محلية. يتاح تسجيل الدخول والنشر المشترك بعد إعداد Supabase.')}
window.addEventListener('pagehide',()=>{if(token)resetSession()});

function showPosts(which){
 if(!byId('sourcesPane'))return;
 for(const id of ['sources','members']){
  const active=which===id;
  byId(id+'Pane').hidden=!active;
  const btn=byId(id+'Button');
  btn.classList.toggle('alt',!active);
  btn.setAttribute('aria-pressed',String(active));
 }
}

const chatDesk759=(()=>{
 const call=(op,args={})=>request('/rest/v1/rpc/elixir_chat757','POST',{op,args});
 const box=()=>byId('cases759'),list=()=>byId('list759'),count=()=>byId('count759');
 let offset=0,seq=0,poll=0,watch=0;
 function reset(){
 clearInterval(watch);seq++;poll++;offset=0;
 if(!box())return;
 box().open=false;list().replaceChildren();count().textContent='—';byId('filter759').value='open';
 }
 async function update(){
 if(!token||!box()||document.hidden)return;
 const n=++poll;
 try{const total=await call('count');if(n!==poll)return;
 count().textContent=total?total+' بانتظار المراجعة':'لا تنبيهات جديدة';
 count().style.color=total?'#b91c38':'#08776c'
 }catch{if(n===poll)count().textContent='تعذّر تحديث العدد'}
 }
 function start(){if(!box())return;reset();update();watch=setInterval(update,30000)}
 function toggle(){if(box().open)load(0);else{seq++;list().replaceChildren()}}
 const date=t=>new Date(t).toLocaleString('ar-SY',{timeZone:'Asia/Damascus'});
 function add(root,tag,text,click){
 const e=document.createElement(tag);e.textContent=text;
 if(click){e.type='button';e.onclick=click}
 root.append(e);return e
 }
 async function load(skip=offset){
 if(!token||!box().open)return;
 const n=++seq,done=byId('filter759').value==='done',root=list();
 offset=skip;root.textContent='جارٍ التحميل…';update();
 try{
 const rows=await call('cases',{done,skip});if(n!==seq)return;
 root.textContent=rows.length?'':'لا توجد حالات في هذه الصفحة.';
 for(const r of rows){
 const card=add(root,'article','');card.className='card';
 add(card,'strong',(r.report?'بلاغ عن رسالة':r.released?'حظر رُفع لاحقاً':'حظر نشط')+' · '+date(r.created));
 add(card,'p',(r.report?'المبلّغ':'من قام بالحظر')+' — '+(r.reporter||'عضو')+' · '+r.actor);
 add(card,'p',(r.report?'المرسل':'المحظور')+' — '+(r.subject||'عضو')+' · '+r.target);
 if(r.report){add(card,'small','أُرسلت في '+date(r.sent));add(card,'blockquote',r.body).style.whiteSpace='pre-wrap'}
 if(r.released)add(card,'p','رُفع الحظر في '+date(r.released));
 if(done)add(card,'small','تمت المراجعة في '+date(r.reviewed));
 else add(card,'button','إنهاء المراجعة',async e=>{
 const btn=e.currentTarget;btn.disabled=true;
 try{await call('review',{case_id:r.id});if(n===seq)load(0)}
 catch{if(n===seq){btn.disabled=false;btn.textContent='تعذّر الحفظ · إعادة المحاولة'}}
 })
 }
 if(skip)add(root,'button','السابق',()=>load(skip-30));
 if(rows.length===30)add(root,'button','التالي',()=>load(skip+30))
 }catch{if(n===seq)root.textContent='تعذّر عرض الحالات. تحقق من صلاحية الجلسة ثم أعد المحاولة.'}
 }
 return {start,reset,toggle,load}
})();

const Feeds760=(()=>{
 const form=byId('source760'),fields=form?.elements,box=byId('rows760'),info=byId('msg760');
 let edit=null,n=0;
 function clear(){edit=null;form.reset();byId('save760').textContent='إضافة مصدر';info.textContent=''}
 function reset(){if(!form)return;n++;clear();box.replaceChildren();byId('feeds760').open=false;byId('active760').textContent='إدارة المواقع';byId('save760').disabled=false}
 function add(p,k,t,f){const e=document.createElement(k);e.textContent=t;if(f){e.type='button';e.onclick=f}p.append(e);return e}
 const kinds={job:'وظائف',shift:'ورديات',science:'علمي',news:'أخبار',research:'أبحاث',org:'مؤسسات',investment:'استثمار',course:'دورات'};
 async function load(op='list',args={}){
 if(!token)return;
 const a=++n;info.textContent='جارٍ التحديث…';byId('save760').disabled=true;
 try{
 const rows=await request('/rest/v1/rpc/elixir_sources760','POST',{op,args});
 if(a!==n)return;
 if(op!=='list')clear();
 info.textContent=op==='list'?'':'تم الحفظ. يُطبّق التغيير في الجولة المقبلة.';
 box.replaceChildren();byId('active760').textContent=rows.filter(r=>r.active).length+' مفعّل من '+rows.length;
 for(const r of rows){
 const card=add(box,'article','');card.className='card';
 add(card,'strong',r.label+' · '+(r.active?'مفعّل':'متوقف'));
 const link=add(add(card,'p',''),'a',r.url);link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';link.dir='ltr';
 add(card,'p',r.n+' مادة مسجّلة · '+(r.kinds||'').split(',').map(k=>kinds[k]||'').join('، ')+(r.latest?' · آخر إضافة '+new Date(r.latest).toLocaleDateString('ar-SY',{timeZone:'Asia/Damascus'}):''));
 const buttons=add(card,'div','');buttons.className='between';
 add(buttons,'button','تعديل',()=>{edit=r;fields.namedItem('label').value=r.label;fields.namedItem('url').value=r.url;fields.namedItem('active').checked=r.active;byId('save760').textContent='حفظ التعديل';fields.namedItem('label').focus()});
 add(buttons,'button',r.active?'إيقاف':'تفعيل',()=>load('edit',{...r,active:!r.active})).className='alt';
 add(buttons,'button','حذف',()=>{if(confirm('حذف '+r.label+' من مصادر الجمع فقط؟'))load('delete',r)}).className='alt'
 }
 }catch{if(a===n)info.textContent='تعذّر التحديث. تحقّق من الجلسة والرابط وعدم تكراره ثم حدّث القائمة.'}
 finally{if(a===n)byId('save760').disabled=false}
 }
 if(form)form.onsubmit=e=>{
 e.preventDefault();
 try{
 const u=new URL(fields.namedItem('url').value.trim());
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port||!/^[-a-z0-9.]+[.][a-z]{2,}$/.test(u.hostname)||/[.](local|internal|localhost)$/.test(u.hostname))throw Error();
 if(!u.pathname.endsWith('/'))u.pathname+='/';
 load(edit?'edit':'add',{...edit,label:fields.namedItem('label').value.trim(),url:u.href,active:fields.namedItem('active').checked})
 }catch{info.textContent='أدخل رابط HTTPS عاماً دون معاملات أو بيانات دخول.'}
 };
 return {reset,load,clear}
})();

