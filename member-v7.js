'use strict';
const el=id=>document.getElementById(id);
const config=window.ELIXIR||{},base=String(config.url||'').replace(/\/$/,'');
const valid=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_[\w-]+$/.test(config.publishableKey);
const storageKey='elixir:member:'+base;
let state=null,posts=[],registration=false,busy=false,version=0,refreshing=null,revision=0;
const message=t=>{el('feedback').textContent=t;el('account').open=true};
const postMsg=t=>{if(el('postInfo'))el('postInfo').textContent=t;else message(t)};
function remember(value){
 state=value;
 try{if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));else sessionStorage.removeItem(storageKey)}catch{}
}
async function call(path,method='GET',body,bearer=''){
 const headers={apikey:config.publishableKey,'Content-Type':'application/json'};
 if(bearer)headers.Authorization='Bearer '+bearer;
 if(method==='POST'&&path.startsWith('/rest/'))headers.Prefer='return=representation';
 const response=await fetch(base+path,{method,headers,cache:'no-store',body:body?JSON.stringify(body):undefined});
 const raw=await response.text();let result;
 try{result=raw?JSON.parse(raw):null}catch{throw new Error('network')}
 if(!response.ok)throw Object.assign(new Error('request'),{status:response.status,reason:result?.error_code||result?.code});
 return result
}
function reason(e){
 if(e.reason==='email_not_confirmed')return 'أكّد البريد قبل تسجيل الدخول.';
 if(e.reason==='invalid_credentials')return 'تحقق من البريد وكلمة المرور.';
 if(e.status===429)return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
 if(e.status===403||e.reason==='42501')return 'رفضت قاعدة البيانات العملية. راجع صلاحيات جدول elixir_posts وسياسات RLS.';
 if(e.status===404||e.reason==='PGRST205')return 'تعذّر الوصول إلى جدول المنشورات. تحقق من المشروع وواجهة Data API.';
 if(e.status===401)return 'انتهت الجلسة أو تعذّر التحقق منها. سجّل الدخول مجدداً.';
 if(e.status===422||e.status===400)return 'تحقق من البريد وكلمة المرور ومن صحة البيانات المدخلة.';
 return 'تعذّر الاتصال بالخدمة. تحقق من الشبكة ثم أعد المحاولة.'
}
function pack(x){
 if(!x?.access_token||!x.refresh_token)throw new Error('incomplete');
 return {access:x.access_token,refresh:x.refresh_token,until:Number(x.expires_at)*1000||Date.now()+1000*(Number(x.expires_in)||3600)}
}
function leave(){
 ++photoRevision;personPic='';if(el('memberPhoto'))el('memberPhoto').innerHTML='';
 ++version;clearForms();resetDirectory();remember(null);refreshing=null;member=null;posts=[];draft='';busy=false;
 KEY='elixir_network_v1';data=structuredClone(defaults);
 try{data=JSON.parse(localStorage.getItem(KEY))||data}catch{}
 cleanSamples();el('identity').textContent='';el('session').hidden=true;el('intro').hidden=false;el('login').hidden=false;
 el('mail').value='';el('full').value='';el('search').value='';closeModal();go('feed')
}
async function logout(){
 const access=state?.access;leave();message('تم تسجيل الخروج من هذا التبويب.');
 if(access)await call('/auth/v1/logout?scope=local','POST',null,access).catch(()=>{})
}
async function renew(){
 if(refreshing)return refreshing;
 const n=version;
 refreshing=call('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:state.refresh}).then(x=>{
 if(n!==version)throw Error('stale');remember(pack(x))
 }).catch(e=>{if(n===version&&[400,401,403].includes(e.status)){leave();message('انتهت الجلسة. سجّل الدخول مجدداً.')}throw e}).finally(()=>{if(n===version)refreshing=null});
 return refreshing
}
async function api(path,method,body){
 const n=version;
 if(state.until<Date.now()+45000)await renew();
 if(n!==version)throw Error('stale');
 try{return await call(path,method,body,state.access)}
 catch(e){if(n!==version||e.status!==401)throw e;await renew();if(n!==version)throw Error('stale');return call(path,method,body,state.access)}
}
let personPic='',photoRevision=0;
function profileAvatar(){
 const root=el('memberPhoto');
 if(!root)return;
 root.innerHTML=picture756(personPic,member?.user_metadata?.display_name||'ع');
}
function picture756(pic,name){
 return typeof pic==='string'&&/^\/9j\/[A-Za-z0-9+/=]+$/.test(pic)?'<img alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover" src="data:image/jpeg;base64,'+pic+'">':esc(Array.from(name||'ع')[0]);
}
async function loadPicture(){
 const rev=++photoRevision,n=version;
 personPic='';profileAvatar();
 try{
 const pic=await api('/rest/v1/rpc/elixir_photo756','POST',{op:'get',payload:null});
 if(n!==version||rev!==photoRevision)return;
 personPic=typeof pic==='string'?pic:'';
 profileAvatar();
 if(el('photoPreview')&&el('professional75')?.picEdit===undefined)el('photoPreview').innerHTML=picture756(personPic,data.profile.name);
 }catch{if(n===version&&rev===photoRevision&&el('memberPhoto'))el('memberPhoto').title='تعذّر تحميل الصورة'}
}
async function preparePicture(file){
 if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>10*1024*1024)throw Error();
 const url=URL.createObjectURL(file);
 try{
 const img=new Image();img.src=url;await img.decode();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h);
 if(!side)throw Error();
 for(const [size,q] of [[256,.85],[224,.75],[192,.68],[160,.55]]){
 canvas.width=canvas.height=Math.min(size,side);
 ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
 ctx.drawImage(img,(w-side)/2,(h-side)/2,side,side,0,0,canvas.width,canvas.height);
 const pic=canvas.toDataURL('image/jpeg',q).split(',')[1];
 if(pic&&pic.length<=32768&&pic.startsWith('/9j/'))return pic;
 }
 throw Error();
 }finally{URL.revokeObjectURL(url)}
}
function editPicture(form){
 const picker=el('photoFile'),preview=el('photoPreview'),hint=el('photoHint');
 if(!picker)return;
 const submit=form.querySelector('button[type=submit]');
 let serial=0;
 function setPic(pic){
 form.picEdit=pic;
 preview.innerHTML=picture756(pic,data.profile.name);
 hint.textContent=pic?'معاينة الصورة الجديدة. اضغط حفظ الملف لاعتمادها.':'ستُزال الصورة عند حفظ الملف.';
 }
 picker.onchange=async()=>{
 const file=picker.files[0];if(!file)return;
 const n=++serial;submit.disabled=true;hint.textContent='جارٍ تجهيز الصورة…';
 try{const pic=await preparePicture(file);if(n===serial)setPic(pic)}
 catch{if(n===serial)hint.textContent='تعذّرت قراءة الصورة. اختر JPG أو PNG أو WebP حتى 10 ميغابايت.'}
 finally{if(n===serial){submit.disabled=false;picker.value=''}}
 };
 el('clearPic').onclick=()=>{serial++;submit.disabled=false;picker.value='';setPic(null)};
}
function welcome(){
 profileAvatar();
 el('identity').textContent='أهلاً بك، '+(member.user_metadata?.display_name||member.email?.split('@')[0]||'زميلنا')+' 👋';
 el('accountEmail').textContent=member.email||''
}
async function enter(session,confirmed=false){
 const n=++version;
 state=session;
 const user=await api('/auth/v1/user');
 if(n!==version)return;
 if(!user?.id)throw Error('invalid');
 remember(state);resetDirectory();member=user;posts=[];draft='';KEY='elixir_v2:'+base+':'+user.id;
 data=structuredClone(defaults);data.posts=[];data.messages=[];
 try{data=JSON.parse(localStorage.getItem(KEY))||data}catch{}
 cleanSamples();clearForms();data.profile.name=String(user.user_metadata?.display_name||'عضو Elixir');data.profile.verified=false;
 const md=user.user_metadata||{};
 for(const [k,[,size]] of Object.entries(extra75)){const v=md.elixir_profile75?.[k];if(typeof v==='string')data.profile[k]=v.slice(0,size)}
 for(const key of Object.keys(histories))data.profile[key]=profileRows(key,md.elixir_profile75?.[key]);
 data.profile.role=String(md.elixir_profession??(data.profile.role==='معاينة'?'عضو':data.profile.role));
 data.profile.city=String(md.elixir_city??(data.profile.city==='سوريا'?'':data.profile.city));
 data.profile.privacy=md.elixir_visibility==='private'?'private':'members';
 el('login').hidden=true;el('intro').hidden=true;el('session').hidden=false;welcome();
 message(confirmed?'تم تأكيد بريدك وتسجيل دخولك بنجاح.':'');loadPicture();
 if(!user.user_metadata?.display_name)el('feedback').textContent+=' اختر اسم العرض من «ملفي المهني» قبل النشر.';
 el('search').value='';el('main').replaceChildren();const shared=new URLSearchParams(location.hash.slice(1)).get('item');
 if(shared&&/^[a-f0-9-]{36}$/.test(shared)){history.replaceState(null,'',location.pathname);Desk.focusItem(shared);go('discover')}else go('feed');syncJobs()
}
const extra75={bio:['نبذة مهنية',480],skills:['المهارات والتقنيات',260],sector:['مجال العمل',70],experience:['سنوات الخبرة',2],degree:['المؤهل والاختصاص',100],university:['الجامعة',90],year:['سنة التخرج',4],languages:['اللغات',90],work:['جهة العمل الحالية',100],availability:['الدوام المناسب',90],interest:['الفرص التي تبحث عنها',160],training:['الدورات والشهادات',220]};
const histories={
 jobs:{label:'خبرة',fields:{role:['المسمى الوظيفي',80],company:['جهة العمل',100],from:['سنة البدء',4],to:['سنة الانتهاء (اتركها فارغة للعمل الحالي)',4],description:['المهام والإنجازات',240]}},
 studies:{label:'مؤهل',fields:{degree:['المؤهل والاختصاص',100],school:['الجامعة أو الجهة المانحة',90],year:['سنة التخرج (اختياري)',4]}}
};
function profileRows(key,source){
 if(!Array.isArray(source))return [];
 return source.map(row=>Object.fromEntries(Object.entries(histories[key].fields).map(([k,[,max]])=>{
 const v=row?.[k];return [k,typeof v==='string'?v.trim().slice(0,max):''];
 }))).filter(row=>Object.values(row).some(Boolean));
}
function openProfile(){
 if(!member)return;
 const p=data.profile;
 const field=(id,label,v,size,type='text')=>'<label>'+label+(size>120?'<textarea rows="3"':'<input type="'+type+'" value="'+esc(v||'')+'"')+' id="'+id+'" maxlength="'+size+'" '+(id==='pName'?'required ':'')+(type==='number'?'min="'+((id==='pyear'||/^cv/.test(id))?1900:0)+'" max="'+((id==='pyear'||/^cv/.test(id))?new Date().getFullYear():90)+'" ':'')+'>'+(size>120?esc(v||'')+'</textarea>':'')+'</label>';
 const extra=k=>field('p'+k,extra75[k][0],p[k],extra75[k][1],['year','experience'].includes(k)?'number':'text');
 let serial=0;
 function rowHtml(key,row={}){
  const {label,fields}=histories[key],prefix='cv'+(++serial)+'_';
  const inputs=Object.entries(fields).map(([k,[caption,size]])=>field(prefix+k,caption,row[k],size,size===4?'number':'text')).join('');
  return '<fieldset data-prefix="'+prefix+'"><legend>'+label+' إضافي'+(key==='jobs'?'ة':'')+'</legend><div class="pair75">'+inputs+'</div><button type="button" class="alt" data-remove="'+key+'">إزالة ال'+label+'</button></fieldset>';
 }
 function more(key){
  return '<div id="rows_'+key+'">'+profileRows(key,p[key]).map(row=>rowHtml(key,row)).join('')+'</div><button type="button" data-add="'+key+'" aria-controls="rows_'+key+'">＋ إضافة '+histories[key].label+'</button>';
 }
 const group=(title,body,after='')=>'<fieldset><legend>'+title+'</legend><div class="pair75">'+body+'</div>'+after+'</fieldset>';
 modal('<form class="profile75" id="professional75"><h3>تعديل الملف المهني</h3><p>يمكنك ترك الحقول الاختيارية فارغة. لا تُدخل بيانات مرضى أو أرقام وثائق.</p>'+
 '<fieldset class="picBox"><legend>الصورة الشخصية</legend><div class="picRow"><div id="photoPreview" class="avatar">'+picture756(personPic,p.name)+'</div><div><button type="button" onclick="document.getElementById(\'photoFile\').click()">اختيار صورة</button> <button type="button" class="alt" id="clearPic">إزالة الصورة</button><input id="photoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></div></div><small id="photoHint" role="status">اختر صورة حتى 10 ميغابايت. تُقص من الوسط وتظهر للأعضاء حسب خصوصية ملفك.</small></fieldset>'+
 group('الهوية المهنية',field('pName','الاسم المهني *',p.name,80)+field('pRole','المسمى المهني',p.role,80)+field('pCity','المحافظة',p.city,60)+'<label>ظهور أول ثلاثة حقول في الدليل<select id="pPrivacy"><option value="members">للأعضاء</option><option value="private" '+(p.privacy==='private'?'selected':'')+'>خاص</option></select></label>')+
 '<small>التفاصيل التالية تُحفظ في حسابك ولا تُعرض في دليل الأعضاء. اسم صاحب المنشور يظهر على منشوراته.</small>'+extra('bio')+
 group('الخبرة والعمل',extra('sector')+extra('experience')+extra('work')+extra('availability'),more('jobs'))+extra('interest')+
 group('الدراسة والمؤهلات',extra('degree')+extra('university')+extra('year')+extra('languages'),more('studies'))+extra('skills')+extra('training')+
 '<div class="bar75"><span role="alert" id="professionalError"></span><button type="submit">حفظ الملف</button> <button type="button" class="alt" onclick="closeModal()">إلغاء</button></div></form>');
 const editor=el('professional75');editPicture(editor);
 editor.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const {add,remove}=b.dataset;
  if(add){
   const list=el('rows_'+add);
   list.insertAdjacentHTML('beforeend',rowHtml(add));
   list.lastElementChild.querySelector('input').focus();
  }else if(remove){
   const block=b.closest('fieldset');
   if([...block.querySelectorAll('input,textarea')].some(i=>i.value.trim())&&!confirm('إزالة هذه البيانات عند حفظ الملف؟'))return;
   block.remove();editor.querySelector('[data-add="'+remove+'"]').focus();
  }
 };
 el('professional75').onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]'),x=Object.fromEntries(Object.keys(extra75).map(k=>[k,el('p'+k).value.trim()]));
 for(const [key,{fields}] of Object.entries(histories)){
  const rows=[];
  for(const block of el('rows_'+key).children){
   const prefix=block.dataset.prefix;
   const row=Object.fromEntries(Object.keys(fields).map(k=>[k,el(prefix+k).value.trim()]));
   if(row.from&&row.to&&Number(row.to)<Number(row.from)){
    el('professionalError').textContent='سنة نهاية الخبرة تسبق سنة البدء. راجع التاريخين.';el(prefix+'to').focus();return;
   }
   rows.push(row);
  }
  x[key]=profileRows(key,rows);
 }
 const name=el('pName').value.trim(),role=el('pRole').value.trim(),city=el('pCity').value.trim(),privacy=el('pPrivacy').value;
 if(!name||name.includes('@')||name==='عضو Elixir'){el('professionalError').textContent='أدخل اسماً مهنياً صالحاً.';return}
 const n=version;button.disabled=true;
 if(el('photoFile')){el('photoFile').disabled=true;el('clearPic').disabled=true}
 let detailsSaved=false;
 try{
 const u=await api('/auth/v1/user','PUT',{data:{display_name:name,elixir_profession:role,elixir_city:city,elixir_visibility:privacy,elixir_profile75:x}});
 if(n!==version)return;
 member=u;Object.assign(data.profile,{name,role,city,privacy,bio:x.bio,skills:x.skills});Object.assign(data.profile,x);resetDirectory();welcome();save();detailsSaved=true;
 if(form.picEdit!==undefined){
 ++photoRevision;
 const result=await api('/rest/v1/rpc/elixir_photo756','POST',{op:form.picEdit?'put':'remove',payload:form.picEdit});
 if(n!==version)return;
 if((result||null)!==form.picEdit)throw Error('photo');
 personPic=result||'';profileAvatar();
 }
 if(form===el('professional75'))closeModal();render();if(tab==='people')loadDirectory();notify('تم حفظ الملف المهني في حسابك.')
 }catch(err){if(form===el('professional75')){el('professionalError').textContent=detailsSaved?'تم حفظ بيانات الملف، وتعذّر تأكيد تغيير الصورة. أعد الحفظ.':reason(err);if(el('photoFile')){el('photoFile').disabled=false;el('clearPic').disabled=false}}button.disabled=false}
 }
}
function mode(signup){
 registration=signup;el('full').required=signup;el('nameBox').hidden=!signup;
 el('pass').autocomplete=signup?'new-password':'current-password';
 el('signup').textContent=signup?'لدي حساب بالفعل':'إنشاء حساب جديد';
 el('submitLogin').textContent=signup?'إنشاء الحساب':'تسجيل الدخول'
}
el('signup').onclick=()=>{mode(!registration);message('')};
el('login').onsubmit=async e=>{
 e.preventDefault();if(!valid||el('submitLogin').disabled)return;
 const email=el('mail').value.trim(),password=el('pass').value,display_name=el('full').value.trim();
 if(registration&&display_name.includes('@'))return message('اختر اسم عرض دون بريد إلكتروني.');if(registration&&!display_name)return message('أدخل اسم العرض.');
 el('submitLogin').disabled=el('signup').disabled=true;message('جارٍ التحقق…');
 try{
 const result=await call(registration?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',registration?{email,password,data:{display_name}}:{email,password});
 el('pass').value='';
 if(!result?.access_token){mode(false);return message('راجع بريدك لتأكيد الحساب. إن كان بريدك مؤكداً سجّل الدخول مباشرة.')}
 await enter(pack(result))
 }catch(err){message(reason(err))}
 finally{el('submitLogin').disabled=el('signup').disabled=false}
};
let forms={},activeKinds={},loadProblem='';
function clearForms(){Desk.reset();clearJobs();forms={};activeKinds={};loadProblem=''}
const inputs={jobs:['عنوان الفرصة','المؤسسة','المحافظة'],research:['عنوان البحث','الباحث','المجال'],orgs:['اسم المؤسسة','المحافظة'],courses:['عنوان الفعالية','الجهة المنظمة','الموعد'],ads:['عنوان الإعلان','الجهة المعلنة']};
function formFor(k){return forms[k]??={route_code:Object.keys(sections[k][1])[0],body:'',fields:[]}}
function refreshCommunity(){
 if(!member)return;
 if(el('externalContent'))Desk.load();
 if(tab==='saved')syncJobs();if(tab==='saved'||Object.hasOwn(sections,tab))reloadPosts();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&member)refreshCommunity()});
