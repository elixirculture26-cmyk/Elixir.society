import {byId,button,chip,esc,isId} from '../core/dom.js';
import {openModal,notify,closeModal} from '../core/overlay.js';
import {actions} from '../core/actions.js';
import {siteUrl} from '../core/config.js';
import {api,version} from './session.js';
import {store} from './store.js';
import {jobState,jobIssue,syncJobs,requestCard,jobButtons} from './jobs.js';
import {requests,reliefCard} from './relief87.js';
import {matchState,refreshMatches,readRelief} from './match84.js';
import {postStatus,routeOf,sections} from '../shared/routes.js';
import {stampOf} from '../shared/time.js';
import {needPosts,findPost,homeFilter} from './posts.js';
import {chat,openPeer} from './chat.js';
import {unread as support} from '../shared/support.js';
import {pulse} from './pulse.js';
import {teamNotices,teamUnread,teamUrgent,teamCard,refreshTeam,onTeam} from './team116.js';

const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_community94','POST',{op,args});
const btn=(label,arg,extra='',primary=false)=>button(label,'hub94',{arg,extra,cls:primary?'mini':'mini alt'});
const kinds={identity:'الهوية',degree:'الشهادة',founder:'عضو مؤسس'};
const states={pending:'بانتظار التحقق',approved:'معتمد',rejected:'مرفوض',revoked:'مسحوب'};
let profile,mode='',messages=0,limit=15,seq=0,failed=false,initial=true,busy=false;
onTeam(()=>draw94());
const views=new Set();
let observer;
export function reset94(){
 seq++;initial=true;profile=null;messages=0;mode='';busy=failed=false;views.clear();observer?.disconnect();
 byId('hubPanel').innerHTML='';byId('hubBar').hidden=true;byId('shared94').innerHTML='';
}
export async function load94(op='load',args={}){
 if(!store.member||busy)return;
 const n=++seq;busy=op!=='load';
 try{
  const result=await rpc(op,args);
  if(n!==seq)return;
  if(!Array.isArray(result?.links))throw Error();
  profile=result;failed=false;
  if(initial||op==='home'){initial=false;homeFilter(profile.home||'all',op==='home');}
  if(op!=='load')notify('تم حفظ التغيير');return true;
 }catch(e){
  if(n!==seq)return;
  failed=true;
  if(op!=='load')notify(e.status===429?'بلغت حد طلبات التواصل. حاول لاحقاً، أو انتظر رد العضو.':e.reason==='EX097' ? 'هذا الإجراء موقوف لحسابك. يمكنك مراسلة الإدارة للمراجعة.' : e.status===409?'يوجد طلب سابق. راجع شبكة العلاقات.':'تعذّر الحفظ. تحقق من ظهور الملفين والاتصال.');
 }finally{if(n===seq){busy=false;draw94();}}
}
export function draw94(total=messages){
 messages=total;
 const bar=byId('hubBar'),root=byId('hubPanel');
 if(!bar||!root)return;
 bar.hidden=byId('memberTools96').hidden=!store.member;
 if(store.member&&location.hash==='#notifications'){mode='all';history.replaceState(null,'',location.pathname);}
 if(!store.member)return;
 const active=byId('sharedButtons94');
 if(active?.dataset?.post&&findPost(active.dataset.post))active.innerHTML=jobButtons(active.dataset.post);
 const jobs=jobState?.requests||[],links=profile?.links||[],matches=matchState();
 const pending=links.filter(x=>x.incoming&&x.state==='pending');
 const count=messages+jobs.filter(x=>x.unread).length+requests.filter(x=>x.unread).length+matches.fresh.length+teamUnread().length;
 const team=document.querySelector('#pathHome [data-click=team114]');
 const mineTeam=teamNotices.filter(x=>!x.seen&&!x.own).length;
 if(team)team.textContent='فريقي ودعواتي'+(mineTeam?' · '+mineTeam:'');
 const founder=profile?.badges.some(x=>x.kind==='founder'&&x.state==='approved');
 bar.innerHTML=btn('مركز الإشعارات'+(count?' · '+count:''),'all','',true)+btn('متابعة الطلبات','track')+btn('شبكتي'+(pending.length?' · '+pending.length:''),'network')+btn('تخصيص الرئيسية','home')+(founder?chip('عضو مؤسس'):'');
 if(!mode){root.innerHTML='';return;}
 const title={all:'مركز الإشعارات',track:'متابعة الطلبات',todo:'بانتظار إجراء منك',network:'شبكتي والتحقق',home:'تخصيص الرئيسية',sent:'الصادرة',in:'الواردة',relief:'دعوات البديل',jobs:'التوظيف'};
 let html=`<section class="card mx"><div class="between"><h2>${title[mode]}</h2><div class="row">${btn('تحديث','refresh')}${btn('إغلاق','close')}</div></div>`;
 if(failed)html+='<p role="alert">تعذر تحديث الشبكة. قد تكون البيانات قديمة.</p>';
 if(mode==='network'){
  html+='<h3>التحقق المهني</h3><ol><li>اختر الهوية أو الشهادة وأكمل النموذج أدناه.</li><li>راسل الإدارة لتنسيق عرض الأصل. لا ترسل الأرقام أو الصور.</li><li>تابع القرار وسببه هنا. تظهر كل شارة معتمدة في دليل الأعضاء عند إتاحة ملفك.</li></ol><p>هذه مراجعة داخل Elixir ولا تثبت ترخيص مزاولة المهنة.</p>'+button('تنسيق موعد مع الإدارة','supportOpen');
  for(const k of ['identity','degree']){
   const b=profile?.badges.find(x=>x.kind===k);
   html+=`<article><b>${kinds[k]}</b> ${b?chip(states[b.state])+' '+esc(b.claim)+' '+esc(b.reason)+' · '+stampOf(b.updated):''} ${!b||['rejected','revoked'].includes(b.state)?btn('طلب التحقق من '+kinds[k],'request',k,true):''}</article>`;
  }
  if(founder)html+='<p>عضو مؤسس · شارة في الدليل وقناة اقتراحات مباشرة للإدارة.</p>'+button('إرسال اقتراح للإدارة','supportOpen');
  html+='<h3>العلاقات المهنية</h3>'+button('دليل الأعضاء','section',{arg:'people'});
  html+=links.map(x=>`<article><b>${esc(x.name||'عضو غير متاح')}</b> · ${x.state==='connected'?'زميل':x.incoming?'طلب وارد':'طلب مرسل'}<div class="row">${x.name&&x.state==='pending'&&x.incoming?btn('قبول','accept',x.id,true):''}${x.name&&x.state==='connected'?btn('مراسلة','chat',x.id):''}${btn(x.state==='connected'?'إزالة العلاقة':x.incoming?'رفض':'سحب','remove',x.id)}</div></article>`).join('')||'<p>أرسل طلب تواصل من دليل الأعضاء.</p>';
 }else if(mode==='home'){
  html+='<p>اختر الفئة التي تظهر أولاً عند الدخول إلى آخر المنشورات. يمكنك تغييرها مؤقتاً من أزرار الفئات.</p><div class="row">'+Object.entries({all:'الكل',...sections.feed[1]}).map(([v,t])=>btn(t,'category',v,(profile?.home||'all')===v)).join('')+'</div>'+button('تفضيلات فرص العمل','mxTab',{arg:'edit'});
 }else{
  html+='<div class="row">'+['all','todo','track','sent','in','jobs','relief'].map(k=>btn(k==='all'?'غير المقروءة':title[k],k,'',mode===k)).join('')+button('بلاغاتي وطلبات الملكية','myCases')+button('المفكرة','jobView',{arg:'agenda'})+'</div>';
  if(jobIssue||matches.error)html+='<p role="alert">تعذّر تحديث بعض المصادر. حدّث القائمة قبل اتخاذ قرار.</p>';
  const all=mode==='all',todo=mode==='todo',items=[];
  if(all){
   html+=`<div class="row">${btn('رسائل الأعضاء · '+Math.max(0,messages-support),'messages')}${btn('رسائل الإدارة · '+support,'support')}${btn('طلبات التواصل · '+pending.length,'network')}</div>`;
   if(matches.fresh.length)html+=button('فرص مناسبة · '+matches.fresh.length,'mxTab',{arg:'new'})+button('قراءة كل تنبيهات الفرص','mxRead');
   if(requests.some(r=>r.unread))html+=btn('قراءة تحديثات البديل','seen');
   if(teamUnread().length)html+=button('قراءة كل تنبيهات الفريق','team116');
   for(const x of teamUnread())items.push({urgent:teamUrgent(x),date:x.created,card:()=>teamCard(x)});
  }
  if(todo&&pending.length)html+=btn('طلبات التواصل · '+pending.length,'network');
  const include=(type,incoming,unread,action)=>all?unread:todo?action:mode==='in'?incoming:mode==='sent'?!incoming:mode==='track'||mode===type;
  for(const r of jobs){
   const slot=jobState.slots?.find(s=>s.job===r.job);
   const action=r.open&&slot?.state!=='past'&&(r.incoming?r.stage==='pending':r.stage==='accepted'&&slot&&!r.confirmed);
   if(include('jobs',r.incoming,r.unread,action))items.push({date:r.cancelled||r.confirmed||r.decided||r.date,card:()=>requestCard(r)});
  }
  for(const r of requests){
   const action=r.future&&!r.outgoing&&r.state==='pending';
   if(include('relief',!r.outgoing,r.unread,action))items.push({urgent:action&&r.urgent,date:r.changed,card:()=>reliefCard(r)+ (r.unread?btn('تحديد كمقروء','seen',r.id):'')});
  }
  if(all)for(const x of matches.fresh)items.push({date:x.stamp,card:()=>`<article><b>${esc(x.title)}</b> · ${esc(x.area)} ${x.score==null?'':chip(x.score+'٪')}<div class="row">${btn('فتح الفرصة','offer',x.id)}${btn('تحديد كمقروء','read',x.id)}</div></article>`});
  items.sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
  html+=items.slice(0,limit).map(x=>x.card()).join('')||'<p>لا توجد طلبات أو فرص ضمن هذه التصفية.</p>';
  if(items.length>limit)html+=btn('عرض المزيد','more');
 }
 const output=html+'</section>';
 if(root._last94!==output||!root.innerHTML){root.innerHTML=output;root._last94=output;}
}
function refresh(){load94();refreshTeam();syncJobs({force:true});pulse();}
function open(mode94){mode=mode94;limit=15;draw94();byId('hubBar').scrollIntoView({block:'nearest'});}
async function mine(){
 openModal('<section id="mine94">جارٍ جلب منشوراتك…</section>');
 const root=byId('mine94');
 try{
  const rows=await rpc('posts');
  if(!root.isConnected)return;
  const paint=filter=>{
   const list=rows.filter(x=>!filter||x.status===filter);
   root.innerHTML=`<h2>منشوراتي · ${list.length}</h2><p>المشاهدات تحسب كل عضو آخر مرة واحدة منذ إطلاق العداد. المتقدمون يشملون الطلبات المسحوبة.</p><div class="row">${Object.entries({'':'الكل',...postStatus}).map(([k,t])=>btn(t,'filter',k,k===filter)).join('')}${btn('تحديث','mine')}</div>`+list.map(x=>`<article class="card">${chip(postStatus[x.status]||x.status)} ${esc(routeOf(x.route_code).text)} · ${stampOf(x.created_at)}<p class="post-body">${esc(x.body)}</p><b>مشاهدات الأعضاء · ${x.views}</b> ${routeOf(x.route_code).key==='jobs'?btn('المتقدمون · '+x.applicants,'applicants',x.id):''}${x.status==='rejected'?button('مراسلة الإدارة','supportRejected',{arg:x.id}):''}</article>`).join('')||'';
   if(!list.length)root.innerHTML+='<p>لا توجد منشورات هنا.</p>';
  };
  root.paint94=paint;paint('');
 }catch{root.textContent='تعذر جلب منشوراتك.';}
}
export function observe94(root){
 if(!globalThis.IntersectionObserver||!store.member)return;
 observer??=new IntersectionObserver(entries=>{
  const ids=[];
  for(const e of entries){
   const id=e.target.dataset.view;
   if(!e.isIntersecting||!e.target.isConnected||views.has(id)||document.hidden)continue;
   views.add(id);ids.push(id);observer.unobserve(e.target);
  }
  if(ids.length)rpc('views',{ids}).catch(()=>ids.forEach(x=>views.delete(x)));
 });
 observer.disconnect();
 root.querySelectorAll('[data-view]').forEach(x=>observer.observe(x));
}
export function share94(id,internal=true){
 const url=siteUrl+(internal?'#job=':'#item=')+id;
 return `<details><summary>مشاركة الفرصة</summary><div class="row"><a href="${esc(url)}" target="_blank" rel="noopener">صفحة الفرصة</a>${btn('نسخ الرابط','copy',url)}<a target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(url)}">واتساب</a></div></details>`;
}
export async function showJob94(id){
 const box=byId('shared94');
 if(!isId(id))return;
 if(!store.member){box.innerHTML='<section class="card"><h2>فرصة من أحد الأعضاء</h2>سجّل الدخول لعرض الإعلان والتقديم.</section>';return;}
 const v=version;
 box.textContent='جارٍ تحميل الفرصة…';
 try{
  await Promise.all([needPosts([id]),syncJobs({force:true})]);
  if(v!==version||!location.hash.includes(id))return;
  const p=findPost(id);
  if(!p||p.status!=='approved'||routeOf(p.route_code).key!=='jobs')throw Error();
  box.innerHTML=`<article class="card"><h2>${esc(routeOf(p.route_code).kind)}</h2><p class="post-body">${esc(p.body)}</p><div class="row"><div class="row" id="sharedButtons94" data-post="${id}">${jobButtons(id)}</div>${btn('إغلاق','exit')}</div>${share94(id)}</article>`;
  rpc('views',{ids:[id]}).catch(()=>{});
 }catch{if(v===version)box.textContent='الفرصة غير متاحة حالياً.';}
}
actions('click',{hub94:async({arg,extra})=>{
 if(arg==='copy'){try{await navigator.clipboard.writeText(extra);notify('نُسخ الرابط');}catch{prompt('انسخ الرابط',extra);}return;}
 if(!store.member)return;
 if(arg==='exit'){byId('shared94').innerHTML='';history.replaceState(null,'',location.pathname);return;}
 if(arg==='mine')return mine();
 if(arg==='filter')return byId('mine94').paint94(extra);
 if(arg==='applicants'){
  const el=byId('mine94');await syncJobs({force:true});if(!el?.isConnected)return;
  el.innerHTML=btn('العودة لمنشوراتي','mine')+((jobState?.requests||[]).filter(r=>r.incoming&&r.job===extra).map(requestCard).join('')||esc(jobIssue||'لا توجد طلبات.'));
  return;
 }
 if(arg==='refresh')return refresh();
 if(arg==='more'){limit+=15;return draw94();}
 if(arg==='close')return open('');
 if(arg==='messages'||arg==='support'){open('');chat.back();if(arg==='support')byId('supportBox').open=true;return;}
 if(arg==='chat'){const x=profile.links.find(x=>x.id===extra);if(x)openPeer(extra,x.name);open('');return;}
 if(arg==='category')return load94('home',{kind:extra});
 if(arg==='seen')return readRelief(extra);
 if(arg==='read')return refreshMatches('read',{ids:[extra]});
 if(arg==='offer'){const x=matchState().all.find(x=>x.id===extra);if(x){open('');location.hash=(x.internal?'job=':'item=')+extra;}return;}
 if(arg==='request')return verification96(extra);
 if(['connect','accept','remove'].includes(arg)){
  const kind=profile?.links.find(x=>x.id===extra)?.state;
  if(arg==='remove'&&!confirm('تأكيد إزالة العلاقة أو الطلب؟'))return;
  if(arg==='connect'&&kind){open('network');return;}
  if(arg==='connect'&&!confirm('إرسال طلب تواصل مهني؟'))return;
  await load94(arg,{id:extra,kind});if(store.member)open('network');return;
 }
 open(arg);if(arg)refresh();
}});

