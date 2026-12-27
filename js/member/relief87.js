import {button,esc,byId,chip} from '../core/dom.js';
import {period} from '../shared/time.js';
import {digits,problem} from '../shared/terms86.js';

export let requests=[];
export const resetRelief=()=>{requests=[];};
export function setRelief(rows){
 if(!Array.isArray(rows))throw Error('missing');
 requests=rows;
}
export function booked(){return requests.filter(x=>x.state==='accepted');}
export function conflict(slot){
 return booked().some(x=>!x.outgoing&&Date.parse(x.starts)<Date.parse(slot.ends)&&Date.parse(x.ends)>Date.parse(slot.starts));
}
const states={pending:'بانتظار الرد',accepted:'مثبّتة',declined:'مرفوضة',cancelled:'ملغاة',expired:'انتهى وقت الرد'};
const action=(text,x,extra,primary=false)=>button(text,'reliefAct',{arg:x.id,extra,cls:primary?'mini':'alt mini'});
const wage=x=>Number(x.pay).toLocaleString('en-US')+' '+(x.currency==='USD'?'دولار':'ل.س')+' للوردية';
export function reliefCard(x){
 const incoming=!x.outgoing&&x.state==='pending'&&x.future;
 return `<article class="card"><div class="row">${x.urgent?chip('طارئة','late'):''}${chip(states[x.state])}${x.unread?chip('جديد'):''}</div>
 <h3>${x.outgoing?'البديل المطلوب':'طلب من'} · ${esc(x.name)}</h3>
 ${period(x)}<p>${esc(x.area)} · ${esc(x.location)}</p><b>${wage(x)}</b>
 <div class="row">${incoming?action('قبول وتثبيت',x,'accept',true)+action('رفض',x,'decline'):''}
 ${x.future&&(x.state==='accepted'||x.outgoing&&x.state==='pending')?action(x.state==='pending'?'سحب الدعوة':'إلغاء الوردية',x,'cancel'):''}
 ${action('مراسلة',x,'chat')}</div></article>`;
}
export function inbox(){
 const waiting=requests.filter(r=>!r.outgoing&&r.state==='pending');
 const rest=requests.filter(r=>!waiting.includes(r)).sort((a,b)=>b.changed.localeCompare(a.changed));
 return `<div class="row"><h3>دعوات البديل · بتوقيت دمشق</h3>${button('تحديث','reliefAct',{extra:'list'})}
 ${requests.some(x=>x.unread)?button('تحديد كمقروء','reliefAct',{extra:'seen'}):''}</div>
 <p>القبول يثبّت الوردية في المفكرتين ويرفض الدعوات المتداخلة الواردة إليك تلقائياً. يمكن الإلغاء قبل البداية.</p>
 ${waiting.length?'<h3>بانتظار ردّك</h3>'+waiting.map(reliefCard).join(''):''}
 <h3>طلباتي وبقية الدعوات</h3>${rest.map(reliefCard).join('')||'<p>لا توجد طلبات أخرى.</p>'}`;
}
export function offerInputs(){
 return `<h3>تفاصيل الدعوة</h3><label>اسم الصيدلية والعنوان<input id="relLoc" maxlength="160" placeholder="اسم الصيدلية، الشارع وأقرب نقطة معروفة"></label>
 <div class="pair"><label>أجر الوردية كاملاً<input id="relPay" inputmode="decimal" maxlength="15" dir="ltr"></label>
 <label>العملة<select id="relCurrency"><option value="SYP">ليرة سورية</option><option value="USD">دولار</option></select></label></div>
 <label><input id="relUrgent" type="checkbox"> وردية طارئة · أولوية في صندوق الدعوات</label>
 <small>يمكن البحث أولاً. العنوان والأجر مطلوبان عند الدعوة ويظهران للمدعو. أرسل دعوة واحدة للموعد وانتظر الرد أو اسحبها.</small>`;
}
export function invitePayload(worker,criteria){
 const p={...criteria,worker,location:byId('relLoc').value.trim(),pay:digits(byId('relPay').value),currency:byId('relCurrency').value,urgent:byId('relUrgent').checked};
 if(p.location.length<3||problem(p)||!(Number(p.pay)>0))return null;
 return p;
}
export const describe=(x,name)=>`دعوة ${name}${x.urgent?' لوردية طارئة':''} في ${x.area} · ${x.location}\n${x.date}  ${x.start} – ${x.end} بتوقيت دمشق\n${wage(x)}؟`;
