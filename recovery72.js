(()=>{
'use strict';
const get=id=>document.getElementById(id), cfg=window.ELIXIR||{};
const hash=new URLSearchParams(location.hash.slice(1)), q=new URLSearchParams(location.search);
const recovery=hash.get('type')==='recovery'||q.get('type')==='recovery'||[hash,q].some(p=>p.get('error_code')==='otp_expired');
let token=recovery?hash.get('access_token'):null;
if(recovery){
 window.elixirRecovering=true;
 history.replaceState(null,'',location.pathname);
}
const style=document.createElement('style');
style.textContent=`
#reset72{box-sizing:border-box;width:min(92vw,420px);max-height:92dvh;border:0;border-radius:22px;padding:24px;color:#143838;background:white;box-shadow:0 12px 40px #002b2b35;text-align:right;font:16px/1.65 system-ui}
#reset72::backdrop{background:#002e30aa}
#reset72 h2{margin:0;color:#006e65;font-size:22px}
#reset72 p{margin:10px 0;overflow-wrap:anywhere}
#reset72 input{box-sizing:border-box;width:100%;margin:4px 0 12px;padding:12px;border:1px solid #9bbfba;border-radius:10px;font-size:16px}
#reset72 button,#reset72 a{box-sizing:border-box;display:block;width:100%;border-radius:11px;text-align:center;padding:11px;margin:9px 0;background:#087f78;color:white;text-decoration:none;font:bold 16px system-ui}
#reset72 button:disabled{opacity:.55}
#reset72 .quiet,#login .quiet{display:block;color:#07695f;background:transparent;text-decoration:underline;border:0;font:inherit;padding:8px 0;margin:3px 0;cursor:pointer}
#reset72 .err{color:#a02b20}
`;
document.head.append(style);
const dlg=document.createElement('dialog');
dlg.id='reset72';dlg.dir='rtl';dlg.setAttribute('aria-labelledby','title72');document.body.append(dlg);
function toggle(input,others=[]){
 const b=document.createElement('button');b.type='button';b.className='quiet';b.textContent='إظهار كلمة المرور';
 b.onclick=()=>{const show=input.type==='password';for(const el of [input,...others])el.type=show?'text':'password';b.textContent=show?'إخفاء كلمة المرور':'إظهار كلمة المرور'};
 input.after(b)
}
toggle(get('pass'));
const forgot=document.createElement('button');forgot.type='button';forgot.className='quiet';forgot.textContent='نسيت كلمة المرور؟';forgot.onclick=ask;get('login').append(forgot);
const home='https://elixir-society.elixir-culture26.workers.dev/';
let busy=false;
function close(){if(busy)return;token=null;dlg.close();dlg.replaceChildren();if(recovery)location.replace(location.pathname)}
dlg.oncancel=e=>{e.preventDefault();close()};
function view(title,body){
 dlg.innerHTML='<h2 id="title72" tabindex="-1"></h2>'+body+'<p class="err" role="alert" id="err72"></p><button class="quiet" type="button" id="back72">العودة لتسجيل الدخول</button>';
 get('title72').textContent=title;get('back72').onclick=close;
 if(!dlg.open)dlg.showModal();get('title72').focus()
}
async function auth(path,method,data,bearer){
 const headers={apikey:cfg.publishableKey,'Content-Type':'application/json'};
 if(bearer)headers.Authorization='Bearer '+bearer;
 const r=await fetch(cfg.url.replace(/\/$/,'')+'/auth/v1/'+path,{method,headers,body:data?JSON.stringify(data):undefined,cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
 const result=await r.json().catch(()=>({}));
 if(!r.ok)throw {status:r.status,code:result.error_code};
 return result
}
function action(fn){
 get('form72').onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const b=get('send72');busy=b.disabled=true;get('err72').textContent='جارٍ تنفيذ الطلب…';
 try{await fn()}catch(err){
 if(token&&[401,403].includes(err.status))return expired();
 get('err72').textContent=err.status===429?'طلبات كثيرة. انتظر قليلاً ثم حاول مجدداً.':err.code==='same_password'?'اختر كلمة مختلفة عن السابقة.':err.code==='weak_password'?'اختر كلمة أطول تجمع حروفاً وأرقاماً ورموزاً.':err.status?'تعذّر إتمام الطلب. تحقق من البيانات أو اطلب رابطاً جديداً.':'تعذّر تأكيد النتيجة. تحقق من اتصالك ومن بريدك قبل المحاولة مجدداً.'
 }finally{busy=b.disabled=false}
 }
}
function ask(){
 token=null;
 view('استعادة كلمة المرور','<p>أدخل بريد حسابك في Elixir وسنرسل إليه رابطاً لتعيين كلمة مرور جديدة.</p><form id="form72"><label for="email72">البريد الإلكتروني</label><input id="email72" type="email" dir="ltr" autocomplete="email" required><button id="send72">إرسال رابط الاستعادة</button></form>');
 get('email72').value=get('mail').value.trim();
 action(async()=>{
 await auth('recover?redirect_to='+encodeURIComponent(home),'POST',{email:get('email72').value.trim()});
 view('تحقّق من بريدك','<p>إذا كان البريد مسجلاً، سيصلك رابط الاستعادة. افتح أحدث رسالة وتحقق من مجلد الرسائل غير المرغوب فيها. لا تشارك الرابط مع أحد.</p>')
 })
}
function expired(){
 token=null;view('تعذّر استخدام الرابط','<p>قد يكون الرابط ناقصاً أو منتهي الصلاحية أو سبق استخدامه.</p><button id="again72">طلب رابط جديد</button>');get('again72').onclick=ask
}
async function change(){
 if(!token||hash.has('error')||q.has('error'))return expired();
 view('التحقق من الرابط','<p>يرجى الانتظار…</p>');
 let user;
 try{user=await auth('user','GET',null,token);if(!user.email)return expired()}
 catch(e){if(!token)return;if([401,403].includes(e.status))return expired();view('تعذّر التحقق من الرابط','<button id="retry72">إعادة المحاولة</button>');get('retry72').onclick=change;return}
 if(!token)return;
 view('تعيين كلمة مرور جديدة','<p>تأكد أن هذا بريدك قبل المتابعة</p><p id="who72" dir="ltr"></p><form id="form72"><label for="new72">كلمة جديدة من 12 محرفاً على الأقل</label><input id="new72" type="password" dir="ltr" minlength="12" autocomplete="new-password" required><label for="repeat72">تأكيد كلمة المرور</label><input id="repeat72" type="password" dir="ltr" autocomplete="new-password" required><button id="send72">حفظ كلمة المرور</button></form>');
 get('who72').textContent=user.email;
 toggle(get('repeat72'),[get('new72')]);
 action(async()=>{
 const password=get('new72').value;
 if(Array.from(password).length<12){get('err72').textContent='اختر 12 محرفاً على الأقل.';return}
 if(password!==get('repeat72').value){get('err72').textContent='كلمتا المرور غير متطابقتين.';return}
 const updated=await auth('user','PUT',{password},token);
 if(!updated.id||updated.id!==user.id)throw Error();
 auth('logout?scope=local','POST',null,token).catch(()=>{});token=null;
 view('تم تغيير كلمة المرور','<p>سجّل الدخول بكلمة المرور الجديدة.</p><a href="/admin/">دخول الإدارة</a><a href="/">دخول الأعضاء</a>');
 get('back72').hidden=true
 })
}
if(recovery)change()
})();