function verification96(kind){
 const identity=kind==='identity',p=store.data.profile;
 openModal(`<form id="verify96"><h2>طلب التحقق من ${kinds[kind]}</h2>
 <p>${identity?'جهّز أصل وثيقة هوية سارية تحمل اسمك وصورتك.':'جهّز أصل الشهادة الجامعية أو وثيقة التخرج الصادرة عن الجامعة.'} لا ترفق صورة أو رقم وثيقة.</p>
 <label>نوع الإثبات<select id="proof96">${(identity?['بطاقة شخصية','جواز سفر']:['شهادة جامعية','وثيقة تخرج']).map(x=>'<option>'+x+'</option>').join('')}</select></label>
 ${identity?`<label>الاسم كما في الأصل<input required id="claim96" minlength="3" maxlength="80" value="${esc(p.name)}"></label>`:`<label>المؤهل والاختصاص<input required id="claim96" maxlength="65" value="${esc(p.degree)}"></label>
 <label>الجامعة<input id="issuer96" required maxlength="60" value="${esc(p.university)}"></label><label>سنة التخرج<input id="year96" required inputmode="numeric" pattern="[0-9]{4}" value="${esc(p.year)}"></label>`}
 <label><input type="checkbox" required> أؤكد صحة البيانات وأوافق على مراجعتها من الإدارة.</label>
 <p id="issue96" role="alert"></p><div class="row"><button type="submit">إرسال للمراجعة</button>${button('إلغاء','closeModal')}</div></form>`);
 const form=byId('verify96'),issue=byId('issue96');
 form.onsubmit=async ev=>{
  ev.preventDefault();
  const values=(identity?['proof96','claim96']:['proof96','claim96','issuer96','year96']).map(k=>byId(k).value.trim());
  const value=values.join(' · ');
  if(values.some(x=>x.length<2)||value.length>160||/[0-9٠-٩]{5}/.test(value)||identity&&/[0-9٠-٩]/.test(value)||!identity&&(+values[3]<1900||+values[3]>new Date().getFullYear()))return void(issue.textContent='راجع الحقول والسنة واحذف أي رقم وثيقة.');
  ev.submitter.disabled=true;
  const ok=await load94('request',{kind,value});
  if(!form.isConnected)return;
  if(ok){closeModal();open('network');notify('وصل الطلب. نسّق موعد عرض الأصل مع الإدارة.');}
  else {issue.textContent='تعذر تأكيد الإرسال. راجع حالة الطلب والاتصال.';ev.submitter.disabled=false;}
 };
}
