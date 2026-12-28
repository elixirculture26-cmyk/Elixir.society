import {api,onEnter,onLeave,epoch,signedIn} from './session.js';
import {byId,esc,isId} from '../core/dom.js';
import {host} from '../core/host.js';
import {actions} from '../core/actions.js';
import {notify} from '../core/overlay.js';
import {meterHTML,remainingTime,budget} from './aiMeter.js';

const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_editor101','POST',{op,args});
let stats,interval,deadline=0,next=0,serial=0;
const labels={description:'عن الفرصة',area:'المنطقة',address:'العنوان',schedule:'الدوام',requirements:'الشروط',pay:'الأجر',size:'المساحة',equipment:'التجهيزات',price:'السعر'};
const label=(key,kind)=>key==='schedule'&&kind==='shift'?'موعد الوردية':labels[key];
function proposal(id,version){
 const p=stats?.proposals?.[id];
 if(!p||p.version!==version)return null;
 return p;
}
function suggestions(id,version,kind){
 const p=proposal(id,version);
 if(!p)return '';
 const disabled=!stats.enabled||budget(stats).stopped||stats.daily.busy;
 const btn=(act,text,off=false)=>`<button type="button" class="alt mini" data-click="${act}" data-arg="${esc(id)}" ${off?'disabled':''}>${text}</button>`;
 let body='';
 if(p.state==='ready'&&p.data){
  const flags=(p.flags||[]).map(k=>k==='investment'?'تحقّق من الملكية وشروط الاستثمار':label(k,kind)).filter(Boolean);
  body=`<h4>مقترح المحرّر الذكي</h4><strong>${esc(p.data.title)}</strong>
   ${Object.keys(labels).filter(k=>p.data[k]).map(k=>`<div class="fact"><b>${label(k,kind)}</b><span>${esc(p.data[k])}</span></div>`).join('')}
   ${flags.length?'<p class="error">راجع · '+esc(flags.join('، '))+'</p>':''}
   <small>قارن المقترح بالمصدر وتحقق من المبلغ والموعد والرقم. لا يتغيّر النص المحفوظ حتى تضغط حفظ التحرير.</small>
   ${btn('aiFill','استخدام المقترح في الحقول')}`;
 }else if(p.state)body='<p>'+(stats.daily.busy&&['waiting','running'].includes(p.state)?'جارٍ تجهيز المقترح…':'لم تكتمل الصياغة. راجع النص الأصلي.')+'</p>';
 return body+btn('aiQueue',p.state?'إعادة الصياغة':'اقتراح صياغة',disabled)+btn('aiUpdate','تحديث');
}
function paint(){
 byId('aiMeter').innerHTML=meterHTML(stats);
 byId('aiSwitch').textContent=stats.enabled?'إيقاف المعالجة':'تفعيل المعالجة';
 byId('aiSwitch').disabled=false;
 for(const el of document.querySelectorAll('[data-ai-item]')){
  el.innerHTML=suggestions(el.dataset.aiItem,el.dataset.version,el.dataset.kind);
 }
}
async function refresh(op='status',args={}){
 if(!signedIn())return;
 const n=++serial;
 next=Date.now()+60000;
 try{
  const result=await rpc(op,args);
  if(n!==serial||!signedIn())return;
  if(!result?.daily||!result?.proposals)throw Error('status');
  stats=result;
  deadline=Date.now()+Date.parse(stats.reset)-Date.parse(stats.now);
  next=Date.now()+(stats.daily.busy?6000:60000);
  paint();
 }catch{
  if(n!==serial)return;
  stats=null;deadline=0;
  byId('aiSwitch').disabled=true;
  byId('aiMeter').textContent='تعذّر تحديث الاستهلاك. الرصيد غير متاح حاليًا.';
  document.querySelectorAll('[data-ai-item]').forEach(el=>{el.textContent='تعذّر تحديث المقترح.';});
 }
}
function tick(){
 if(!signedIn())return;
 if(deadline&&Date.now()>=deadline){
  stats=null;deadline=0;
  byId('aiMeter').textContent='بدء يوم جديد، جارٍ تحديث الاستهلاك…';next=0;
 }
 if(Date.now()>=next&&!document.hidden)void refresh();
 const clock=byId('aiClock');
 if(clock&&deadline)clock.textContent=remainingTime(deadline-Date.now());
}
export function installEditor(){
 host.aiTools=row=>`<section class="notice" data-ai-item="${esc(row.id)}" data-kind="${esc(row.kind)}" data-version="${esc(row.version)}">${suggestions(row.id,row.version,row.kind)}</section>`;
 onEnter(()=>{clearInterval(interval);interval=setInterval(tick,1000);void refresh();});
 onLeave(()=>{serial++;clearInterval(interval);deadline=0;stats=null;byId('aiMeter').textContent='';byId('aiTotal').value='';});
 actions('click',{
  aiUpdate:()=>refresh(),
  aiSwitch:()=>{
   if(!stats)return;
   if(!stats.enabled&&!confirm('تفعيل معالجة مسودات الفرص من المصادر العامة عبر Cloudflare Workers AI؟ راجع استهلاك حسابك أولًا. لا تُنشر المقترحات آليًا.'))return;
   return refresh('switch',{enabled:!stats.enabled});
  },
  aiCalibrate:()=>{
   const field=byId('aiTotal');
   if(!stats||stats.daily.busy)return notify('انتظر اكتمال المعالجة ثم حدّث العدّاد.');
   if(!field.value||!field.checkValidity())return notify('أدخل قيمة من ٠ إلى ١٠٠٠٠.');
   const total=Number(field.value);field.value='';
   return refresh('calibrate',{total});
  },
  aiQueue:async({arg,node})=>{
   if(!isId(arg)||!stats?.enabled)return;
   node.disabled=true;
   const stamp=epoch;
   try{
    const r=await rpc('queue',{item:arg});
    if(stamp!==epoch)return;
    notify(({queued:'أُضيفت للمعالجة، انتظر التحديث.',busy:'هناك طلب قيد التنفيذ.',limit:'بلغت حد التوقف اليومي.',paused:'المعالجة متوقفة.'})[r.state]||'لم تعد المسودة مؤهلة.');
   }catch{if(stamp===epoch)notify('تعذر طلب الصياغة.');}
   if(stamp===epoch)await refresh();
  },
  aiFill:({arg,node})=>{
   const panel=node.closest('[data-ai-item]'),root=panel.closest('details');
   const p=proposal(arg,panel.dataset.version);
   if(!p?.data||!isId(arg))return;
   if(root.dataset.dirty&&!confirm('استبدال الحقول المتطابقة في التحرير غير المحفوظ؟'))return;
   const title=byId('title-'+arg);
   title.value=p.data.title;
   for(const k of Object.keys(labels)){
    const input=root.querySelector('[data-part="'+label(k,panel.dataset.kind)+'"]');
    if(input&&p.data[k])input.value=p.data[k];
   }
   title.dispatchEvent(new Event('input',{bubbles:true}));
   notify('راجع الحقول والملاحظات قبل الحفظ. لم يُنشر شيء.');
  }
 });
}
