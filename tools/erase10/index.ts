import {createClient} from 'npm:@supabase/supabase-js@2';
const origin='https://elixir-society.elixir-culture26.workers.dev';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(status:number,erased=false)=>Response.json({erased},{status,headers});
Deno.serve(async req=>{
 if(req.headers.get('origin')!==origin)return reply(403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405);
 const authorization=req.headers.get('authorization')||'';
 if(!authorization.startsWith('Bearer '))return reply(401);
 try{
  const {id,confirm}=await req.json();
  if(typeof id!=='string'||id.length!==36||confirm!=='حذف نهائي')return reply(400);
  const url=Deno.env.get('SUPABASE_URL')!;
  const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
  const userClient=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth,global:{headers:{Authorization:authorization}}});
  const identity=await userClient.auth.getUser(authorization.slice(7));
  const me=identity.data.user?.id;
  if(identity.error||!me)return reply(401);
  const check=await userClient.rpc('elixir_rights10',{op:'prepare_erase',args:{id,confirm}});
  if(check.error||check.data?.subject!==me)return reply(check.error?.code==='PT409'?409:403);
  const server=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
  const result=await server.auth.admin.deleteUser(me);
  if(result.error||result.data.user?.id!==me)return reply(500);
  return reply(200,true);
 }catch{return reply(400)}
});
