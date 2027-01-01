export async function probe112(ref,apikey,rpc){
 try{
  const res=await fetch('https://'+ref+'.supabase.co/rest/v1/rpc/'+rpc,{
   method:'POST',headers:{apikey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)});
  return res.ok && await res.json()===true;
 }catch{return false}
}
export const archive112=()=>probe112('lykorherglbjrrhrvilj','sb_publishable_0zva8JzXJIyJSV15WF9uvA_GaS5tOQp','elixir_live112');

export async function copyDay112(){
 try{
  const res=await fetch('https://lykorherglbjrrhrvilj.supabase.co/rest/v1/rpc/elixir_copy_day112',{method:'POST',headers:{apikey:'sb_publishable_0zva8JzXJIyJSV15WF9uvA_GaS5tOQp','Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)});
  if(!res.ok)return false;
  const day=await res.json();
  return day===null||/^\d{4}-\d{2}-\d{2}$/.test(day)?day:false;
 }catch{return false}
}
