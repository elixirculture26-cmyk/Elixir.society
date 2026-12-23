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
 const response=await fetch(base+path,{method,headers,redirect:'error',credentials:'omit',cache:'no-store',body:body?JSON.stringify(body):undefined});
 const raw=await response.text();let result;
 try{result=raw?JSON.parse(raw):null}catch{throw new Error('network')}
 if(!response.ok)throw Object.assign(new Error('request'),{status:response.status,reason:result?.error_code||result?.code});
 return result
}
function reason(e){
 if(e.reason==='PT429')return 'بلغت حد النشر. انتظر دقيقة قبل إعادة المحاولة.';
 if(e.reason==='email_not_confirmed')return 'أكّد البريد قبل تسجيل الدخول.';
 if(e.reason==='invalid_credentials')return 'تحقق من البريد وكلمة المرور.';
 if(e.status===429)return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
 if(e.status===403||e.reason==='42501')return 'ليست لديك صلاحية لإتمام هذه العملية.';
 if(e.status===404||e.reason==='PGRST205')return 'تعذّر الوصول إلى جدول المنشورات. حاول لاحقاً.';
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
async function logoutEverywhere77(){
 if(!state||!confirm('إلغاء تجديد جلساتك على جميع الأجهزة؟ قد يبقى الوصول قائماً حتى انتهاء رمز الجلسة الحالي.'))return;
 const n=version;
 try{
 await call('/auth/v1/logout?scope=global','POST',null,state.access);
 if(n===version){leave();message('أُلغي تجديد الجلسات على جميع الأجهزة.')}
 }catch{if(n===version)message('تعذر تأكيد الخروج من جميع الأجهزة. سجّل الدخول مجدداً ثم أعد المحاولة.')}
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
 el('identity').textContent='أهلاً بك، '+(String(member.user_metadata?.display_name||'').trim()||'زميلنا')+' 👋';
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
 message(confirmed?'تم تأكيد بريدك وتسجيل دخولك بنجاح.':'');loadPicture();Chat.refresh();Support764.start();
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
 group('الهوية المهنية',field('pName','الاسم المهني *',member.user_metadata?.display_name||'',80)+field('pRole','المسمى المهني',p.role,80)+field('pCity','المحافظة',p.city,60)+'<label>ظهور أول ثلاثة حقول في الدليل<select id="pPrivacy"><option value="members">للأعضاء</option><option value="private" '+(p.privacy==='private'?'selected':'')+'>خاص</option></select></label>')+
 '<label>بريد تسجيل الدخول · خاص بحسابك<input id="privateMail763" dir="ltr" type="text" readonly value="'+esc(member.email||'')+'"></label><small>هذا البريد لا يظهر في دليل الأعضاء أو على منشوراتك.</small>'+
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
let challenge760='',request760=0;
const gateRpc760=(op,args={})=>call('/rest/v1/rpc/elixir_gate760','POST',{op,args});
async function newGate760(){
 const seq=++request760,canvas=el('image760'),status=el('state760');
 challenge760='';el('answer760').value='';status.textContent='جارٍ تجهيز الصورة…';
 try{
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,220,60);
 const image=await gateRpc760('new');
 if(seq!==request760||!registration)return;
 ctx.fillStyle='#bad8d3';for(let i=0;i<110;i++)ctx.fillRect(Math.random()*219,Math.random()*59,2,2);
 ctx.fillStyle='#064a46';for(const [x,y] of image.pixels)ctx.fillRect(x,y,5.5,5.5);
 challenge760=image.id;status.textContent='صالح لخمس دقائق'
 }catch(e){if(seq===request760)status.textContent=e.status===429?'انتظر خمس دقائق ثم أعد المحاولة.':'تعذّر تحميل الاختبار. اضغط تغيير الصورة.'}
}
function mode(signup){
 if(el('gate760')){
 el('gate760').disabled=el('gate760').hidden=!signup;
 el('privacy760').checked=el('rules760').checked=false;
 if(signup)newGate760();else{challenge760='';request760++;el('answer760').value=''}
 }
 registration=signup;el('full').required=signup;el('nameBox').hidden=!signup;
 el('pass').autocomplete=signup?'new-password':'current-password';
 el('signup').textContent=signup?'لدي حساب بالفعل':'إنشاء حساب جديد';
 el('submitLogin').textContent=signup?'إنشاء الحساب':'تسجيل الدخول'
}
el('signup').onclick=()=>{mode(!registration);message('')};
el('login').onsubmit=async e=>{
 e.preventDefault();if(!valid||el('submitLogin').disabled)return;
 const email=el('mail').value.trim(),password=el('pass').value,display_name=el('full').value.trim();
 if(registration&&Array.from(password).length<12)return message('اختر كلمة مرور من 12 محرفاً على الأقل.');
 if(registration&&display_name.includes('@'))return message('اختر اسم عرض دون بريد إلكتروني.');if(registration&&!display_name)return message('أدخل اسم العرض.');
 el('submitLogin').disabled=el('signup').disabled=true;message('جارٍ التحقق…');
 try{
 let proof;
 if(registration){
 if(!el('privacy760')?.checked||!el('rules760')?.checked)return message('اقرأ السياستين وأكّد الموافقة للمتابعة.');
 const answer=el('answer760').value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
 if(!challenge760||!/^\d{6}$/.test(answer))return message('أدخل أرقام الصورة الستة، أو اضغط تغيير الصورة.');
 proof=await gateRpc760('check',{id:challenge760,answer,email,policy:'7.6'});
 if(!proof){newGate760();return message('رمز التحقق غير صحيح أو انتهت صلاحيته. جرّب الصورة الجديدة.')}
 }
 const result=await call(registration?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',registration?{email,password,data:{display_name,signup760:proof,policy760:"7.6"}}:{email,password});
 el('pass').value='';
 if(!result?.access_token){mode(false);return message('راجع بريدك لتأكيد الحساب. إن كان بريدك مؤكداً سجّل الدخول مباشرة.')}
 await enter(pack(result))
 }catch(err){if(registration)newGate760();message(reason(err))}
 finally{el('submitLogin').disabled=el('signup').disabled=false}
};
let forms={},activeKinds={},loadProblem='';
function clearForms(){if(typeof Chat!=='undefined')Chat.reset();Desk.reset();clearJobs();forms={};activeKinds={};loadProblem=''}
const inputs={jobs:['عنوان الفرصة','المؤسسة','المحافظة'],research:['عنوان البحث','الباحث','المجال'],orgs:['اسم المؤسسة','المحافظة'],courses:['عنوان الفعالية','الجهة المنظمة','الموعد'],ads:['عنوان الإعلان','الجهة المعلنة']};
function formFor(k){return forms[k]??={route_code:Object.keys(sections[k][1])[0],body:'',fields:[]}}
function refreshCommunity(){
 if(!member)return;
 if(el('externalContent'))Desk.load();
 if(tab==='saved')syncJobs();if(tab==='saved'||Object.hasOwn(sections,tab))reloadPosts();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&member)refreshCommunity()});
