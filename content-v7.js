const Desk=(()=>{
 const $=id=>document.getElementById(id),admin=!!$('panel'),kinds={job:'وظائف',shift:'ورديات',investment:'استثمار',org:'مؤسسات',science:'معرفة صيدلانية',research:'أبحاث',course:'دورات',news:'أخبار'};
 const stages={pending:'بانتظار المراجعة',published:'منشور',archived:'مؤرشف',expired:'منتهي'};
 const html=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 let logs='',rows=[],msg='',seq=0,waiting=false,kind='',view='all';
 function reset(){focus='';logs='';rows=[];msg='';seq++;waiting=false;kind='';view='all';if(admin){$('editorList').innerHTML='';$('editorQuery').value='';$('batchFile').value=''}}
 function repaint(){if(admin)$('editorList').innerHTML=page();else if($('externalContent'))$('externalContent').innerHTML=page()}
 async function run(op,args={}){
  if(waiting)return;
  const n=++seq;waiting=true;msg='جارٍ التحديث…';repaint();
  try{
   const path='/rest/v1/rpc/elixir_content_v7',data=await (admin?request(path,'POST',{op,args}):api(path,'POST',{op,args}));
   if(n!==seq)return;
   if(!Array.isArray(data?.items))throw Error();
   rows=data.items.sort((a,b)=>Number(/دمشق/.test(b.area))-Number(/دمشق/.test(a.area)));
   if(admin)logs=(data.runs||[]).map(l=>html(({jobs:'الوظائف',property:'الاستثمار',news:'الأخبار',papers:'الأبحاث'})[l.feed])+' · '+syStamp(l.ran_at)+' · '+(l.result==='ok'?'الجديد '+Number(l.added)+'، المتعذر '+Number(l.skipped):'تعذّر الجلب')).join('<br>')||'لا يوجد سجل جمع تلقائي بعد.';
   msg=op==='save'?'حُفظت في «محفوظاتي».':op==='unsave'?'أُلغي الحفظ.':op==='import'?'أضيفت '+data.inserted+' مسودات جديدة. تم تجاوز المكرر والمنتهي.':op==='claim'?'سُجّل طلب التحقق لدى الإدارة.':op==='report'?'وصل البلاغ إلى الإدارة.':op==='list'||op==='review'?'':'تم التحديث.'
  }catch(e){if(n!==seq)return;msg='تعذّر التحديث. تحقّق من الاتصال وتنفيذ Elixir-Content.sql وصلاحية الجلسة والبيانات.';if(op==='review'||op==='list')rows=[]}
  finally{if(n===seq){waiting=false;repaint()}}
 }
 function link(s){try{let u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return '<a rel="noopener noreferrer nofollow" target="_blank" href="'+html(u.href)+'">فتح المصدر ↗ <bdi>'+html(u.hostname)+'</bdi></a>'}catch{}return ''}
 function button(op,label,id='',selected=false){return '<button type="button" class="mini '+(selected?'':'alt')+'" '+(waiting?'disabled':'')+' onclick="Desk.act(\''+op+'\',\''+id+'\')">'+html(label)+'</button>'}
 function details(r){
  const tags={job:'فرصة عمل',shift:'وردية',investment:'استثمار وبيع',org:'مؤسسة',science:'معلومة صيدلانية',research:'بحث علمي',course:'دورة أو فعالية',news:'خبر'};
  const lines=String(r.summary||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  return '<header class="pubHead"><strong>'+html(tags[r.kind])+'</strong><span>'+html(r.area)+'</span></header><h3>'+html(r.title)+'</h3>'+
   lines.map(line=>{const m=line.match(/^([^:：]{2,26})[:：]\s*(.+)$/);return m?'<div class="pubFact"><b>'+html(m[1])+'</b><span>'+html(m[2])+'</span></div>':'<p>'+html(line)+'</p>'}).join('')
 }
 function share(r){
  const url='https://elixir-society.elixir-culture26.workers.dev/#item='+r.id;
  const title='Elixir · '+r.title;
  return '<details class="pubShare"><summary>مشاركة</summary><div class="row"><a target="_blank" rel="noopener noreferrer" href="https://wa.me/?text='+encodeURIComponent(title+' '+url)+'">واتساب</a><a target="_blank" rel="noopener noreferrer" href="https://t.me/share/url?url='+encodeURIComponent(url)+'&amp;text='+encodeURIComponent(title)+'">تليغرام</a></div><small>يفتح الرابط داخل Elixir بعد تسجيل الدخول.</small></details>'
 }
 function card(r){
  const flags=r.flags||[],offer=['job','shift','investment'].includes(r.kind);
  const a=(op,label,primary=false)=>button(op,label,r.id,primary);
  let tools='';
  if(admin){
   if(r.stage==='pending')tools+=a('publish','اعتماد ونشر',true)+'<details><summary>تحرير المسودة</summary><input id="title-'+r.id+'" value="'+html(r.title)+'" maxlength="145"><textarea style="width:100%;min-height:110px" id="body-'+r.id+'" maxlength="800">'+html(r.summary)+'</textarea>'+a('edit','حفظ التحرير')+'</details>';
   if(['pending','published'].includes(r.stage))tools+=a('archive','أرشفة');
   if(r.stage==='archived')tools+=a('restore','إعادة للمراجعة');

  }else{
   tools+=flags.includes('save')?a('unsave','إلغاء الحفظ'):a('save','حفظ',true);
   if(!flags.includes('report'))tools+=a('report','إبلاغ');
   if(offer)tools+=flags.includes('claim')?'طلب الملكية قيد المراجعة':a('claim','أنا صاحب الإعلان')
  }
  const action={job:'تفاصيل التقديم لدى المصدر',shift:'تفاصيل الوردية لدى المصدر',course:'التسجيل لدى المصدر',research:'قراءة البحث',science:'قراءة المرجع',investment:'مراجعة الإعلان الأصلي'}[r.kind]||'فتح المصدر';
  return '<article class="card exhibit pub74 '+html(r.kind)+'">'+details(r)+'<small>'+html(admin?stages[r.stage]:'مصدر خارجي')+' · تاريخ المصدر '+html(r.date||'غير محدد')+' · آخر يوم للعرض '+html(r.until)+(r.automatic?' · تم التحقق '+html(r.checked)+' · إغلاق التقديم '+html(r.closing):'')+'</small>'+(offer?'<p class="caution">تأكد من استمرار العرض وشروطه لدى المصدر. لا يتوفر الحجز أو الدفع هنا.</p>':'')+link(r.url).replace('فتح المصدر',action)+'<div class="row">'+tools+'</div>'+(admin?'':share(r))+'</article>'
 }
 let focus='';
 function focusItem(id){focus=id}
 function page(){
  const q=(admin?$('editorQuery'):$('search')).value.trim().toLowerCase();
  const section=admin?'admin':typeof tab==='string'?tab:'discover';
  const savedPage=section==='saved';const allowed=({jobs:['job','shift'],invest:['investment'],library:['science'],orgs:['org'],courses:['course'],research:['research']})[section];
  const savedJobs=section==='jobs'&&jobView==='saved';
  const valid=rows.filter(r=>(!allowed||allowed.includes(r.kind))&&(!(savedJobs||savedPage)||r.flags?.includes('save'))).filter(r=>/^[a-f0-9-]{36}$/.test(r.id)&&Object.hasOwn(kinds,r.kind)&&(admin||r.until>=syDay(Date.now())));
  const options=savedPage?{all:'المواد المحفوظة'}:admin?{all:'الكل',...stages}:{all:'الكل',saved:'محفوظاتي'};
  const matches=(r,v)=>admin?(v==='all'||(v==='flagged'?r.reports||r.claims?.length:r.stage===v)):v==='all'||r.flags?.includes('save');
  const scope=valid.filter(r=>matches(r,view)),items=scope.filter(r=>(savedJobs||!kind||r.kind===kind)&&[r.title,r.summary,r.area,r.url].join(' ').toLowerCase().includes(q));
  if(admin){
   const order={pending:0,published:1,expired:2,archived:3};
   items.sort((a,b)=>order[a.stage]-order[b.stage]);
   const count=$('sourceCount');
   if(count)count.textContent=waiting?'…':msg.startsWith('تعذّر')?'—':valid.filter(r=>r.stage==='published').length+' منشور · '+valid.filter(r=>r.stage==='pending').length+' للمراجعة';
  }
  if(focus&&section==='discover'){
   const found=valid.find(r=>r.id===focus);
   return '<div class="card between"><b>مادة مشتركة</b>'+button('back','كل المختارات')+'</div>'+(found?card(found):'<p role="status">'+html(msg||'المادة غير متاحة أو انتهى عرضها.')+'</p>')
  }
  if(section==='feed'&&typeof activeKinds!=='undefined'){
   const v=activeKinds.feed||'all';
   const filtered=valid.filter(r=>feedMatch(v,r.kind,true)&&[r.title,r.summary,r.area,r.url].join(' ').toLowerCase().includes(q));
   return '<div role="status">'+html(msg)+'</div>'+(filtered.length?'<h3>مختارات Elixir · '+filtered.length+'</h3>'+filtered.map(card).join(''):'');
  }
  if(savedJobs)return '<h3>محفوظات المصادر الخارجية</h3><p role="status">'+html(msg)+'</p>'+items.map(card).join('');
  return (admin?'<details><summary>آخر جمع آلي بتوقيت دمشق</summary>'+logs+'</details>':'')+'<div class="card"><div class="between"><h3>'+(admin?'المعروض '+items.length+' من '+valid.length:'مختارات Elixir · '+items.length)+'</h3>'+button('refresh','تحديث')+'</div><div class="row">'+Object.entries(options).map(([v,l])=>button('view',l+' · '+valid.filter(r=>matches(r,v)).length,v,v===view)).join('')+'</div><div class="row">'+Object.entries({'':'كل الأقسام',...kinds}).filter(([v])=>!allowed||!v||allowed.includes(v)).map(([v,l])=>button('kind',l,v,v===kind)).join('')+'</div><p role="status">'+html(msg)+'</p></div>'+(items.map(card).join('')||(waiting||msg?'':'<section class="card">لا توجد مواد مطابقة حالياً.</section>'))
 }
 function act(op,id){
  if(op==='back'){focus='';repaint();return}
  if(op==='view'){if(admin){kind='';$('editorQuery').value='';if(!waiting&&!msg.startsWith('تعذّر'))msg=''}view=id;repaint();return}
  if(op==='kind'){if(admin&&!waiting&&!msg.startsWith('تعذّر'))msg='';kind=id;repaint();return}
  if(op==='refresh')return load();
  const r=rows.find(x=>x.id===id);if(!r)return;
  if(op==='claim'||op==='report')return Service75.showForm(op,'item',id);
  if(op==='edit')return run('edit',{id,version:r.version,title:$('title-'+id).value,summary:$('body-'+id).value});
  const prompt={publish:'هل راجعت المصدر وصلاحية العرض ودقة الملخص وحق عرضه؟ سيظهر للأعضاء.',archive:'أرشفة هذه المادة؟',resolve:'إغلاق جميع البلاغات وطلبات الملكية لهذه المادة بعد التحقق؟ لن تنتقل حقوق الإدارة.',claim:'تأكيد أنك صاحب الإعلان؟ سيتم إرسال معرّف حسابك للإدارة للتدقيق دون نقل الملكية تلقائياً.',report:'إبلاغ الإدارة عن محتوى منتهٍ أو غير دقيق؟'};
  if(prompt[op]&&!confirm(prompt[op]))return;
  return run(op,{id,version:r.version})
 }
 async function file(f){
  if(!f)return;const n=seq;
  try{if(f.size>500000)throw Error();const batch=JSON.parse(await f.text());if(!Array.isArray(batch)||batch.length>100)throw Error();if(n===seq)await run('import',{batch})}
  catch{msg='اختر ملف JSON يحوي حتى 100 مسودة.';repaint()}
  finally{$('batchFile').value=''}
 }
 function load(){return run(admin?'review':'list')}
 function route(key){if(key!=='discover')focus='';kind='';view='all';repaint();return load()}
 return {focusItem,act,page,load,reset,route,file,repaint}
})();
