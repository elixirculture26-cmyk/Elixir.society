import webpush from 'npm:web-push@3.6.7';
import {rank} from './member/rank84.js';
const url=Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/elixir_sender96';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}'))[0] as string || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function rpc(op:string,args:unknown){
 const r=await fetch(url,{method:'POST',headers:{apikey:key,...(key.startsWith('ey')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},body:JSON.stringify({op,args})});
 if(!r.ok)throw Error('rejected');
 return r.json();
}
function request(subscription:any,keys:any){
 return webpush.generateRequestDetails(subscription,'Elixir',{TTL:900,urgency:'high',vapidDetails:{
 subject:'https://elixir-society.elixir-culture26.workers.dev/',publicKey:keys.publicKey,privateKey:keys.privateKey}});
}
async function send(row:any,keys:any){
 const data=row.matches;
 if(!row.queued&&(!data||!rank(data,data.profile).some((x:any)=>x.exact||(data.prefs.partial&&!x.gaps.length&&x.why.length))))return 'skip';
 const target=new URL(row.sub.endpoint);
 if(target.protocol!=='https:'||target.port||!/^((fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)|[a-z0-9-]+\.notify\.windows\.com)$/.test(target.hostname))return 'gone';
 const req=request(row.sub,keys);
 const res=await fetch(target,{method:'POST',headers:req.headers,body:req.body,redirect:'error',signal:AbortSignal.timeout(8000)});
 await res.body?.cancel();
 return res.ok?'sent':[404,410].includes(res.status)?'gone':'retry';
}
Deno.serve(async req=>{
 const ticket=req.headers.get('x-dispatch');
 if(req.method!=='POST'||!ticket||!/^[a-f0-9-]{36}$/.test(ticket))return new Response(null,{status:403});
 try{
  const keys=await rpc('take',{ticket,...webpush.generateVAPIDKeys()});
  const proof=webpush.generateVAPIDKeys();
  const dry=request({endpoint:'https://fcm.googleapis.com/fcm/send/local-check',keys:{p256dh:proof.publicKey,auth:'AAAAAAAAAAAAAAAAAAAAAA'}},keys);
  if(!dry.body?.length||!dry.headers.Authorization)throw Error('dry');
  const results=await Promise.all(keys.batch.map(async(row:any)=>({id:row.id,due:row.due,status:await send(row,keys).catch(()=>'retry')})));
  await rpc('done',results);
  return Response.json({signed:true,processed:results.length,retries:results.filter(x=>x.status==='retry').length});
 }catch{return new Response(null,{status:403});}
});