function memberFeed(){
 const jobTop=tab==='jobs'?'<div id="jobTabs">'+jobNav()+'</div>':'';
 if(tab==='jobs'&&['agenda','alerts','sent','inbox'].includes(jobView))return jobTop+'<div id="jobPanel">'+jobPanel()+'</div>';
 if(tab==='jobs'&&jobView==='saved')return jobTop+'<div id="externalContent">'+Desk.page()+'</div><h3>الفرص المحفوظة</h3><div id="items"></div>';
 const [name,types]=sections[tab],f=formFor(tab);
 const options=Object.entries(types).map(([v,label])=>'<option value="'+v+'" '+(f.route_code===v?'selected':'')+'>'+label+'</option>').join('');
 const extras=(inputs[tab]||[]).map((label,i)=>'<label>'+label+'<input maxlength="120" oninput="formFor(tab).fields['+i+']=this.value" value="'+esc(f.fields[i]||'')+'"></label>').join('');
 const buttons=Object.entries({'all':'الكل',...types}).map(([code,l])=>'<button class="mini '+((activeKinds[tab]||'all')===code?'':'alt')+'" onclick="filterKind(\''+code+'\')">'+l+'</button>').join('');
 const external=['feed','jobs','research','courses','orgs'].includes(tab)?'<div id="externalContent">'+Desk.page()+'</div>':'';
 const form='<section class="card postform"><div class="between"><h3>'+name+'</h3><button class="alt mini" onclick="openProfile()">'+esc(data.profile.name)+' · تعديل</button></div>'+
 (tab==='ads'?'<p class="notice">للإعلانات المهنية والمؤسسية فقط. لا تُرسل ترويجاً دوائياً أو بيانات مرضى.</p>':'')+
 (tab==='groups'?'<button class="alt mini" onclick="join(\''+f.route_code+'\')">'+(data.joinedGroups.includes(f.route_code)?'✓ ضمن مجموعاتي المحلية':'إضافة المجموعة إلى قائمتي المحلية')+'</button>':'')+
 '<label>'+(tab==='groups'?'اختر المجموعة':'نوع الطلب')+'<select id="targetKind" onchange="formFor(tab).route_code=this.value;render()">'+options+'</select></label>'+
 '<div class="dest">وجهة النشر · '+routeOf(f.route_code).text+'</div>'+extras+(tab==='jobs'?phoneField('jobPhone',f.phone||'')+timeEditor(f):'')+
 '<label>التفاصيل<textarea id="newPost" maxlength="3000" oninput="formFor(tab).body=this.value" placeholder="اكتب تفاصيل الطلب دون معلومات حساسة…">'+esc(f.body)+'</textarea></label><button id="sendShared" onclick="submitShared()" '+(busy?'disabled':'')+'>إرسال للمراجعة</button><div id="postInfo" role="status">'+esc(f.info||loadProblem)+'</div><p class="muted small">يظهر الطلب في هذا القسم للأعضاء بعد اعتماد الإدارة.</p></section>';
 const compose='<details class="card" '+(f.body||f.fields.some(Boolean)?'open':'')+'><summary>＋ إضافة منشور في '+name+'</summary>'+form+'</details>';
 return jobTop+compose+'<div class="between"><h3>منشورات الأعضاء · '+name+'</h3><button class="alt mini" onclick="refreshCommunity()">تحديث</button></div><div class="row">'+buttons+'</div><div id="items"></div>'+external
}
function filterKind(code){activeKinds[tab]=code;if(tab==='groups'&&code!=='all')formFor(tab).route_code=code;render()}
function paintPosts(){
 const root=el('items');if(!root||!member||(tab!=='saved'&&!Object.hasOwn(sections,tab)))return;
 const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'مرفوض'};
 const visible=tab==='saved'?posts.filter(p=>p.status==='approved'&&routeOf(p.route_code).key==='jobs'&&jobState?.saved.includes(p.id)):posts.filter(p=>(tab!=='jobs'||jobView!=='saved'||(p.status==='approved'&&jobState?.saved.includes(p.id)))&&(routeOf(p.route_code).key===tab||(tab==='feed'&&p.status==='approved'))&&(!activeKinds[tab]||activeKinds[tab]==='all'||activeKinds[tab]===p.route_code));
 root.innerHTML=matching(visible,(p,q)=>find(q,p.author,p.body,routeOf(p.route_code).text)).map(p=>{
 const id=String(p.id);let actions='';
 if(/^[a-f0-9-]{36}$/i.test(id)&&p.status==='approved'){
 if(tab==='jobs'||tab==='saved')actions=jobButtons(id);else if(tab==='feed'&&routeOf(p.route_code).key==='jobs')actions='<button onclick="switchJobs(&quot;browse&quot;)">فتح الوظائف والورديات</button>';
 actions+='<button class="alt mini" onclick="Service75.showForm(&quot;report&quot;,&quot;post&quot;,&quot;'+id+'&quot;)">إبلاغ</button>'
 }
 return '<article class="card"><div class="between">'+chip(routeOf(p.route_code).text)+chip(labels[p.status]||'قيد التحقق')+'</div>'+((tab==='jobs'||tab==='saved')?period(slotFor(id)):'')+'<p style="white-space:pre-wrap">'+esc(p.body)+'</p><div class="between"><b>'+esc(p.author)+'</b><small>'+esc(new Date(p.created_at).toLocaleString('ar-SY'))+'</small></div>'+actions+'</article>'
 }).join('')||(tab==='saved'?esc(jobIssue||loadProblem||(jobState?'لا توجد فرص أعضاء محفوظة مطابقة.':'جارٍ تحميل المحفوظات…')):el('externalContent')?'':'<div class="card">لا توجد منشورات مطابقة في هذا القسم.</div>')
}
const fields='id,author,body,status,created_at,route_code';
async function reloadPosts(){
 const n=version,r=++revision;if(!member)return;
 try{const rows=await fetchAllPosts(path=>api(path));if(n!==version||r!==revision)return;
 posts=rows;loadProblem='';paintPosts();if(tab==='jobs'&&jobView==='agenda')redrawJobs();if(el('postInfo'))postMsg(formFor(tab).info||'')}
 catch(e){if(n===version&&r===revision){loadProblem='تعذّر تحميل الطلبات. تحقق من تنفيذ Elixir-Sections.sql واتصالك.';if(el('postInfo'))postMsg(loadProblem);else message(loadProblem)}}
}
async function submitShared(){
 if(!member||busy)return;
 const key=tab,f=formFor(key),code=f.route_code,author=String(member.user_metadata?.display_name||'').trim();
 if(!author){postMsg('اختر اسمك المهني أولاً ثم أرسل المنشور.');openProfile();return}
 if(routeOf(code).key!==key)return postMsg('تحقق من وجهة النشر.');
 const desc=el('newPost').value.trim(),details=inputs[key]||[];
 if(details.length&&!f.fields[0]?.trim())return postMsg('أدخل '+details[0]);
 if(key==='jobs'&&!f.fields[1]?.trim())return postMsg('أدخل اسم المؤسسة');
 const phone=key==='jobs'?parsePhone(f.phone):'';
 if(key==='jobs'&&!phone)return postMsg('أدخل رقم واتساب سورياً صحيحاً أو رقماً دولياً مع رمز البلد.');
 if(key==='jobs'&&validateTimes(f))return postMsg(validateTimes(f));
 if(desc.length<8)return postMsg('اكتب 8 أحرف على الأقل في التفاصيل.');
 const body=[...details.map((l,i)=>f.fields[i]?.trim()?l+' — '+f.fields[i].trim():''),desc].filter(Boolean).join('\n');
 if(body.length>3000)return postMsg('اختصر الطلب إلى 3000 حرف مع الحقول.');
 const n=version,original=JSON.stringify(f);busy=true;el('sendShared').disabled=true;postMsg('جارٍ الحفظ…');
 try{
 const rows=key==='jobs'?await jobRpc('publish',{phone,body,route_code:code,slots:f.slots||[]}):await api('/rest/v1/elixir_posts?select='+fields,'POST',{body,author,route_code:code});
 if(n!==version)return;
 if(!rows?.[0]?.id||rows[0].route_code!==code)throw Error('missing');
 ++revision;posts=[...rows,...posts.filter(p=>!rows.some(r=>r.id===p.id))];
 if(JSON.stringify(f)===original){f.body='';f.fields=[];f.phone='';f.slots=[];if(tab===key&&el('newPost'))el('newPost').value=''}
 if(key==='jobs')syncJobs();
 f.info=rows.length>1?'حُفظت المواعيد للمراجعة · '+rows.length:'حُفظ الطلب بانتظار المراجعة · '+routeOf(code).text;
 if(tab===key){activeKinds[key]='all';el('search').value='';render()}else notify(f.info)
 }catch(e){if(n===version){f.info='لم نتأكد من الحفظ. '+reason(e)+' تحقق من تحديث قاعدة البيانات ثم حدّث القائمة قبل إعادة المحاولة.';if(tab===key)postMsg(f.info);else notify(f.info)}}
 finally{if(n===version){busy=false;if(el('sendShared'))el('sendShared').disabled=false}}
}
async function start(){
 if(window.elixirRecovering){remember(null);return}
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 const callback=['access_token','refresh_token','error','error_code','code','token_hash'].some(k=>hash.has(k)||query.has(k));
 if(callback)history.replaceState(null,'',location.pathname);
 if(!valid){el('login').hidden=true;return message('إعداد الاتصال غير مكتمل. تأكد من وجود config.js الخاص بمشروعك.')}
 el('submitLogin').disabled=el('signup').disabled=true;
 try{
 if(callback){
 remember(null);
 if(hash.get('access_token')&&hash.get('refresh_token')&&['signup','email',null].includes(hash.get('type'))){
 await enter(pack(Object.fromEntries(hash)),true);return
 }
 return message('تعذّر فتح جلسة من هذا الرابط. إن أكدت بريدك سابقاً سجّل الدخول بالبريد وكلمة المرور.')
 }
 const old=JSON.parse(sessionStorage.getItem(storageKey)||'null');
 if(old?.access&&old.refresh)await enter(old)
 }catch(e){if(e.status===401)remember(null);message('تعذّر استعادة الجلسة. سجّل الدخول بالبريد وكلمة المرور.')}
 finally{el('submitLogin').disabled=el('signup').disabled=false}
}
window.addEventListener('hashchange',()=>{
 const id=new URLSearchParams(location.hash.slice(1)).get('item');
 if(member&&id&&/^[a-f0-9-]{36}$/.test(id)){
  history.replaceState(null,'',location.pathname);
  el('search').value='';Desk.focusItem(id);go('discover')
 }
});
start();
