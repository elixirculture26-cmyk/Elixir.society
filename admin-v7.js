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
 const r=await fetch(cfg.url.replace(/\/$/,'')+path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const t=await r.text();if(!r.ok){const e=Error(String(r.status));try{e.reason=JSON.parse(t).error_code}catch{}throw e}
 return t?JSON.parse(t):null;
}
function resetSession(){if(byId('memberCount')){byId('memberCount').textContent='…';byId('sourceCount').textContent='…'}Service75.reset();Desk.reset();resetAudit();queue=[];for(const id of ["queueSearch","sectionFilter","statusFilter"])byId(id).value="";resetDirectory();byId("adminDirectory").replaceChildren();byId("adminSearch").value="";
 epoch++;token='';byId('items').replaceChildren();byId('login').hidden=false;byId('session').hidden=true;
 if(adminPage)byId('panel').hidden=true;
}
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
 token=result.access_token;byId('login').hidden=true;byId('session').hidden=false;
 byId('identity').textContent=email;msg('');Service75.start();loadDirectory();showPosts('sources');await reloadPosts();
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
