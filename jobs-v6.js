let jobState=null,jobView='browse',jobIssue='',jobSequence=0,jobLock=false;
const stages={pending:'بانتظار الرد',accepted:'تم قبول التواصل',declined:'تم الاعتذار',withdrawn:'سُحب الطلب'};
function parsePhone(value){
 let v=String(value||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s()\-]/g,'').replace(/^00/,'+');
 if(/^09\d{8}$/.test(v))v='+963'+v.slice(1);
 if(/^9639\d{8}$/.test(v))v='+'+v;
 if(v.startsWith('+963')&&!/^\+9639\d{8}$/.test(v))return '';
 return /^\+[1-9]\d{7,14}$/.test(v)?v:''
}
function phoneField(id,old=''){
 return '<label>واتساب للتواصل (إلزامي)<input type="tel" dir="ltr" id="'+id+'" maxlength="24" required placeholder="09XXXXXXXX  /  +9639XXXXXXXX" value="'+esc(old)+'" '+(id==='jobPhone'?'oninput="formFor(tab).phone=this.value"':'')+'></label><p class="muted small">رقم سوري أو دولي مع رمز البلد. لا تضع الرقم في النص. بإرسال الطلب توافق على تبادل الرقمين فقط بعد قبول التواصل.</p>'
}
function clearJobs(){resetAgenda();
 ++jobSequence;jobState=null;jobIssue='';jobView='browse';jobLock=false;
 if(el('jobAlert'))el('jobAlert').hidden=true;
 if(el('modalContent'))el('modalContent').innerHTML=''
}
function jobRpc(op,args={}){return api('/rest/v1/rpc/elixir_jobs_v6','POST',{op,args})}
function jobNotify(){
 const count=jobState?.requests.filter(a=>a.unread).length||0;
 const b=el('jobAlert');if(b){b.hidden=!count||!member;b.textContent='إشعارات التوظيف · '+count}
 const total=el('myJobCount');if(total)total.textContent=jobState?jobState.requests.filter(a=>!a.incoming).length:'—'
}
function switchJobs(k){
 jobView=k;el('search').value='';activeKinds.jobs='all';
 if(tab!=='jobs')go('jobs');else{render();syncJobs();if(k==='agenda'||k==='saved'||k==='browse')reloadPosts()}
}
function jobNav(){
 const counts=jobState?.requests||[];
 const links=[['browse','الفرص'],['agenda','المفكرة'],['saved','المحفوظات'],['sent','طلباتي'],['inbox','الطلبات الواردة'],['alerts','الإشعارات']];
 return '<div class="card"><div class="row">'+links.map(([k,label])=>{
 const c=k==='alerts'?counts.filter(a=>a.unread).length:k==='inbox'?counts.filter(a=>a.incoming&&a.unread).length:0;
 return '<button class="mini '+(jobView===k?'':'alt')+'" onclick="switchJobs(\''+k+'\')">'+label+(c?' · '+c:'')+'</button>'
 }).join('')+'</div><div role="status" class="muted small">'+esc(jobIssue)+'</div></div>'
}
function jobPanel(){
 if(jobView==='agenda')return drawAgenda();
 const rows=(jobState?.requests||[]).filter(a=>jobView==='alerts'?a.unread:jobView==='inbox'?a.incoming:!a.incoming);
 const visible=matching(rows,(a,q)=>find(q,a.title,a.place,a.name,a.note));
 return '<div class="between"><h3>'+({alerts:'الإشعارات الجديدة',sent:'طلباتي',inbox:'طلبات على فرصي'})[jobView]+'</h3><button class="alt mini" onclick="syncJobs()">تحديث</button></div>'+
 (visible.map(a=>{
 const button=(op,label)=>'<button class="mini '+(op==='accepted'?'':'alt')+'" onclick="jobAction(\''+op+'\',\''+a.id+'\')">'+label+'</button>';
 let buttons='';const s=slotFor(a.job);
 if(a.open&&a.stage==='accepted'){
 if(!a.incoming&&s&&!a.confirmed&&s.state!=='past')buttons=button('confirm','تثبيت الموعد');
 if(a.incoming&&s?.state!=='past')buttons=button('cancel','إلغاء القبول');
 }
 if(a.incoming&&a.open&&a.stage==='pending')buttons=(!s||s.state==='free'?button('accepted',s?'اختيار للتثبيت':'قبول التواصل'):'')+button('declined','اعتذار');
 if(!a.incoming&&s?.state!=='past'&&['accepted','pending'].includes(a.stage))buttons+=button('withdraw','سحب الطلب');
 if(a.unread)buttons+=button('read','تحديد كمقروء');
 if(a.open&&a.stage==='accepted'&&parsePhone(a.phone))buttons+='<a class="wa" target="_blank" rel="noopener noreferrer" href="https://wa.me/'+parsePhone(a.phone).slice(1)+'">فتح واتساب</a>';
 return '<article class="card"><div class="between">'+chip(a.incoming?'طلب وارد':'طلب أرسلته')+chip(a.open?progressOf(a,s):'الفرصة غير متاحة')+'</div><h3>'+esc(a.title)+'</h3><p>'+esc(a.place)+'</p>'+period(s)+'<p><b>'+esc(a.name)+'</b></p><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(a.note)+'</p><p class="muted small">'+trail(a)+'</p><div class="row">'+buttons+'</div></article>'
 }).join('')||'<section class="card">'+(jobState?'لا توجد نتائج حالياً.':'جارٍ التحقق من طلباتك…')+'</section>')
}
function redrawJobs(){
 jobNotify();
 if(tab==='saved'&&member){paintPosts();return} if(tab!=='jobs'||!member)return;
 if(el('jobTabs'))el('jobTabs').innerHTML=jobNav();
 if(el('jobPanel'))el('jobPanel').innerHTML=jobPanel();
 if(el('items'))paintPosts()
}
async function syncJobs(){
 if(!member||jobLock)return;
 const seq=++jobSequence,n=version;
 try{const x=await jobRpc('list');if(n!==version||seq!==jobSequence)return;
 if(!Array.isArray(x?.requests))throw Error('missing');
 jobState=x;jobIssue=''
 }catch(e){if(n!==version||seq!==jobSequence)return;jobIssue='تعذر تحديث التوظيف. تحقق من الاتصال وتنفيذ Elixir-Calendar.sql ثم حدّث.';jobState=null}
 redrawJobs()
}
function jobButtons(id){
 if(!jobState)return '<small>التقديم غير متاح حتى تحميل بيانات التوظيف.</small>';
 const button=(op,label)=>'<button class="mini" onclick="jobAction(\''+op+'\',\''+id+'\')">'+label+'</button>';
 const s=slotFor(id);
 const saved=jobState.saved.includes(id),own=jobState.mine.includes(id),active=jobState.active.includes(id);
 const sent=jobState.requests.find(a=>!a.incoming&&a.job===id);
 if(!own&&s&&(sent||s.state!=='free'||overlaps(s)))return button(saved?'unsave':'save',saved?'إلغاء الحفظ':'حفظ الفرصة')+chip(sent?progressOf(sent,s):({past:'بدأ الموعد',held:'بانتظار التثبيت',booked:'محجوز'})[s.state]||'تعارض مع موعد مثبّت');
 if(own)return active?'<button class="mini" onclick="switchJobs(\'inbox\')">طلباتي الواردة</button>':button('contact','إضافة واتساب لتفعيل التقديم');
 return button(saved?'unsave':'save',saved?'إلغاء الحفظ':'حفظ الفرصة')+(sent?chip(progressOf(sent,s)):active?button('apply','تقديم عبر Elixir'):chip('بانتظار رقم الناشر'))
}
function jobAction(op,id){
 if(jobLock||!member)return;
 if(op==='apply'||op==='contact'){
 if(op==='apply'&&!member.user_metadata?.display_name){notify('احفظ اسم العرض أولاً.');openProfile();return}
 const p=posts.find(p=>p.id===id);if(!p)return;
 modal('<h3>'+(op==='apply'?'التقديم على فرصة':'تفعيل التقديم')+'</h3><b>'+esc(p.body.split('\n').slice(0,2).join(' · '))+'</b><p>'+period(slotFor(id))+'</p><p>'+esc(p.author)+'</p>'+phoneField('contactNumber')+
 (op==='apply'?'<label>نبذة مهنية لصاحب الفرصة (اختياري)<textarea id="jobNote" maxlength="600" placeholder="خبرتك وتوقيت تفرغك، دون بيانات اتصال"></textarea></label><p>سيصل اسم العرض والنبذة إلى ناشر الفرصة. يظهر اسمك وحالة الطلب وتوقيته للإدارة. يمكنك التقديم مرة واحدة.</p>':'')+
 '<div id="jobError" role="alert"></div><button onclick="confirmJob(\''+op+'\',\''+id+'\')">'+(op==='apply'?'إرسال الطلب':'حفظ الرقم')+'</button> <button class="alt" onclick="closeModal()">إلغاء</button>');return
 }
 const prompts={confirm:'تثبيت الموعد وإغلاق الطلبات الأخرى عليه؟ يمكنك إلغاؤه قبل بدء العمل فقط.',cancel:'إلغاء القبول وإبلاغ الصيدلي؟',accepted:'قبول التواصل وإتاحة رقمي واتساب لكما؟ هذا لا يعني التوظيف النهائي.',declined:'تأكيد الاعتذار عن هذا الطلب؟',withdraw:'سحب الطلب؟ لن تتمكن من التقديم مجدداً على هذه الفرصة.'};
 if(prompts[op]&&!confirm(prompts[op]))return;
 return mutateJob(op,['save','unsave'].includes(op)?{job:id}:{application:id})
}
function confirmJob(op,id){
 const phone=parsePhone(el('contactNumber').value);
 if(!phone){el('jobError').textContent='أدخل رقماً صحيحاً مثل 09 متبوعاً بثمانية أرقام، أو رقماً دولياً.';return}
 return mutateJob(op,{job:id,phone,note:el('jobNote')?.value.trim()||''},true)
}
async function mutateJob(op,args,dialog=false){
 if(jobLock||!member)return;
 jobLock=true;const n=version;++jobSequence;
 try{const x=await jobRpc(op,args);if(n!==version)return;
 if(!Array.isArray(x?.requests))throw Error('invalid');
 jobState=x;jobIssue='';if(dialog){closeModal();el('modalContent').innerHTML=''}
 redrawJobs();notify(({confirm:'ثُبّت الموعد في مفكرتك.',apply:'وصل طلبك إلى صندوق ناشر الفرصة.',save:'حُفظت في حسابك ضمن المحفوظات.',unsave:'ألغيت الحفظ.',contact:'تم تفعيل التقديم.',accepted:'تم قبول التواصل وإتاحة واتساب للطرفين.'})[op]||'تم تحديث الطلب.')
 }catch(e){if(n!==version)return;const t=e.reason==='23P01'?'يتعارض هذا الموعد مع حجز مثبّت لك.':e.reason==='23505'?'سبق التقديم على هذه الفرصة.':'تعذّر تأكيد العملية. حدّث القائمة وتأكد من حالة الفرصة والاتصال.';
 if(dialog&&el('jobError'))el('jobError').textContent=t;else notify(t)}
 finally{if(n===version)jobLock=false}
}
window.setInterval(()=>{if(member&&!document.hidden)syncJobs()},60000);
window.addEventListener('focus',()=>{if(member)syncJobs()});
