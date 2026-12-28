import {esc} from '../core/dom.js';
import {parseContact,parsePhone} from './phone.js';

const schema = {
 job: ['الدوام','الشروط','الأجر'],
 shift: ['موعد الوردية','الشروط','الأجر'],
 investment: ['المساحة','التجهيزات','السعر','الشروط']
};
export const isOffer = kind => Object.hasOwn(schema,kind);
const channels = ['غير محدد','واتساب','تلغرام','واتساب وتلغرام','اتصال فقط'];
const fields = kind => ['عن الفرصة',...schema[kind],'ملاحظات','المنطقة','العنوان','وسيلة التواصل'];
const unique = values => [...new Set(values.filter(Boolean))].join(' · ');
const compact = value => String(value||'').replace(/\s+/g,' ').trim();

// Keep the existing summary format readable in exports and older clients.
export function unpack(row) {
 const result = {}, notes=[];
 const keys=fields(row.kind);
 const aliases={'الموقع':'العنوان','الراتب':'الأجر','المتطلبات':'الشروط','المساحة المعلنة':'المساحة','السعر المطلوب':'السعر','وصف الفرصة':'عن الفرصة'};
 for(const line of String(row.summary||'').split(/\r?\n/).map(compact)){
  if(!line||line===row.title||line===row.area||/^(إعلان توظيف|فرصة عمل|تفاصيل الصيدلية|التواصل|هاتف|شروط العمل|للاستفسار والتواصل الجدي)$/.test(line))continue;
  if(/^(تواصل معنا.*لنشر|لنشر فرص العمل|تابعونا|راسلنا لنشر|للمهتمين بالتقديم والاستفسار، يرجى$)/.test(line))continue;
  const m=line.match(/^([^:：]{2,28})\s*[:：]\s*(.+)$/);
  let key=m?.[1].trim();
  if(Object.hasOwn(aliases,key))key=aliases[key];
  if(row.kind==='shift'&&key==='الدوام')key='موعد الوردية';
  if(m&&keys.includes(key))result[key]=unique([result[key],m[2]]);
  else notes.push(line);
 }
 result['عن الفرصة'] ||= notes.shift()||row.title;
 result['ملاحظات']=unique([result['ملاحظات'],...notes]);
 result['المنطقة'] ||= row.area||'';
 if(!channels.includes(result['وسيلة التواصل']))result['وسيلة التواصل']=channels[0];
 return result;
}

function contact(number,channel){
 const phone=parseContact(number);
 if(!phone)return '<p class="muted">لم يُذكر رقم مباشر. راجع المصدر للتواصل.</p>';
 const label=phone.startsWith('+963')?'0'+phone.slice(4):phone;
 const mobile=parsePhone(phone),digits=phone.slice(1);
 const link=(name,url)=>`<a class="button alt mini" target="_blank" rel="noopener noreferrer" href="${url}">${name}</a>`;
 const generic=channel===channels[0];
 const call=generic||channel==='اتصال فقط'||!mobile;
 const numberText=`<bdi dir="ltr">${label}</bdi>`;
 return `<div class="row contact">${call?`<a class="button mini" href="tel:${phone}">اتصال ${numberText}</a>`:numberText}
 ${mobile&&(generic||channel.includes('واتساب'))?link('واتساب','https://wa.me/'+digits):''}
 ${mobile&&(generic||channel.includes('تلغرام'))?link('تلغرام','https://t.me/+'+digits):''}</div>${generic&&mobile?'<small>لم يحدّد المعلن تطبيقًا للتواصل. قد لا يكون الرقم مسجّلًا في كليهما.</small>':''}`;
}

export function offerHTML(row){
 const data=unpack(row);
 const facts=fields(row.kind).slice(1,-1).map(key=>{
  const value=data[key]||(key==='المنطقة'?'غير محددة':'');
  return value?`<div class="fact"><b>${key}</b><span dir="auto">${esc(value)}</span></div>`:'';
 }).join('');
 const title=compact(row.title);
 const description=compact(data['عن الفرصة']);
 return `<h3>${esc(title)}</h3>${description!==title?`<p><b>عن الفرصة</b> · ${esc(description)}</p>`:''}${facts}<b>التواصل</b>${contact(row.phone,data['وسيلة التواصل'])}`;
}

export function offerEditor(row){
 const data=unpack(row);
 return `<fieldset data-offer="${esc(row.id)}"><legend>صياغة الفرصة</legend>
 <small>اكتب وصفًا موجزًا بكلماتك. اترك التفاصيل غير المذكورة فارغة وتحقّق أن الرقم يخصّ المعلن، لا إدارة المجموعة.</small>
 ${fields(row.kind).map(key=>{
 const name=`data-part="${key}"`, value=esc(data[key]);
 if(key==='وسيلة التواصل')return `<label>${key}<select ${name}>${channels.map(c=>`<option ${c===value?'selected':''}>${c}</option>`).join('')}</select></label>`;
 return `<label>${key}${['عن الفرصة','ملاحظات'].includes(key)?`<textarea rows="3" maxlength="800" ${name}>${value}</textarea>`:`<input maxlength="${key==='المنطقة'?90:300}" ${name} value="${value}">`}</label>`;
 }).join('')}</fieldset>`;
}

export function serialize(kind,data){
 return fields(kind).filter(k=>compact(data[k])&&data[k]!==channels[0]).map(k=>k+': '+compact(data[k])).join('\n');
}
export function readOffer(row,root,title,phone){
 const data=Object.fromEntries(Array.from(root.querySelectorAll('[data-part]'),el=>[el.dataset.part,compact(el.value)]));
 const summary=serialize(row.kind,data);
 let issue='';
 if(title.length<4||data['عن الفرصة'].length<8||data['عن الفرصة']===title)issue='ضع عنوانًا قصيرًا ووصفًا مستقلًا للفرصة من 8 أحرف على الأقل.';
 else if(!data['المنطقة']||data['المنطقة']==='سوريا')issue='حدّد المنطقة أو اكتب «غير محددة» إن لم ترد في المصدر.';
 else if(summary.length>800)issue='اختصر الحقول إلى 800 حرف مع عناوينها.';
 else if(![channels[0],'اتصال فقط'].includes(data['وسيلة التواصل'])&&!parsePhone(phone))issue='يتطلب تطبيق المراسلة رقم جوال صالحًا.';
 return {summary,issue,html:offerHTML({...row,title,phone,summary})};
}
