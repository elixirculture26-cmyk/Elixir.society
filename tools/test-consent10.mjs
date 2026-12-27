import assert from 'node:assert/strict';
globalThis.window={ELIXIR:{url:'https://mock.supabase.co',publishableKey:'sb_publishable_fake'}};
let decision='no',recorded=false,opened=0,member=false;
globalThis.document={
 addEventListener(){},body:{append(){}},getElementById(){return {}},
 createElement(){return {remove(){},showModal(){
  opened++;
  assert.match(this.innerHTML,/privacy.html/);
  assert.match(this.innerHTML,/terms.html/);
  assert.equal(this.innerHTML.match(/checkbox/g).length,2);
  this.returnValue=decision;this.onclose()
 }}}
};
globalThis.fetch=async (url,opt)=>{
 if(url.endsWith('/user'))return Response.json({id:'demo'});
 if(url.includes('/logout'))return Response.json({});
 assert.ok(url.endsWith('elixir_rights10'));
 const {op,args}=JSON.parse(opt.body);
 if(op==='accept'){
  assert.deepEqual(args,{privacy:'10.0',terms:'10.0'});
  recorded=true;
 }
 return Response.json({agreed:recorded?'2026-12-27':null,blocked:[],items:[]});
};
const {enter,onEnter,hasSession,leave}=await import('../js/member/session.js');
const session={access:'test',until:Date.now()+500000};
onEnter(()=>member=true);
await enter(session);
assert.ok(!member&&!hasSession()&&!recorded);
decision='yes';
await enter(session);
assert.ok(member&&recorded);
leave();
await enter(session);
assert.equal(opened,2);
console.log('PASS consent, refusal and returning member');
