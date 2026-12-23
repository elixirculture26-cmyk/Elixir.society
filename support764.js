'use strict';
const Support764=(()=>{
 const $=id=>document.getElementById(id),admin=!!$('panel');
 let generation=0,serial=0,countId=0,total=0,offset=0,dialog=null,timer;
 const rpc=(op,args={})=>(admin?request:api)('/rest/v1/rpc/elixir_support764','POST',{op,args:{...args,admin}});
 const when=t=>new Date(t).toLocaleString('ar-SY',{timeZone:'Asia/Damascus',dateStyle:'short',timeStyle:'short'});
 function node(parent,tag,text,cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e
 }
 function button(parent,text,fn,cls='alt mini'){
 const b=node(parent,'button',text,cls);b.type='button';b.onclick=fn;return b
 }
 function reset(){
 generation++;serial++;countId++;total=offset=0;clearInterval(timer);
 if(dialog)dialog.close();dialog=null;
 if($('supportList764'))$('supportList764').replaceChildren();
 if($('supportCount764'))$('supportCount764').textContent='';
 }
 async function count(){
 if(document.hidden||!(admin?token:member))return;
 const n=++countId;
 try{
 const value=await rpc('count');
 if(n!==countId)return;
 total=Number(value)||0;
 if(!admin)Chat.badge();
 if($('supportCount764'))$('supportCount764').textContent=total?' · '+total+' غير مقروءة':'';
 }catch{if(n===countId&&$('supportCount764'))$('supportCount764').textContent=' · تعذّر تحديث العدد'}
 }
 function start(){
 reset();count();timer=setInterval(()=>{count();if(!document.hidden&&!dialog&&$('supportBox764')?.open)list(offset)},20000)
 }
 async function list(skip=0){
 const box=$('supportList764'),n=++serial;if(!box)return;
 offset=skip;
 if(!box.childElementCount)box.textContent='جارٍ التحميل…';
 try{
 const rows=await rpc('list',{offset});
 if(n!==serial||box!==$('supportList764'))return;
 box.textContent=rows.length?'':skip?'انتهت القائمة.':admin?'لم تصل رسائل بعد.':'لا توجد استفسارات أو منشورات مرفوضة بعد.';
 for(const r of rows){
 const title=r.post?'استفسار عن الرفض · '+(r.title||r.post.slice(0,8)):'مراسلة عامة';
 const b=button(box,'',()=>open(r.post,r.owner,r.name,false),'row764');
 node(b,'strong',(admin?(r.name||'عضو')+' · '+r.owner.slice(0,8)+' — ':'')+title);
 if(r.unread)node(b,'b',' · '+r.unread+' جديدة').style.color='#b71e41';
 node(b,'div',r.preview||'استفسر عن سبب الرفض');
 if(r.sent)node(b,'small',when(r.sent))
 }
 if(skip)button(box,'السابق',()=>list(skip-40));
 if(rows.length===40)button(box,'التالي',()=>list(skip+40))
 }catch{if(n===serial)box.textContent='تعذّر تحميل الاستفسارات. أعد فتح القائمة.'}
 }
 function open(post=null,owner=null,name='',prefill=true){
 if(dialog||!(admin?token:member))return;
 const g=generation,d=dialog=document.createElement('dialog'),args={post,owner};
 d.className='support764';d.dir='rtl';document.body.append(d);
 const top=node(d,'div','','between');
 node(top,'h3',admin?'الرد على '+(name||'العضو'):(post?'استفسار عن سبب الرفض':'مراسلة الإدارة'));
 button(top,'إغلاق',()=>close());
 const help=node(d,'small',admin?'يظهر ردّك باسم إدارة Elixir.':'يقرأ فريق الإدارة هذه المراسلة. تجنّب إرفاق بيانات المرضى.');
 const subject=node(d,'details','');subject.hidden=true;
 node(subject,'summary','عرض المنشور المرتبط');const detail=node(subject,'p','');
 const older=button(d,'رسائل أقدم',()=>load(true));older.hidden=true;
 const log=node(d,'div','جارٍ التحميل…','log764');log.setAttribute('role','log');
 const form=node(d,'form',''),label=node(form,'label',admin?'رد الإدارة':'رسالتك'),input=node(label,'textarea','');
 if(!admin&&!post&&prefill==='delete77')input.value='أطلب حذف حسابي. يرجى توضيح ما سيُحذف وما سيُحتفظ به والتحقق من هويتي قبل التنفيذ.';
 input.rows=3;input.required=true;input.maxLength=2000;
 const question='مرحباً، ما سبب رفض هذا المنشور؟ وما التعديلات المطلوبة لإعادة تقديمه؟';
 const status=node(form,'div','');status.setAttribute('role','status');
 const send=node(form,'button',admin?'إرسال الرد':'إرسال إلى الإدارة');send.type='submit';send.disabled=true;
 button(form,'تحديث',()=>load());
 let seq=0,first=true,rows=[],pending=null,busy=false,seen=0;
 const current=()=>g===generation&&dialog===d;
 function close(){if(!busy&&(!input.value.trim()||input.value===question||confirm('إغلاق الرسالة دون إرسال التعديلات؟')))d.close()}
 d.oncancel=e=>{e.preventDefault();close()};
 const poll=setInterval(()=>{if(current()&&!document.hidden)load()},15000);
 d.onclose=()=>{clearInterval(poll);d.remove();if(!current())return;dialog=null;count();if($('supportBox764')?.open)list(0)};
 async function read(){
 const last=rows.at(-1)?.id;
 if(!current()||!last||last<=seen||document.hidden||!document.hasFocus()||log.scrollHeight-log.scrollTop-log.clientHeight>32)return;
 seen=last;
 try{await rpc('read',{...args,through:last});if(current())count()}catch{seen=0}
 }
 log.onscroll=read;
 async function load(past=false){
 const n=++seq;
 try{
 const t=await rpc('thread',{...args,before:past?rows[0]?.id:null});
 if(!current()||n!==seq)return;
 if(first&&post){
 subject.hidden=false;detail.textContent=t.subject||'المنشور لم يعد متاحاً';
 if(!admin&&prefill&&!t.rows.length&&!input.value)input.value=question;
 }
 if(first||past)older.hidden=t.rows.length<60;
 const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<32,prev=log.scrollHeight;
 if(first||past||rows.at(-1)?.id!==t.rows.at(-1)?.id){
 rows=Array.from(new Map([...rows,...t.rows].map(r=>[r.id,r])).values()).sort((a,b)=>a.id-b.id);
 log.textContent=rows.length?'':'اكتب رسالتك أدناه، وسيظهر الرد هنا.';
 for(const row of rows){
 const line=node(log,'div','',row.staff===admin?'mine764':'');
 node(line,'small',(row.staff?'إدارة Elixir':admin?name||'العضو':'أنت')+' · '+when(row.sent));
 node(line,'div',row.body).dir='auto'
 }
 if(past)log.scrollTop+=log.scrollHeight-prev;else if(first||atEnd)log.scrollTop=log.scrollHeight
 }
 first=false;send.disabled=busy;help.title='';read()
 }catch{if(current()&&n===seq)status.textContent='تعذّر تحديث الاستفسار. تحقق من الاتصال واضغط تحديث.'}
 }
 form.onsubmit=async e=>{
 e.preventDefault();const body=input.value.trim();if(first||busy||!body)return;
 if(pending?.body!==body)pending={body,nonce:crypto.randomUUID()};
 busy=send.disabled=input.disabled=true;status.textContent='جارٍ الإرسال…';
 try{
 await rpc('send',{...args,...pending});if(!current())return;
 pending=null;input.value='';status.textContent='تم الإرسال.';log.scrollTop=log.scrollHeight;await load()
 }catch{if(current())status.textContent='تعذّر تأكيد الإرسال. احتفظنا بالنص لإعادة المحاولة.'}
 finally{busy=send.disabled=input.disabled=false}
 };
 d.showModal();load()
 }
 return {open,list,start,reset,count,get unread(){return total}}
})();
