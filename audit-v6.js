let auditRows=[],auditSeq=0;
function resetAudit(){auditSeq++;auditRows=[];byId('auditList').innerHTML='';byId('auditSearch').value='';byId('auditDay').value='';byId('auditCount').textContent=''}
async function auditLoad(){
 if(!token)return;
 const n=++auditSeq;
 try{const r=await request('/rest/v1/rpc/elixir_jobs_v6','POST',{op:'audit',args:{}});if(n!==auditSeq)return;
 auditRows=r;paintAudit()}
 catch(e){if(n!==auditSeq)return;resetAudit();byId('auditCount').textContent='تعذر تحميل سجل التوظيف. تحقق من تحديث قاعدة البيانات.';if(e.message==='401')err(e)}
}
function auditText(v){return String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function paintAudit(){
 const q=byId('auditSearch').value.trim().toLowerCase(),d=byId('auditDay').value;
 const list=auditRows.filter(r=>(!d||r.starts&&syDay(r.starts)===d)&&[r.title,r.place,r.author,r.batch,routeOf(r.kind).text,...r.rows.map(a=>a.name+' '+a.ref+' '+progressOf(a,r))].join(' ').toLowerCase().includes(q));
 byId('auditCount').textContent='الفرص '+list.length+' · الطلبات '+list.reduce((v,r)=>v+r.rows.length,0)+' · المثبّتة '+list.filter(r=>r.rows.some(a=>a.confirmed&&a.stage==='accepted')).length;
 byId('auditList').innerHTML=list.map(r=>'<article class="card"><b>'+auditText(r.title)+' · '+auditText(r.place)+'</b><p>'+routeOf(r.kind).text+' · '+labels[r.status]+' · الناشر '+auditText(r.author)+'</p><div class="dest">'+(r.starts?period(r)+' · مجموعة '+auditText(r.batch.slice(0,8)):'دون موعد محدد')+'</div>'+ (r.rows.map(a=>'<p><b>'+auditText(a.name)+'</b> <bdi>#'+auditText(a.ref)+'</bdi> · '+progressOf(a,r)+'<br><small>'+trail(a)+'</small></p>').join('')||'لا توجد طلبات')+'</article>').join('')
}
