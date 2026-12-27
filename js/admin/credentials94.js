import {byId,esc,button} from '../core/dom.js';
import {openModal,notify} from '../core/overlay.js';
import {api,epoch} from './session.js';
import {stampOf} from '../shared/time.js';
const kinds={identity:'الهوية',degree:'الشهادة',founder:'عضو مؤسس'};
const state={approved:'معتمد',rejected:'مرفوض',pending:'قيد التحقق',revoked:'مسحوب'};
export async function credentials94(people,member){
 const session=epoch;
 openModal('<section id="checks94">جارٍ جلب السجلات…</section>');
 const root=byId('checks94');
 async function run(op,args={}){
  try{
   const list=await api('/rest/v1/rpc/elixir_community94','POST',{op,args});
   if(session!==epoch||!root.isConnected)return;
   const rows=list.filter(x=>!member||x.person===member.id).sort((a,b)=>Number(b.state==='pending')-Number(a.state==='pending'));
   const founder=rows.some(x=>x.kind==='founder'&&x.state==='approved');
   const control=(i,v,label)=>`<button type="button" class="mini alt" data-idx="${i}" data-decision="${v}">${label}</button>`;
   root.innerHTML=`<h2>${member?esc(member.name):'طلبات التحقق المهني'}</h2><p>طابق الاسم والشهادة مع الأصل قبل الاعتماد. لا تحفظ أرقام الوثائق أو صورها. تظهر ملاحظة القرار للعضو.</p>
   ${member?control(-1,founder?'revoked':'approved',founder?'سحب صفة المؤسس':'منح صفة المؤسس')+'<p>تظهر الشارة ويتقدّم المؤسس ضمن دفعة نتائج الدليل. لا تتغير صلاحياته.</p>':''}
   ${rows.map((x,i)=>`<article class="card"><b>${esc(people.find(p=>p.id===x.person)?.name)} · ${kinds[x.kind]} · ${state[x.state]}</b>
   <p>${esc(x.claim)} · ${stampOf(x.updated)}</p><p>${esc(x.reason)}</p>
   ${x.kind==='founder'?'':x.state==='pending'?control(i,'approved','تحققت من الأصل وأوافق')+control(i,'rejected','رفض'):x.state==='approved'?control(i,'revoked','سحب التوثيق'):''}</article>`).join('')||'<p>لا سجلات حالياً.</p>'}${button('إغلاق','closeModal')}`;
   root.onclick=async ev=>{
    const b=ev.target.closest('[data-decision]');if(!b||root.busy)return;
    const value=b.dataset.decision,row=rows[Number(b.dataset.idx)];
    const reason=row?prompt('ملاحظة القرار للعضو دون معلومات حساسة')?.trim():'';
    if(row&&(!reason||reason.length<3||reason.length>300))return notify('أدخل ملاحظة من 3 إلى 300 حرف.');
    if(!confirm(b.textContent+' · '+(row?row.claim:member.name)+'؟'))return;
    root.busy=true;
    await run(row?'review':'founder',row?{value,id:row.person,kind:row.kind,updated:row.updated,reason}:{id:member.id,value});
    root.busy=false;
   };
  }catch{if(session===epoch&&root.isConnected)root.textContent='تعذر إتمام العملية. تأكد من الصلاحيات وحدّث السجل. لا يمكن اعتماد وثائقك بنفسك.';}
 }
 await run('queue');
}
