export function addDays(day,n){
 const d=new Date(day+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
export function range(day,mode){
 const d=new Date(day+'T12:00Z');
 if(mode==='month')return {date:day.slice(0,7)+'-01',days:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()};
 if(mode==='week')return {date:addDays(day,-(d.getUTCDay()+1)%7),days:7};
 return {date:day,days:1};
}
export function totals(rows){
 let minutes=0,pay=0,late=0,absent=0,present=0,closed=0,planned=0;
 for(const d of rows){
  if(d.status==='absent')absent++;
  if(d.status==='planned')planned++;
  if(d.status!=='present')continue;
  present++;
  late+=Math.max(0,Math.floor((Date.parse(d.arrived)-Date.parse(d.starts))/60000));
  if(!d.left_at)continue;
  minutes+=Math.round((Date.parse(d.left_at)-Date.parse(d.arrived))/60000);
  pay+=Number(d.pay);closed++;
 }
 return {minutes,pay,late,absent,present,closed,planned};
}
