import { byId,esc } from '../core/dom.js';
import { openModal,closeModal,notify } from '../core/overlay.js';
import { api,epoch,report } from './session.js';
import { labels,fields,readTerms,problem,digits } from '../shared/terms86.js';
const rpc=(op,payload={})=>api('/rest/v1/rpc/elixir_match86','POST',{op,payload});
export async function configureMatch(row){
 const session=epoch;
 openModal('<p id="wait86">جارٍ جلب الإعدادات…</p>');
 const waiting=byId('wait86');
 try{
  const {settings,entries}=await rpc('admin');
  if(session!==epoch||!waiting.isConnected)return;
  const entry=entries[row?.ref];
  openModal(`<form id="config86"><h2>${row?esc(row.title):'أوزان المطابقة'}</h2>
   ${row?`<p>${esc(row.summary)}</p>${fields('ad',entry?.terms,row.kind==='shift'?'post':'external')}
   <p>أدخل الشروط الموثقة فقط. ينعكس التعديل على ترتيب الفرص المنشورة دون تغيير النص أو حالة النشر.</p>`:
   `<p>يسري التعديل على جميع الأعضاء عند التحديث. المجموع المطلوب 100٪.</p>${Object.entries(labels).map(([key,title])=>`<label>${title} ٪<input id="w${key}" required inputmode="numeric" maxlength="2" value="${Number(settings.weights[key])}"></label>`).join('')}`}
   <p id="issue86" role="alert"></p><button type="submit">حفظ</button> <button type="button" data-act="close">إلغاء</button></form>`);
  const form=byId('config86'),error=byId('issue86');
  form.onsubmit=async ev=>{
   ev.preventDefault();
   let payload;
   if(row){
    const terms=readTerms('ad');
    if(problem(terms))return void(error.textContent=problem(terms));
    if(terms.contract==='shift')return void(error.textContent='هذا الإعلان مصنّف كوظيفة. راجع تصنيفه أولاً.');
    payload={terms,ref:row.ref,revision:entry?.revision||0};
   }else{
    const weights=Object.fromEntries(Object.keys(labels).map(k=>[k,Number(digits(byId('w'+k).value))]));
    const nums=Object.values(weights);
    if(nums.some(v=>!Number.isInteger(v)||v<1)||nums.reduce((a,b)=>a+b,0)!==100)return void(error.textContent='أدخل أعداداً صحيحة موجبة مجموعها 100.');
    payload={weights,revision:settings.revision};
   }
   ev.submitter.disabled=true;
   try{
    await rpc(row?'annotate':'weights',payload);
    if(session!==epoch)return;
    if(form.isConnected)closeModal();
    notify('حُفظت إعدادات المطابقة');
   }catch(ex){
    if(session!==epoch)return;
    if(ex.status===401)report(ex);
    error.textContent=ex.status===409?'تغيّرت الإعدادات. أغلق النافذة وافتحها مجدداً.':'تعذّر الحفظ. تحقق من الحقول والاتصال.';
   }finally{ev.submitter.disabled=false;}
  };
 }catch(ex){
  if(session!==epoch)return;
  if(ex.status===401)report(ex);
  waiting.textContent='تعذر تحميل الإعدادات. تحقق من الاتصال والصلاحية.';
 }
}
