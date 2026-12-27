export const cleanName = name => String(name || '').trim().replace(/^(?:(?:د\s*[.۔]|دكتور(?:ة)?\s+|dr\.\s*|د\s+)\s*)+/iu,'').trim();
export function professionalName(meta={}, name='') {
  const title = meta.elixir_doctor ?? (/صيدل[يا]/.test(meta.elixir_profession || '') && !/طالب|طالبة|مساعد/.test(meta.elixir_profession || '') || cleanName(name)!==name.trim());
  return title && cleanName(name) ? 'د. '+cleanName(name) : name;
}
const norm = v => String(v||'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065fـ]/g,'').trim();
const tokens = v => norm(v).split(/[,،;؛\n]/).map(s=>s.trim()).filter(Boolean);
import {defaults,digits,contracts} from '../shared/terms86.js';
export function rank(data,profile={}){
 const p=data.prefs||{},c=p.criteria||{},areas=tokens(p.areas),terms=tokens(p.terms);
 const skills=tokens(profile.skills),city=norm(profile.city),w=data.weights||defaults;
 const years=digits(c.years)||digits(profile.experience),out=[];
 for(const x of data.offers||[]){
  const t=x.terms||{},place=norm(x.area),body=norm([x.title,x.body].join(' '));
  if(p.kind&&p.kind!=='all'&&x.kind!==p.kind)continue;
  if(terms.length&&!terms.some(s=>body.includes(s)))continue;
  const why=[],unknown=[],gaps=[];
  let total=0,points=0;
  function check(k,ok,label,reason){
   total+=Number(w[k]);
   if(ok==null)unknown.push(reason);
   else if(ok){points+=Number(w[k]);why.push(label);}
   else gaps.push(reason);
  }
  if(areas.length&&!areas.some(a=>place.includes(a)||(!place||place.includes('غير محددة'))&&body.includes(a)))continue;
  if(areas.length||city&&p.areas==null)check('area',areas.length?true:place&&!place.includes('غير محددة')?place.includes(city):null,'المنطقة','المنطقة');
  const contract=x.contract||(x.kind==='shift'?'shift':t.contract);
  if(c.contract&&contract&&c.contract!==contract)continue;
  if(c.contract&&!contract)unknown.push('نمط العمل');
  if(c.contract&&contract)why.push(contracts[contract]);
  if(p.kind&&p.kind!=='all')why.push('نوع الفرصة');
  if(c.sector)check('sector',t.sector?t.sector===c.sector:null,'المجال',t.sector?'مجال مختلف':'المجال');
  else if(terms.length||skills.some(k=>k.length>2&&body.includes(k)))check('sector',true,terms.length?'الكلمات المطلوبة':'مهارة من ملفك');
  if(x.starts&&x.ends){
   const day=x.starts.slice(0,10),wd=new Date(day+'T12:00Z').getUTCDay();
   if(p.off?.includes(day)||data.busy?.some(([a,b])=>x.starts<b&&x.ends>a))continue;
   if(p.hours?.length){
    if(x.ends.slice(0,10)!==day||!p.hours.some(h=>+h.day===wd&&h.start<=x.starts.slice(11,16)&&h.end>=x.ends.slice(11,16)))continue;
    check('time',true,'الوقت');
   }
  }else if(p.hours?.length)check('time',null,'','التوقيت');
  if(/^\d{1,2}$/.test(years)&&+years<=80)check('experience',digits(t.years)?+years>=+t.years:null,'الخبرة',digits(t.years)?'تنقصك '+(+t.years-years)+' سنة':'الخبرة');
  if(digits(c.pay)){
   if(!digits(t.pay))check('pay',null,'','الأجر');
   else if(c.currency!==t.currency||c.unit!==t.unit)check('pay',null,'','اختلاف العملة أو فترة الدفع');
   else if(+t.pay<+c.pay&&+t.max>=+c.pay)check('pay',null,'','الحد المطلوب ضمن النطاق وغير مضمون');
   else check('pay',+t.pay>=+c.pay,'الأجر','الأجر أدنى من طلبك');
  }
  const exact=why.length>0&&!unknown.length&&!gaps.length;
  const score=total&&(points||gaps.length)?Math.round(points*100/total):null;
  out.push({...x,why,unknown,gaps,score:score===100&&!exact?null:score,exact});
 }
 return out.sort((a,b)=>Number(b.exact)-Number(a.exact)||Number(!!a.gaps.length)-Number(!!b.gaps.length)||(b.score??-1)-(a.score??-1));
}
