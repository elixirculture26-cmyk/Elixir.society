import assert from 'node:assert/strict';
const noop=()=>{},handlers={},nodes={};
const node=()=>({elements:{namedItem:get},value:'',dataset:{},innerHTML:'',hidden:false,isConnected:true,
 addEventListener:noop,replaceChildren:noop,after:noop,append:noop,setAttribute:noop,
 classList:{add:noop,toggle:noop,remove:noop},matches:()=>false,showPopover:noop,
 showModal(){this.open=true},close(){this.open=false},querySelector:()=>node(),querySelectorAll:()=>[]});
function get(id){return nodes[id]??=node()}
Object.assign(globalThis,{document:{getElementById:get,addEventListener:(k,fn)=>(handlers[k]??=[]).push(fn),querySelectorAll:()=>[],body:node(),createElement:node},
 window:{ELIXIR:{url:'https://mock.supabase.co',publishableKey:'sb_publishable_fake'},addEventListener:noop},location:{hash:'',search:''},history:{replaceState:noop},setInterval:noop});
let admin=false,sessionId='a';
globalThis.fetch=async (url,opt)=>{
 let val=[];
 if(url.endsWith('elixir_watch11'))val=JSON.parse(opt.body).op==='reports'?[{ending:new Date().toISOString(),metrics:{auto:2},previous:{auto:1}}]:{
 health:{last_run:new Date().toISOString()},summary:{open:1,critical:1},today:{},devices:0,admins:['a'],history:[],edits:[],
 rules:[{code:'R04',title:'رسوم',enabled:true,action:'hold'}],alerts:[{scope:'external',code:'R04',ref:'x',subject:'<img>',effect:'hold',severity:4}]};
 if(url.includes('token?'))val={user:{id:sessionId},access_token:'test'};
 if(url.includes('elixir_admins?'))val=admin?[{user_id:'a'}]:[];
 if(url.endsWith('desk85'))val={people:[{name:'عضو',id:'b',active:true},{name:'مدير',admin:true,id:'a'}],members:[],external:[],events:[],cases:[],at:new Date().toISOString()};
 if(url.endsWith('permissions97'))val={blocked:['chat'],rev:1,reason:'اختبار'};
 if(url.endsWith('rights10'))val=JSON.parse(opt.body).op==='queue'?[]:{items:[],blocked:[],limited:false};
 return Response.json(val);
};
await import('../js/admin/desk85.js');
const {signedIn}=await import('../js/admin/session.js');
const login=()=>get('login').onsubmit({preventDefault:noop});
const wait=()=>new Promise(r=>setTimeout(r,25));
await login();assert.equal(signedIn(),false);
admin=true;await login();await wait();assert.ok(signedIn());
get('deskNav').onclick({target:{closest:()=>({dataset:{tab:'1'}})}});
assert.match(get('roles').innerHTML,/queue10/);
assert.equal((get('roleList').innerHTML.match(/تعديل الصلاحيات/g)||[]).length,1);
const click=async dataset=>{
 for(const h of handlers.click)h({type:'click',target:{closest:q=>q in {'[data-act]':1,'[data-click]':1}&&dataset[q.slice(6,-1)]?{dataset}:null}});
 await wait();
};
await click({act:'role',key:'b'});
assert.equal((get('rights97').innerHTML.match(/type="checkbox"/g)||[]).length,6);
assert.equal((get('rights97').innerHTML.match(/ checked/g)||[]).length,5);
for(const act of ['queue10','rule10']){
 await click({act,key:'b'});
 assert.ok(get('modal').open);
 assert.match(get('rights10').innerHTML,act==='queue10'?/الاعتراضات/:/إصدار قرار/);
 await click({click:'closeModal'});
 assert.equal(get('modal').open,false);
}
console.log('PASS admin session, role controls, appeals and close');
get('deskNav').onclick({target:{closest:()=>({dataset:{tab:'8'}})}});
await wait();
assert.match(get('monitor11').innerHTML,/&lt;img&gt;/);
assert.match(get('health11').innerHTML,/1 حرج/);
for(const [watch,pattern] of Object.entries({rules:/حفظ القاعدة/,members:/التوثيق/,posts:/جمع آلي/,sources:/عداد المحرّر/,audit:/تقييم المدير/,day:/CSV/,week:/CSV/,month:/CSV/})){
 await get('monitor11').onclick({target:{closest:()=>({dataset:{watch}})}});
 assert.match(get('monitor11').innerHTML,pattern);
}
console.log('PASS supervisor tabs and report comparison');
