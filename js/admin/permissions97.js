import {byId,esc,button} from '../core/dom.js';
import {openModal,closeModal,notify} from '../core/overlay.js';
import {api,epoch} from './session.js';
import {stampOf} from '../shared/time.js';

const options=[
 ['posts','إرسال منشورات للمراجعة في الأقسام غير الوظيفية'],
 ['jobs','إرسال فرص العمل والورديات والتدريب للمراجعة'],
 ['apply','التقديم على الفرص مع سيرة ذاتية أو بدونها'],
 ['relief','إرسال دعوات لبديل أو لوردية طارئة'],
 ['chat','إرسال رسائل خاصة للأعضاء'],
 ['links','إرسال طلبات تواصل مهني']
];

export async function permissions97(member){
 if(!member || member.admin)return;
 const session=epoch;
 openModal('<section id="rights97">جارٍ تحميل الصلاحيات…</section>');
 const root=byId('rights97');
 const current=()=>session===epoch&&root.isConnected;
 const call=data=>api('/rest/v1/rpc/elixir_permissions97','POST',{target:member.id,...data});
 const cancel=button('إلغاء','closeModal');
 try{
  const state=await call({});
  if(!current())return;
  if(!Array.isArray(state.blocked)||!Number.isInteger(state.rev))throw Error();
  root.innerHTML=`<h2>صلاحيات ${esc(member.name)}</h2><small dir="ltr">${esc(member.id.slice(0,8))}</small>
   <p>علامة الاختيار تسمح بالإجراء ضمن قواعد التطبيق. إزالة العلامة توقف الإجراء الجديد فقط. تبقى البلاغات ومراسلة الإدارة والطلبات السابقة متاحة.</p>
   ${state.rev?`<p class="notice">آخر تعديل · ${esc(stampOf(state.changed))}<br>${esc(state.reason)}</p>`:''}
   <form><fieldset><legend>الخدمات المسموحة</legend>
   ${options.map(([key,label])=>`<label class="check"><input type="checkbox" value="${key}" ${state.blocked.includes(key)?'':'checked'}>${label}</label>`).join('')}
   </fieldset>
   <button type="button" class="alt mini" id="restore97">السماح بكل الخدمات</button>
   <label>سبب التغيير للسجل الداخلي<textarea required minlength="3" maxlength="300" rows="2" placeholder="دون معلومات شخصية حساسة"></textarea></label>
   <p role="status"></p><div class="row"><button type="submit" disabled>حفظ الصلاحيات</button>${cancel}</div></form>`;
  const form=root.querySelector('form'), save=form.querySelector('[type=submit]'), info=form.querySelector('[role=status]');
  const boxes=[...form.querySelectorAll('input')], note=form.querySelector('textarea');
  const changes=()=>boxes.filter(b=>b.checked===state.blocked.includes(b.value));
  function update(){
   const delta=changes();
   save.disabled=!delta.length||note.value.trim().length<3;
   info.textContent=delta.map(b=>(b.checked?'سماح · ':'إيقاف · ')+b.parentNode.textContent).join('، ')||'لا تغييرات';
  }
  form.oninput=update;
  byId('restore97').onclick=()=>{boxes.forEach(b=>b.checked=true);update();};
  form.onsubmit=async event=>{
   event.preventDefault();
   if(save.disabled||!current())return;
   const disabled=boxes.filter(b=>!b.checked).map(b=>b.value);
   [...form.elements].forEach(b=>b.disabled=true);
   info.textContent='جارٍ الحفظ…';
   try{
    const result=await call({expected:state.rev,disabled,note:note.value.trim()});
    if(!current())return;
    if(result?.rev!==state.rev+1)throw Error();
    closeModal();notify('حُفظت صلاحيات '+member.name);
   }catch(error){
    if(!current())return;
    info.textContent=error.status===409?'تغيّرت الصلاحيات في جلسة أخرى. أعد فتحها لمراجعتها.':'تعذّر تأكيد الحفظ. أعد فتح الصلاحيات للتحقق.';
    form.querySelector('[data-click=closeModal]').disabled=false;
   }
  };
 }catch{
  if(current())root.innerHTML='<p role="alert">تعذّر تحميل الصلاحيات. أعد فتح النافذة للمحاولة.</p>'+cancel;
 }
}
