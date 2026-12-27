export const cleanName = name => String(name || '').trim().replace(/^(?:(?:د\s*[.۔]|دكتور(?:ة)?\s+|dr\.\s*|د\s+)\s*)+/iu,'').trim();
export function professionalName(meta={}, name='') {
  const title = meta.elixir_doctor ?? (/صيدل[يا]/.test(meta.elixir_profession || '') && !/طالب|طالبة|مساعد/.test(meta.elixir_profession || '') || cleanName(name)!==name.trim());
  return title && cleanName(name) ? 'د. '+cleanName(name) : name;
}
const norm = v => String(v||'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065fـ]/g,'').trim();
const tokens = v => norm(v).split(/[,،;؛\n]/).map(s=>s.trim()).filter(Boolean);
export function rank(data, profile={}) {
  const p=data.prefs || {}, areas=tokens(p.areas), terms=tokens(p.terms);
  const skills=tokens(profile.skills), city=norm(profile.city);
  const out=[];
  for(const x of data.offers || []) {
    if(p.kind && p.kind!=='all' && x.kind!==p.kind) continue;
    const place=norm(x.area), body=norm([x.title,x.body].join(' '));
    const why=[],unknown=[];
    let score=0;
    if(areas.length) {
      if(!areas.some(a=>place.includes(a) || body.includes(a))) continue;
      why.push('المنطقة'); score+=25;
    } else if(city && place.includes(city)){why.push('مدينتك'); score+=25;}
    if(terms.length){
      if(!terms.some(s=>body.includes(s))) continue;
      why.push('مجال العمل');score+=20;
    }
    if(skills.some(k=>k.length>2 && body.includes(k))){score+=15;why.push('مهارة من ملفك');}
    if(p.kind && p.kind!=='all'){why.push('نوع الفرصة');score+=10;}
    if(x.starts && x.ends) {
      const day=x.starts.slice(0,10), wd=new Date(day+'T12:00Z').getUTCDay();
      if(p.off?.includes(day) || data.busy?.some(([a,b])=>x.starts<b && x.ends>a)) continue;
      if(p.hours?.length) {
        if(x.ends.slice(0,10)!==day || !p.hours.some(w=>Number(w.day)===wd && w.start<=x.starts.slice(11,16) && w.end>=x.ends.slice(11,16))) continue;
        why.push('الوقت');score+=30;
      }
    } else if(p.hours?.length) unknown.push('توقيت غير مؤكد');
    const exact=why.length>0 && !unknown.length;
    out.push({...x,why,unknown,score,exact});
  }
  return out.sort((a,b)=>Number(b.exact)-Number(a.exact)||b.score-a.score);
}
