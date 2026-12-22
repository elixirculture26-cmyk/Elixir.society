const syZone='Asia/Damascus';
const syDay=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:syZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const syClock=t=>new Intl.DateTimeFormat('en-GB',{timeZone:syZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
const syStamp=t=>t?syDay(t)+' '+syClock(t):'—';
function period(s){return s?.starts?'<bdi dir="ltr">'+syStamp(s.starts)+' → '+(syDay(s.ends)===syDay(s.starts)?syClock(s.ends):syStamp(s.ends))+'</bdi>':''}
function progressOf(a,s){
 if(a.stage==='withdrawn')return 'ملغى أو مسحوب';
 if(a.stage==='declined')return 'لم يُقبل';
 if(a.confirmed)return 'مثبّت';
 if(s?.starts&&+new Date(s.starts)<=Date.now())return 'انقضى موعد التثبيت';
 if(a.stage==='accepted')return s?.starts?'بانتظار تثبيت الصيدلي':'قُبل التواصل';
 return 'بانتظار الناشر'
}
function trail(a){
 return [['التقديم',a.date],['القرار',a.decided],['التثبيت',a.confirmed],['الإلغاء',a.cancelled]].filter(r=>r[1]).map(([k,t])=>k+' <bdi dir="ltr">'+syStamp(t)+'</bdi>').join(' · ')
}
