const memberPath='/rest/v1/rpc/elixir_members_v3';
let membersList=[],directoryState='idle',directorySerial=0;
function resetDirectory(){
  ++directorySerial;membersList=[];directoryState='idle';
}
function dirText(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function directoryHTML(admin=false){
 const title=admin?'حسابات مؤكدة ونشطة':'دليل الأعضاء';
 const query=(document.getElementById(admin?'adminSearch':'search')?.value||'').trim().toLowerCase();
 const rows=membersList.filter(m=>[m.display_name,m.profession,m.city].join(' ').toLowerCase().includes(query));
 const count=directoryState==='ready'?(' · '+rows.length+(query?' من '+membersList.length:'')):'';
 const top='<section class="card"><div class="between"><h3>'+title+count+'</h3><button class="alt mini" onclick="loadDirectory()" '+(directoryState==='loading'?'disabled':'')+'>تحديث القائمة</button></div><p class="muted small">تأكيد البريد لا يعني توثيق المؤهل المهني. '+(admin?'تُحجب تفاصيل الملفات الخاصة.':'تظهر الملفات المتاحة للأعضاء وملفك الشخصي.')+'</p></section>';
 if(directoryState==='loading'||directoryState==='idle')return top+'<p role="status">جارٍ جلب الأعضاء…</p>';
 if(directoryState==='error')return top+'<div class="notice" role="alert">تعذّر تحميل الدليل. تأكد من تشغيل Elixir-Members.sql في مشروع التطبيق ومن اتصالك، ثم حدّث القائمة.</div>';
 return top+(rows.map(m=>'<article class="card"><div class="line"><div class="avatar">'+(typeof picture756==='function'?picture756(m.photo,m.display_name):dirText(Array.from(m.display_name||'ع')[0]))+'</div><div style="overflow-wrap:anywhere;min-width:0"><b>'+dirText(m.display_name)+'</b> '+(m.is_me?'<span class="pill">أنت</span>':'')+(m.hidden?' <span class="pill">خاص</span>':'')+'<div class="muted">'+dirText([m.profession,m.city].filter(Boolean).join(' · '))+'</div></div></div>'+(!admin&&!m.is_me&&!m.hidden&&/^[a-f0-9-]{36}$/.test(m.contact)&&typeof Chat!=='undefined'?'<button class="mini" onclick="Chat.start(&quot;'+m.contact+'&quot;)">مراسلة</button>':'')+(m.is_me&&!admin?'<button class="alt mini" onclick="openProfile()">تعديل ملفي</button>':'')+'</article>').join('')||'<p class="card">'+(query?'لم نجد اسماً أو اختصاصاً أو مدينة تطابق بحثك.':'لا توجد حسابات ظاهرة حالياً.')+'</p>')
}
function drawDirectory(){
 const a=!!document.getElementById('panel');
 const root=document.getElementById(a?'adminDirectory':'main');
 if(a||tab==='people'&&member)root.innerHTML=directoryHTML(a);
}
async function loadDirectory(){
 const a=!!document.getElementById('panel');
 if(a?!token:!member)return;
 const seq=++directorySerial;
 directoryState='loading';drawDirectory();
 try{
  const result=[];
  for(let offset=0;;){
   const path=memberPath+(a?'':'_chat757')+'?limit=100&offset='+offset;
   const page=a?await request(path,'POST',{}):await api(path,'POST',{});
   if(seq!==directorySerial)return;
   if(!Array.isArray(page))throw Error('directory');
   result.push(...page);offset+=page.length;
   if(page.length<100)break;
  }
  membersList=result;directoryState='ready';
 }catch(e){if(seq!==directorySerial)return;membersList=[];directoryState='error';if(a&&e.message==='401'){resetSession();msg('سجّل الدخول مجدداً.');return}}
 drawDirectory();
}