function feedMatch(v,code,external=false){
 if(!v||v==='all')return true;
 if(external)return (v==='general'&&['news','org'].includes(code))||(v==='science'&&['science','research'].includes(code));
 return v===code||(v==='science'&&routeOf(code).key==='research')||(v==='general'&&routeOf(code).key==='orgs');
}
function memberFeed(){
 const jobTop=tab==='jobs'?'<div id="jobTabs">'+jobNav()+'</div>':'';
 if(tab==='jobs'&&['agenda','alerts','sent','inbox'].includes(jobView))return jobTop+'<div id="jobPanel">'+jobPanel()+'</div>';
 if(tab==='jobs'&&jobView==='saved')return jobTop+'<div id="externalContent">'+Desk.page()+'</div><h3>الفرص المحفوظة</h3><div id="items"></div>';
 const [name,types]=sections[tab],f=formFor(tab);
 const options=Object.entries(types).map(([v,label])=>'<option value="'+v+'" '+(f.route_code===v?'selected':'')+'>'+label+'</option>').join('');
 const extras=(inputs[tab]||[]).map((label,i)=>'<label>'+label+'<input maxlength="120" oninput="formFor(tab).fields['+i+']=this.value" value="'+esc(f.fields[i]||'')+'"></label>').join('');
 const buttons=Object.entries({'all':'الكل',...types}).map(([code,l])=>'<button aria-pressed="'+((activeKinds[tab]||'all')===code)+'" class="mini '+((activeKinds[tab]||'all')===code?'':'alt')+'" onclick="filterKind(\''+code+'\')">'+l+'</button>').join('');
 const external=['feed','jobs','research','courses','orgs'].includes(tab)?'<div id="externalContent">'+Desk.page()+'</div>':'';
 const form='<section class="card postform"><div class="between"><h3>'+name+'</h3><button class="alt mini" onclick="openProfile()">'+esc(data.profile.name)+' · تعديل</button></div>'+
 (tab==='ads'?'<p class="notice">للإعلانات المهنية والمؤسسية فقط. لا تُرسل ترويجاً دوائياً أو بيانات مرضى.</p>':'')+
 (tab==='groups'?'<button class="alt mini" onclick="join(\''+f.route_code+'\')">'+(data.joinedGroups.includes(f.route_code)?'✓ ضمن مجموعاتي المحلية':'إضافة المجموعة إلى قائمتي المحلية')+'</button>':'')+
 '<label>'+(tab==='groups'?'اختر المجموعة':'نوع الطلب')+'<select id="targetKind" onchange="formFor(tab).route_code=this.value;render()">'+options+'</select></label>'+
 '<div class="dest">وجهة النشر · '+routeOf(f.route_code).text+'</div>'+extras+(tab==='jobs'?phoneField('jobPhone',f.phone||'')+timeEditor(f):'')+
 '<label>التفاصيل<textarea id="newPost" maxlength="3000" oninput="formFor(tab).body=this.value" placeholder="اكتب تفاصيل الطلب دون معلومات حساسة…">'+esc(f.body)+'</textarea></label><button id="sendShared" onclick="submitShared()" '+(busy?'disabled':'')+'>إرسال للمراجعة</button><div id="postInfo" role="status">'+esc(f.info||loadProblem)+'</div><p class="muted small">يظهر الطلب في هذا القسم للأعضاء بعد اعتماد الإدارة.</p></section>';
 const compose='<details class="'+(tab==='feed'?'compose766':'card')+'" '+(f.body||f.fields.some(Boolean)?'open':'')+'><summary>＋ إضافة منشور في '+name+'</summary>'+form+'</details>';
 if(tab==='feed')return '<div class="card feed766">'+compose+'<button class="refresh766" type="button" onclick="refreshCommunity()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4v6h-6M3 20v-6h6M20.5 10A8.6 8.6 0 0 0 5 7M3.5 14A8.6 8.6 0 0 0 19 17"/></svg><span>تحديث المنشورات</span></button></div><h3>آخر المنشورات</h3><div id="feedFilters">'+buttons+'</div><div id="items"></div>'+external;
 return jobTop+compose+'<div class="between"><h3>منشورات الأعضاء · '+name+'</h3><button class="alt mini" onclick="refreshCommunity()">تحديث</button></div><div class="row">'+buttons+'</div><div id="items"></div>'+external
}
function filterKind(code){activeKinds[tab]=code;if(tab==='feed'&&!formFor(tab).body.trim())formFor(tab).route_code=code==='all'?'general':code;if(tab==='groups'&&code!=='all')formFor(tab).route_code=code;render()}
function paintPosts(){
 const root=el('items');if(!root||!member||(tab!=='saved'&&!Object.hasOwn(sections,tab)))return;
 const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'مرفوض'};
 const visible=tab==='saved'?posts.filter(p=>p.status==='approved'&&routeOf(p.route_code).key==='jobs'&&jobState?.saved.includes(p.id)):posts.filter(p=>(tab!=='jobs'||jobView!=='saved'||(p.status==='approved'&&jobState?.saved.includes(p.id)))&&(routeOf(p.route_code).key===tab||(tab==='feed'&&p.status==='approved'))&&(tab==='feed'?feedMatch(activeKinds.feed,p.route_code):!activeKinds[tab]||activeKinds[tab]==='all'||activeKinds[tab]===p.route_code));
 root.innerHTML=matching(visible,(p,q)=>find(q,p.author,p.body,routeOf(p.route_code).text)).map(p=>{
 const id=String(p.id);let actions='';
 if(p.status==='rejected'&&p.owner_id===member.id&&/^[a-f0-9-]{36}$/i.test(id))actions='<button type="button" onclick="Support764.open(&quot;'+id+'&quot;)">مراسلة الإدارة لمعرفة سبب الرفض</button>';
 if(/^[a-f0-9-]{36}$/i.test(id)&&p.status==='approved'){
 if(tab==='jobs'||tab==='saved')actions=jobButtons(id);else if(tab==='feed'&&routeOf(p.route_code).key==='jobs')actions='<button onclick="switchJobs(&quot;browse&quot;)">فتح الوظائف والورديات</button>';
 actions+='<button class="alt mini" onclick="Service75.showForm(&quot;report&quot;,&quot;post&quot;,&quot;'+id+'&quot;)">إبلاغ</button>'
 }
 return '<article class="card"><div class="between">'+chip(routeOf(p.route_code).text)+chip(labels[p.status]||'قيد التحقق')+'</div>'+((tab==='jobs'||tab==='saved')?period(slotFor(id)):'')+'<p style="white-space:pre-wrap">'+esc(p.body)+'</p><div class="between"><b>'+esc(p.author)+'</b><small>'+esc(new Date(p.created_at).toLocaleString('ar-SY'))+'</small></div>'+actions+'</article>'
 }).join('')||(tab==='saved'?esc(jobIssue||loadProblem||(jobState?'لا توجد فرص أعضاء محفوظة مطابقة.':'جارٍ تحميل المحفوظات…')):tab==='feed'?'<div class="card muted '+(loadProblem?'':'empty757')+'" role="status">'+esc(loadProblem||('لا توجد منشورات مطابقة ضمن «'+(sections.feed[1][activeKinds.feed]||'الكل')+'».'))+'</div>':el('externalContent')?'':'<div class="card">لا توجد منشورات مطابقة في هذا القسم.</div>')
}
const fields='id,author,body,status,created_at,route_code';
async function reloadPosts(){
 const n=version,r=++revision;if(!member)return;
 try{const rows=await fetchAllPosts(path=>api(path));if(n!==version||r!==revision)return;
 if(rows.some(p=>p.status==='rejected')){
 const mine=await api('/rest/v1/rpc/elixir_support764','POST',{op:'mine',args:{}}).catch(()=>[]);
 if(n!==version||r!==revision)return;
 for(const p of rows)if(p.status==='rejected'&&Array.isArray(mine)&&mine.includes(p.id))p.owner_id=member.id;
 }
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
const Chat=(()=>{
 let peer='',name='',items=[],generation=0,serial=0,history=[],older=false,drafts=new Map(),sending=new Set(),pending=new Map(),inboxLoaded=false;
 const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_chat757','POST',{op,args});
 function reset(){Support764.reset();generation++;serial++;peer=name='';items=[];history=[];older=inboxLoaded=false;drafts.clear();sending.clear();pending.clear();badge()}
 function badge(){
 const total=Support764.unread+items.reduce((sum,r)=>sum+Number(r.unread),0),b=el('unread757');
 if(typeof setMailBadge==='function')setMailBadge(total);
 if(b){b.hidden=!total;b.textContent='الرسائل غير المقروءة · '+total}
 }
 function start(id){
 const p=membersList.find(m=>m.contact===id)||items.find(m=>m.peer===id);
 if(!p)return;
 peer=id;name=p.display_name||p.name||'عضو';history=[];older=false;go('messages')
 }
 function back(){peer=name='';history=[];older=false;go('messages')}
 const stamp=t=>esc(new Date(t).toLocaleString('ar-SY',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Damascus'}));
 function inbox(){
 const q=el('search').value.trim().toLowerCase();
 return items.map(r=>[r,[r.name,r.preview].join(' ').toLowerCase()]).filter(([,s])=>s.includes(q)).map(([r])=>'<button class="thread757" onclick="Chat.start(&quot;'+r.peer+'&quot;)"><b>'+esc(r.name||'عضو')+'</b> '+(r.unread?'<span class="pill">'+Number(r.unread)+' جديدة</span>':'')+'<small>'+stamp(r.sent)+'</small><div>'+esc(r.preview)+'</div></button>').join('')||(!inboxLoaded?'جارٍ تحميل المحادثات…':q?'لا توجد محادثة مطابقة.':'لا توجد محادثات بعد. اختر عضواً من الدليل لبدء محادثة.')
 }
 function page(){
 const header='<div class="between"><h3>'+esc(peer?name:'الرسائل المهنية')+'</h3>'+(peer?'<button class="alt mini" onclick="Chat.back()">كل المحادثات</button>':'<button onclick="go(&quot;people&quot;)">＋ مراسلة عضو</button>')+'</div>';
 return '<section class="card dm757">'+header+'<p class="muted small">عند الحظر تُبلّغ الإدارة بهوية الطرفين دون نصوص. عند الإبلاغ يطّلع المشرف على الرسالة المحددة فقط. تجنّب مشاركة بيانات المرضى والمعلومات الحساسة.</p><div id="dmError" role="status"></div>'+
 (!peer?'<button class="contact764" onclick="Support764.open()">مراسلة الإدارة مباشرة</button><details id="supportBox764" ontoggle="if(this.open)Support764.list()"><summary>رسائل الإدارة ومنشوراتي المرفوضة<span id="supportCount764">'+(Support764.unread?' · '+Support764.unread+' غير مقروءة':'')+'</span></summary><div id="supportList764"></div></details><details ontoggle="if(this.open)Chat.blocked(this.lastElementChild)"><summary style="cursor:pointer;padding:10px">المحظورون</summary><div></div></details><div id="dmInbox">'+inbox()+'</div>':'<div class="between"><button id="dmOld" hidden class="alt mini" onclick="Chat.refresh(true)">رسائل أقدم</button><button id="dmBlock" class="alt mini" hidden></button></div><div id="dmLines" role="log">جارٍ التحميل…</div><div id="dmInfo"></div><form id="dmForm" hidden><label>رسالتك<textarea required maxlength="2000" rows="3" id="dmBody" placeholder="اكتب رسالة…" oninput="Chat.draft(this.value)">'+esc(drafts.get(peer)||'')+'</textarea></label><button type="submit">إرسال</button></form>')+'<button class="alt mini" onclick="Chat.refresh()">تحديث الرسائل</button></section>'
 }
 async function refresh(past=false){
 if(!member||document.hidden)return;
 const seq=++serial,id=peer,inChat=tab==='messages',box=el('dmLines');
 try{
 const list=await rpc('inbox');
 if(seq!==serial||!member)return;
 if(!Array.isArray(list))throw Error();
 items=list;inboxLoaded=true;badge();
 if(!inChat||tab!=='messages'||id!==peer)return;
 if(!id){el('dmInbox').innerHTML=inbox();el('dmError').textContent='';return}
 if(!box||box!==el('dmLines'))return;
 const t=await rpc('thread',{peer:id,before:past?history[0]?.id:null});
 if(seq!==serial||id!==peer||tab!=='messages'||box!==el('dmLines'))return;
 if(past||!history.length||history[0].id>=t.rows[0]?.id)older=t.rows.length===50;
 if(!past&&history.length&&t.rows.length&&!history.some(m=>m.id===t.rows[0].id)){history=[];older=t.rows.length===50}
 history=Array.from(new Map([...history,...t.rows].map(m=>[m.id,m])).values()).sort((a,b)=>a.id-b.id);
 const end=box.scrollHeight-box.scrollTop-box.clientHeight<48,prev=box.scrollHeight;
 const lines=history.map(m=>'<div class="bubble757 '+(m.mine?'mine':'')+'"><b>'+esc(m.mine?'أنت':name)+'</b><div dir="auto">'+esc(m.body)+'</div><small>'+stamp(m.sent)+(m.mine?(m.seen?' · قُرئت':' · أُرسلت'):'')+'</small>'+(m.mine?'':'<button type="button" class="alt mini" onclick="Chat.report('+Number(m.id)+',this)">إبلاغ عن الرسالة</button>')+'</div>').join('')||'ابدأ المحادثة برسالة مهنية.';
 if(box.lastLines!==lines){box.innerHTML=lines;if(past)box.scrollTop+=box.scrollHeight-prev;else if(end||!box.lastLines)box.scrollTop=box.scrollHeight;box.lastLines=lines}
 el('dmOld').hidden=!older;
 const form=el('dmForm'),b=el('dmBlock');
 form.hidden=!t.allowed;form.onsubmit=send;form.querySelector('button').disabled=sending.has(id);
 b.hidden=false;b.textContent=t.blocked?'إلغاء الحظر':'حظر العضو';
 b.onclick=()=>changeBlock(id,t.blocked,b);
 el('dmInfo').textContent=t.allowed?'':t.blocked?'حظرت هذا العضو.':data.profile.privacy==='private'?'فعّل ظهور ملفك للأعضاء للمراسلة.':'المراسلة غير متاحة حالياً.';
 el('dmError').textContent='';
 if(!past&&!document.hidden&&document.hasFocus()&&box.getBoundingClientRect().top<window.innerHeight&&box.getBoundingClientRect().bottom>0&&box.scrollHeight-box.scrollTop-box.clientHeight<48&&history.some(m=>!m.mine&&!m.seen)){
 const through=history.at(-1).id;
 await rpc('read',{peer:id,through});
 if(seq!==serial)return;
 history.forEach(m=>{if(!m.mine)m.seen=true});
 const r=items.find(r=>r.peer===id);if(r){r.unread=0;badge()}
 }
 }catch{if(seq===serial&&el('dmError'))el('dmError').textContent='تعذّر تحديث المحادثات. تحقق من الاتصال ثم أعد المحاولة.'}
 }
 async function send(e){
 e.preventDefault();const id=peer,g=generation,field=el('dmBody'),body=field.value.trim(),btn=e.currentTarget.querySelector('button');
 if(!body||!id||sending.has(id))return;
 const last=pending.get(id),nonce=last?.body===body?last.nonce:crypto.randomUUID();
 pending.set(id,{body,nonce});sending.add(id);btn.disabled=true;
 try{
 if(await rpc('send',{peer:id,body,nonce})!==true)throw Error();
 if(g!==generation)return;
 pending.delete(id);
 if(drafts.get(id)?.trim()===body){drafts.delete(id);if(peer===id&&el('dmBody'))el('dmBody').value=''}
 if(peer===id&&el('dmLines'))el('dmLines').lastLines=null;
 }catch(err){if(g===generation)notify(err.status===429?'انتظر دقيقة قبل إعادة المحاولة.':'تعذّر تأكيد الإرسال. احتفظنا بمسودتك حتى تعيد المحاولة.')}
 finally{if(g===generation){sending.delete(id);btn.disabled=false;refresh()}}
 }
 window.setInterval(()=>{if(member&&!document.hidden)refresh()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 async function changeBlock(id,undo,btn,list){
 if(!confirm(undo?'إلغاء حظر هذا العضو؟ سيظهر رفع الحظر للإدارة.':'إيقاف المراسلة بينكما؟ ستُبلّغ الإدارة بالحظر واسمَي الطرفين دون محتوى المحادثة.'))return;
 const g=generation;btn.disabled=true;
 try{
 await rpc(undo?'unblock':'block',{peer:id});
 if(g!==generation)return;
 notify(undo?'أُلغي الحظر':'تم الحظر وإبلاغ الإدارة');
 if(list)await blocked(list);else await refresh()
 }catch{if(g===generation)notify('تعذّر تحديث الحظر. حاول مجدداً.')}finally{btn.disabled=false}
 }
 async function blocked(box){
 const g=generation;box.textContent='جارٍ التحميل…';
 try{
 const rows=await rpc('blocked');
 if(g!==generation||!box.isConnected)return;
 box.textContent=rows.length?'':'لم تحظر أي عضو.';
 for(const row of rows){
 const line=document.createElement('div'),btn=document.createElement('button');
 line.className='between';line.textContent=row.name||'عضو · '+row.peer.slice(0,8);
 btn.textContent='إلغاء الحظر';btn.className='alt mini';btn.onclick=()=>changeBlock(row.peer,true,btn,box);
 line.append(btn);box.append(line)
 }
 }catch{box.textContent='تعذّر تحميل المحظورين. أغلق القائمة وافتحها مجدداً.'}
 }
 async function report(mid,btn){
 if(!peer||!confirm('إرسال هذه الرسالة وحدها مع اسمَي الطرفين وتاريخها إلى الإدارة للمراجعة؟ لا يؤدي الإبلاغ إلى الحظر تلقائياً.'))return;
 const g=generation;btn.disabled=true;
 try{await rpc('report',{mid,peer});if(g===generation){btn.textContent='تم الإبلاغ';notify('وصل البلاغ إلى الإدارة')}}
 catch{btn.disabled=false;if(g===generation)notify('تعذّر الإبلاغ. حاول مجدداً.')}
 }
 return {badge,reset,page,start,back,refresh,blocked,report,draft:v=>drafts.set(peer,v)}
})();

function resume760(){
 if(!member)return;
 const p=data.profile,join=(xs,sep=' | ')=>xs.filter(Boolean).join(sep);
 const jobs=[...(p.jobs||[])].sort((a,b)=>(+b.from||0)-(+a.from||0)).map(r=>join([join([r.role,r.company,join([r.from,r.to],' – ')]),r.description],'\n'));
 const studies=[join([p.degree,p.university,p.year]),...(p.studies||[]).map(r=>join([r.degree,r.school,r.year]))];
 const fields=[
 ['name','الاسم الكامل',p.name],['title','المسمى المستهدف',p.role],['city','المدينة والدولة',p.city],['email','البريد المهني',member.email],['phone','الهاتف مع رمز البلد',''],
 ['summary','الملخص المهني',p.bio,'Professional Summary'],['work','الخبرة والتدريب العملي',join(jobs,'\n\n')||join([p.role,p.work]),'Professional Experience'],
 ['edu','التعليم',join([...new Set(studies)],'\n'),'Education'],['lic','التراخيص المهنية والشهادات',p.training,'Licenses and Certifications'],
 ['skills','المهارات الفنية',p.skills,'Technical Skills'],['lang','اللغات',p.languages,'Languages'],['job','وصف الوظيفة للمقارنة فقط','','Job description']];
 const input=([k,label,v,long])=>'<label>'+label+(long?'<textarea dir="auto" maxlength="8000" rows="'+(k==='work'?7:3)+'" id="r760'+k+'">'+esc(v||'')+'</textarea>':'<input dir="auto" maxlength="180" id="r760'+k+'" value="'+esc(v||'')+'">')+'</label>';
 modal('<section id="cv760"><div class="between"><h2>سيرتي الذاتية</h2><button class="alt" onclick="closeModal()">إغلاق</button></div><p>عدّل النسخة هنا ثم نزّلها قبل الإغلاق. تغييراتك محلية ومؤقتة. ابدأ بأحدث وظيفة، واكتب جهة العمل والفترة والإنجازات القابلة للقياس دون معلومات مرضى.</p><label>لغة العناوين واتجاه الصفحة (دون ترجمة النص)<select id="rl760"><option value="ar">العربية</option><option value="en">English</option></select></label>'+fields.map(input).join('')+'<div style="background:#edf8f5;padding:16px;border-radius:16px"><strong id="score760" aria-live="polite"></strong><progress id="bar760" max="100"></progress><p>مؤشر إرشادي لاختبار اكتمال النص وتوافقه مع أنظمة ATS، وليس احتمال القبول أو نتيجة فحص من شركة توظيف. تُحسب الجودة من 80 نقطة وتحوّل إلى نسبة عند غياب وصف كافٍ. للمطابقة 20 نقطة عند إدخال وصف كافٍ.</p><div id="advice760"></div></div><p>راجع البيانات واحذف أي عبارة لا تنطبق عليك. عند الطباعة اختر حفظ بصيغة PDF وعطّل رؤوس الصفحة وتذييلاتها.</p><button id="pdf760">طباعة / حفظ PDF</button> <button class="alt" id="txt760">تنزيل نص TXT</button><h3>معاينة السيرة</h3><article id="resume760"></article></section>');
 const get=k=>el('r760'+k).value.trim(),cv=el('cv760');
 const words=s=>[...new Set((s.toLowerCase().normalize('NFKC').replace(/[أإآ]/g,'ا').replace(/[ً-ْ]/g,'').match(/[\p{L}\p{N}]+/gu)||[]).map(w=>w.replace(/^ال(?=.{3})/,'')).filter(w=>w.length>=3&&!/^\p{N}+$/u.test(w)&&!'the for and with from that are you our this will have must job years work required your who has في علي على الى الى عن هذا هذه لدى عمل او خبرة سنوات مطلوب شركة مجال ضمن يجب شرط للعمل تقديم قدرة'.split(' ').includes(w)))];
 function draw(){
 const en=el('rl760').value==='en',preview=el('resume760');
 preview.dir=en?'ltr':'rtl';preview.lang=en?'en':'ar';preview.style.textAlign='start';
 const line=s=>s?'<p>'+esc(s)+'</p>':'';
 preview.innerHTML='<h1>'+esc(get('name'))+'</h1>'+line(get('title'))+line(join([get('city'),get('phone'),get('email')]))+
 fields.slice(5,-1).map(([k,label,,english])=>get(k)?'<h2>'+(en?english:label)+'</h2>'+line(get(k)):'').join('');
 const checks=[
 [5,get('name').split(/\s+/).length>=2,'الاسم الكامل'],[5,get('title').length>=3,'المسمى المستهدف'],
 [5,/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get('email')),'بريد صحيح الصيغة'],[5,/^[+()\d٠-٩ .-]+$/.test(get('phone'))&&get('phone').replace(/[^\d٠-٩]/g,'').length>=8,'رقم هاتف للتواصل'],
 [10,get('summary').length>=65&&get('summary').length<=600,'ملخص من 65 إلى 600 حرف'],
 [10,get('work').length>=65,'تفاصيل الخبرة أو التدريب العملي'],[5,/(?:19|20)\d{2}|[١٢][٠-٩]{3}/.test(get('work')),'تاريخ الخبرة'],
 [5,/\d+\s*(?:%|٪|مرضى|وصفة|طلب|مريض|عبوة|موظف|patients|orders|prescriptions|staff|batches)/i.test(get('work')),'نتائج رقمية موثّقة عند توفرها'],
 [10,get('edu').length>=12,'المؤهل والجهة المانحة'],[10,words(get('skills')).length>=4,'مهارات تخصصية متنوعة'],[5,get('lic').length>=5,'بيانات الترخيص أو الشهادات إن وجدت'],[5,get('lang').length>=3,'اللغات ومستوى الإتقان']];
 const base=checks.reduce((a,[n,ok])=>a+(ok?n:0),0),keys=words(get('job')),have=new Set(words(fields.slice(1,-1).filter(([k])=>!['phone','email','city'].includes(k)).map(([k])=>get(k)).join(' '))),miss=keys.filter(k=>!have.has(k)),match=keys.length>=5;
 const points=match?Math.round(20*(1-miss.length/keys.length)):0,score=match?base+points:Math.round(base*100/80);
 el('score760').textContent=(match?'التوافق التقديري مع الوظيفة':'جاهزية السيرة العامة')+' · '+score+'%';
 el('bar760').value=score;
 el('advice760').innerHTML='الاكتمال '+base+'/80'+(match?' · تطابق الكلمات '+points+'/20 ('+(keys.length-miss.length)+' من '+keys.length+')'+(miss.length?'<p>كلمات غير موجودة، أضف ما يطابق خبرتك فقط — '+esc(miss.slice(0,16).join('، '))+'</p>':''):' · أدخل وصفاً يحوي خمس كلمات دالّة مختلفة على الأقل لتفعيل المطابقة.')+'<ul>'+checks.filter(c=>!c[1]).map(([n,,l])=>'<li>'+l+' (+'+n+')</li>').join('')+'</ul>'
 }
 cv.oninput=()=>{cv.dataset.dirty="yes";draw()};el('rl760').onchange=draw;draw();
 el('pdf760').onclick=()=>window.print();
 el('txt760').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+el('resume760').innerText],{type:'text/plain;charset=utf-8'}));a.download='Elixir-CV.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
}
start();

