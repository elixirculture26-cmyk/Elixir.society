const Service75=(()=>{
 const $=id=>document.getElementById(id),admin=!!$('panel'),h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const rpc=(op,args={})=>(admin?request:api)('/rest/v1/rpc/elixir_service75','POST',{op,args});
 const state={open:'قيد المراجعة',accepted:'مقبول',dismissed:'مرفوض'};
 let serial=0,queue=[],timer;
 function reset(){serial++;queue=[];clearInterval(timer);if(admin)for(const id of ['capacity75','reports75','claims75'])$(id).replaceChildren()}
 function showForm(verb,kind,id){
 const claim=verb==='claim',list=claim?['تأكيد ملكية الإعلان','تصحيح تفاصيل الإعلان','طلب سحب الإعلان']:['الفرصة منتهية','معلومات غير دقيقة','احتيال أو تضليل','انتهاك الخصوصية','محتوى غير مناسب','سبب آخر'];
 modal('<form class="case75" id="case75"><h3>'+(claim?'طلب إثبات ملكية الإعلان':'إبلاغ عن إعلان أو منشور')+'</h3><p>'+(claim?'يظهر اسمك ومعرّف حسابك للإدارة للتحقق. يمكنك طلب التصحيح أو السحب. لا ينتقل إليك التحكم بالإعلان تلقائياً.':'يراجع المدير البلاغ دون عرض اسمك في قائمته. لا يُحذف الإعلان تلقائياً.')+'</p><label>نوع الطلب<select id="reason75">'+list.map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>'+(claim?'اذكر صلتك بالجهة وما يتيح التحقق من طلبك':'تفاصيل تساعد على المراجعة')+'<textarea id="note75" rows="4" maxlength="500" '+(claim?'required':'')+'></textarea></label><small>لا ترسل وثائق أو بيانات حساسة.</small><p role="status" id="response75"></p><button>إرسال للإدارة</button> <button class="alt" type="button" onclick="closeModal()">إلغاء</button></form>');
 const form=$('case75'),out=$('response75');
 form.onsubmit=async e=>{e.preventDefault();const note=$('note75').value.trim(),reason=$('reason75').value;
 if((claim||reason==='سبب آخر')&&note.length<6){out.textContent='أضف تفاصيل كافية للمراجعة.';return}
 const b=form.querySelector('button');b.disabled=true;
 try{const r=await rpc(verb,{kind,id,reason,note});if(form!==$('case75'))return;closeModal();notify(r.created?'وصل الطلب للإدارة. تابعه في «بلاغاتي وطلباتي».':'لديك طلب مفتوح لهذا الإعلان.')}
 catch{out.textContent='تعذّر تأكيد الإرسال. راجع طلباتك واتصالك.';b.disabled=false}}
 }
 function card(r){
 const claim=r.verb==='claim',id=r.id;
 const link=admin&&/^https:\/\/[^\s]+$/.test(r.url||'')?'<a target="_blank" rel="noopener noreferrer" href="'+h(r.url)+'">المصدر الأصلي ↗</a>':'';
 return '<article class="ticket75"><small>'+(claim?'طلب ملكية':'بلاغ')+' · '+h(syStamp(r.created))+' · '+h(state[r.decision])+'</small><h3>'+h(r.title)+'</h3>'+
 (admin&&claim?'<p>صاحب الطلب · '+h(r.claimant)+'</p><small dir="ltr">'+h(r.account)+'</small>':'')+
 '<p><b>'+h(r.reason)+'</b></p><p>'+h(r.note)+'</p>'+(admin?'<details><summary>استعراض المحتوى</summary><p>'+h(r.body)+'</p>'+link+'</details>':'')+
 (r.decided?'<small>القرار · '+h(syStamp(r.decided))+'</small>':'')+
 (admin&&r.decision==='open'&&/^[a-f0-9-]{36}$/.test(id)?'<button data-op="accepted" data-case="'+id+'">'+(claim?'تأكيد بعد التحقق':'قبول البلاغ')+'</button> <button class="alt" data-op="dismissed" data-case="'+id+'">رفض</button>':'')+'</article>'
 }
 async function mine(){
 modal('<h3>بلاغاتي وطلباتي</h3><p>الطلبات المفتوحة وقرارات آخر 90 يوماً. القرار لا يغيّر الإعلان أو صلاحياته تلقائياً.</p><div id="mine75">جارٍ التحميل…</div><button onclick="closeModal()">إغلاق</button>');
 const root=$('mine75');try{root.innerHTML=(await rpc('mine')).map(card).join('')||'لا توجد طلبات.'}catch{root.textContent='تعذّر تحميل الطلبات.'}
 }
 function draw(){
 for(const [id,type] of [['reports','report'],['claims','claim']]){
 const list=queue.filter(r=>r.verb===type),open=list.filter(r=>r.decision==='open'),past=list.filter(r=>r.decision!=='open');
 $(id+'Count75').textContent=open.length;
 $(id+'75').innerHTML=(open.map(card).join('')||'<p>لا توجد طلبات مفتوحة.</p>')+'<details><summary>قرارات آخر 90 يوماً · '+past.length+'</summary>'+past.map(card).join('')+'</details>'
 }}
 function capacity(d){
 const mb=Number(d.bytes)/1000000,percent=mb/5;
 if(!Number.isFinite(mb))throw Error();
 const level=d.readonly?'الكتابة متوقفة':percent>=90?'تحذير عاجل · راجع السعة الآن':percent>=75?'تنبيه · خطط للتوسعة':'ضمن الحد المرجعي';
 $('capacity75').innerHTML='<div class="meter75 '+(d.readonly||percent>=90?'red':percent>=75?'amber':'')+'"><b>'+level+'</b><p dir="ltr">'+mb.toFixed(1)+' / 500 MB · '+percent.toFixed(1)+'%</p><progress max="100" value="'+Math.min(100,percent)+'"></progress></div><small>حجم قاعدة التطبيق فقط. تنبيه عند 75% و90% من مرجع الخطة المجانية. القرص وسجلات الكتابة لها استهلاك مستقل.</small> <a href="https://supabase.com/dashboard/project/gndjvrdmnscqhpnzbgeh/reports/database" target="_blank" rel="noopener">مراجعة القرص في Supabase ↗</a>'
 }
 async function refresh(){
 if(!admin||!token)return;
 const n=++serial;
 await Promise.all([rpc('queue').then(rows=>{if(n===serial){queue=rows;draw()}}).catch(()=>{if(n===serial)for(const id of ['reports','claims']){$(id+'75').textContent='تعذّر جلب الطلبات.';$(id+'Count75').textContent='—'}}),
 rpc('capacity').then(d=>{if(n===serial)capacity(d)}).catch(()=>{if(n===serial)$('capacity75').textContent='تعذّر قياس السعة. تحقّق من لوحة Supabase.'})])
 }
 function start(){
 clearInterval(timer);refresh();timer=setInterval(()=>{if(!document.hidden)refresh()},300000);
 $('review75').onclick=async e=>{const b=e.target;if(!b.dataset.case||!confirm('تسجيل القرار لهذا الطلب فقط؟ لا يغيّر القرار حالة الإعلان أو صلاحياته.'))return;
 b.disabled=true;const n=epoch;
 try{await rpc(b.dataset.op,{id:b.dataset.case});if(n===epoch)await refresh()}catch{if(n===epoch){msg('تحقق من حالة الطلب ثم أعد المحاولة.');refresh()}}}
 }
 return {showForm,mine,start,reset,refresh,capacity}
})();
