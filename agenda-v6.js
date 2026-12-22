let chosenDay='',weekOffset=0,agendaMode='free';
function resetAgenda(){chosenDay='';weekOffset=0;agendaMode='free'}
function slotFor(id){return jobState?.slots?.find(s=>s.job===id)}
function timeEditor(f){
 const rows=f.slots||=[];
 return '<div class="timebox"><b>مواعيد العمل بتوقيت دمشق</b><p class="small">'+(f.route_code==='shift'?'أضف موعداً واحداً على الأقل.':'اختياري للوظيفة ذات الساعات المحددة. اتركه فارغاً للوظيفة المستمرة.')+' كل موعد بطاقة مستقلة لمقعد واحد. اختر تاريخ اليوم التالي لنهاية الوردية الليلية.</p>'+rows.map((r,i)=>'<div class="times">'+['start','end'].map((k,j)=>'<label>'+(j?'النهاية':'البداية')+'<input type="datetime-local" dir="ltr" required value="'+esc(r[k])+'" oninput="formFor(tab).slots['+i+'].'+k+'=this.value"></label>').join('')+'<button class="alt mini" onclick="formFor(tab).slots.splice('+i+',1);render()">حذف</button></div>').join('')+(rows.length<30?'<button class="alt mini" onclick="addSlot()">+ إضافة موعد</button>':'')+'</div>'
}
function addSlot(){const f=formFor('jobs');(f.slots??=[]).push({start:'',end:''});render()}
function validateTimes(f){
 const rows=f.slots||[];
 if(f.route_code==='shift'&&!rows.length)return 'أضف موعد الوردية.';
 if(rows.some(r=>!r.start||!r.end||r.start>=r.end||r.start.replace('T',' ')<=syStamp(Date.now())))return 'تحقق من البداية والنهاية. يجب أن تبدأ المواعيد في المستقبل بتوقيت دمشق.';
 if(new Set(rows.map(r=>r.start+r.end)).size!==rows.length)return 'أزل الموعد المكرر.';
 return ''
}
function dayAt(i){return syDay(Date.parse(syDay(Date.now())+'T12:00:00Z')+(weekOffset*7+i)*86400000)}
function myConfirmed(s){return jobState.requests.some(a=>!a.incoming&&a.job===s.job&&a.confirmed&&a.stage==='accepted')}
function overlaps(s){return jobState.slots.some(t=>t.job!==s.job&&myConfirmed(t)&&Date.parse(t.starts)<Date.parse(s.ends)&&Date.parse(t.ends)>Date.parse(s.starts))}
function drawAgenda(){
 if(!jobState)return jobIssue?'':'جارٍ تحميل المفكرة…';
 const mine=agendaMode==='mine',all=jobState.slots||[];
 const slots=all.filter(s=>mine?myConfirmed(s):s.state==='free'&&jobState.active.includes(s.job)&&!jobState.mine.includes(s.job));
 const rows=slots.map(s=>({s,p:posts.find(p=>p.id===s.job&&p.status==='approved')})).filter(r=>r.p);
 const shown=matching(rows,(r,q)=>find(q,r.p.body,r.p.author,routeOf(r.p.route_code).text));
 const days=Array.from({length:7},(_,i)=>dayAt(i));
 const inDay=(s,d)=>syDay(s.starts)<=d&&(syDay(s.ends)>d||syDay(s.ends)===d&&syClock(s.ends)!=='00:00');
 const filtered=shown.filter(({s})=>days.some(d=>(!chosenDay||chosenDay===d)&&inDay(s,d)));
 const cmd=(c,l,on=false)=>'<button class="mini '+(on?'':'alt')+'" onclick="'+c+'">'+l+'</button>';
 return '<section class="card"><h3>مفكرة العمل · دمشق</h3><div class="row">'+cmd("agendaMode='free';render()",'المتاح',!mine)+cmd("agendaMode='mine';render()",'وردياتي المثبّتة',mine)+'</div><div class="row">'+cmd("weekOffset--;chosenDay='';render()",'السابق')+cmd("weekOffset=0;chosenDay='';render()",'من اليوم')+cmd("weekOffset++;chosenDay='';render()",'التالي')+cmd("chosenDay='';render()",'الأسبوع كاملاً',!chosenDay)+'</div><div class="week">'+days.map((d,i)=>cmd("chosenDay=dayAt("+i+");render()",new Date(d+'T12:00Z').toLocaleDateString('ar-SY',{weekday:'short',timeZone:syZone})+'<br><bdi>'+d.slice(5)+'</bdi><br>'+shown.filter(({s})=>inDay(s,d)).length,d===chosenDay)).join('')+'</div><small>عدد المواعيد في كل يوم. تظهر الوردية الليلية في اليومين.</small></section>'+
 (filtered.map(({s,p})=>'<article class="card"><div class="timebox">'+period(s)+'</div><b>'+esc(p.author)+' · '+routeOf(p.route_code).text+'</b><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(p.body)+'</p>'+jobButtons(p.id)+'</article>').join('')||'<section class="card">لا توجد مواعيد مطابقة للفترة المحددة.</section>')
}
