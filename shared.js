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
 if(!r.ok)throw Error(String(r.status));
 const t=await r.text();return t?JSON.parse(t):null;
}
function resetSession(){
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
 byId('identity').textContent=email;msg('');await reloadPosts();
 }catch(e){if(seq===epoch)msg('تعذّر الدخول. تحقق من البريد وكلمة المرور وتأكيد الحساب وإعدادات الخدمة.')}
};
const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'مرفوض'};
async function reloadPosts(){
 const seq=epoch;if(!token)return;
 try{
 const rows=await request('/rest/v1/elixir_posts?select=id,author,body,status,created_at&order=created_at.desc');
 if(seq!==epoch)return;
 const container=byId('items');container.replaceChildren();
 if(adminPage)for(const k in labels)byId(k).textContent=rows.filter(x=>x.status===k).length;
 if(!rows.length)container.textContent='لا توجد منشورات مشتركة بعد.';
 if(adminPage)rows.sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
 for(const r of rows){
 const box=document.createElement('article');box.className='card';
 const title=document.createElement('b'),p=document.createElement('p'),meta=document.createElement('small');
 title.textContent=r.author;p.textContent=r.body;meta.textContent=labels[r.status]+' · '+new Date(r.created_at).toLocaleString('ar-SY');
 box.append(title,p,meta);
 if(adminPage){const line=document.createElement('div');box.append(line);
 for(const [status,label] of [['approved','اعتماد ونشر'],['rejected','رفض أو سحب']]){
 if(status===r.status)continue;
 const b=document.createElement('button');b.textContent=label;b.className=status==='approved'?'':'alt';
 b.onclick=async()=>{if(!confirm(label+'؟'))return;b.disabled=true;
 try{const changed=await request('/rest/v1/elixir_posts?id=eq.'+encodeURIComponent(r.id)+'&select=id','PATCH',{status});
 if(seq!==epoch)return;if(changed?.length!==1)throw Error('denied');msg('تم تحديث حالة المنشور.');await reloadPosts()}
 catch(e){if(seq===epoch)err(e)}finally{b.disabled=false}};
 line.append(b)
 }}
 container.append(box)
 }
 }catch(e){if(seq===epoch)err(e)}
}
if(!adminPage){
 window.submitShared=async()=>{
 const body=byId('newPost').value.trim(),author=data.profile.name.trim();
 if(!token)return msg('سجّل الدخول أولاً.');
 if(body.length<8||body.length>3000||!author||author.length>80)return notify('اكتب 8 إلى 3000 حرف واسم عرض حتى 80 حرفاً.');
 const b=byId('sendShared');b.disabled=true;
 try{await request('/rest/v1/elixir_posts','POST',{body,author});byId('newPost').value='';notify('أُرسل المنشور للمراجعة.');await reloadPosts()}
 catch(e){err(e)}finally{b.disabled=false}
 };
}
if(!ready){byId('login').hidden=true;msg(adminPage?'الإدارة مقفلة حتى إعداد Supabase وتعيين المدير.':'المعاينة محلية. يتاح تسجيل الدخول والنشر المشترك بعد إعداد Supabase.')}
window.addEventListener('pagehide',()=>{if(token)resetSession()});
if(!adminPage){
 const sync=()=>{const b=byId('sendShared');if(b)b.hidden=byId('session').hidden};
 new MutationObserver(sync).observe(byId('session'),{attributes:true,attributeFilter:['hidden']});sync();
}
