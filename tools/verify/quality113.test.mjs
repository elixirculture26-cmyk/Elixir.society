import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roles,validPaths,choices,bindChoices} from '../../js/member/roles111.js';
import {nameProblem} from '../../js/member/names.js';
import {professionalName} from '../../js/member/rank84.js';
import {passwordProblem} from '../../js/core/password101.js';
import {readiness} from '../../js/admin/readiness113.js';
import {probe112} from '../../js/admin/probe112.js';
const file=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
for(const [role,title] of Object.entries({owner:'صيدلياتي',shift:'مناوباتي',career:'مسيرتي المهنية',graduate:'بداية مسيرتي',student:'مجتمعي الجامعي'})){
 test('registration: '+role,()=>{
  assert.deepEqual(validPaths([role,role]),[role]);
  assert.equal(roles[role][1],title);
  assert.ok(choices().includes('value="'+role+'"'));
 });
}
test('student is exclusive, other paths combine',()=>{
 assert.deepEqual(validPaths(['owner','shift']),['owner','shift']);
 for(const bad of [['owner','student'],['constructor'],['__proto__'],null,['admin']])assert.deepEqual(validPaths(bad),[]);
 const inputs=['student','owner','shift'].map(value=>({name:'memberPath',value,checked:true}));
 const root={querySelectorAll:sel=>inputs.filter(x=>!sel.includes(':checked')||x.checked)};
 let result;
 bindChoices(root,v=>result=v);
 root.onchange({target:inputs[0]});
 assert.deepEqual(result,['student']);
 inputs[1].checked=true;root.onchange({target:inputs[1]});assert.deepEqual(result,['owner']);
});
test('name, title, password and consent links',()=>{
 assert.equal(professionalName({elixir_doctor:true},'د. د. رنا'),'د. رنا');
 assert.equal(professionalName({elixir_doctor:false},'رنا'),'رنا');
 assert.ok(nameProblem(''));assert.ok(nameProblem('الإدارة'));assert.equal(nameProblem('رنا الخطيب'),'');
 assert.ok(passwordProblem('short'));assert.equal(passwordProblem('Sample-Blue!79Qz'),'');
 const html=file('index.html');
 assert.match(html,/for="displayName".*الاسم<\/label>/);
 for(const link of ['privacy','terms'])assert.ok(html.includes('href="/'+link+'.html"'));
});
test('missing, stale and failed telemetry never yields full readiness',()=>{
 const now='2027-01-01T00:00:00Z',h={checked:now,watch:now};
 const b={state:'ok',guard:true,jobs:3,waiting:0,last:now,backup:now,total:10};
 assert.equal(readiness(h,true,b).count,6);
 assert.equal(readiness(null,false,null).count,0);
 for(const change of [{waiting:1},{state:'failed'},{backup:'2026-10-01'},{guard:false},{jobs:2},{total:0}])
  assert.ok(readiness(h,true,{...b,...change}).count<6);
});
test('archive probe fails closed',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json(true));
 assert.equal(await probe112('fixture','fixture','check'),true);
 mock.mock.mockImplementation(async()=>new Response('failure',{status:503}));
 assert.equal(await probe112('fixture','fixture','check'),false);
});
test('backup guard and admin report SQL contracts',()=>{
 assert.match(file('sql/report112.sql'),/before delete on elixir_editorial.items/i);
 assert.match(file('sql/report112.sql'),/revoke all on function public.elixir_continuity112\(\) from public,anon/i);
 assert.match(file('sql/continuity112.sql'),/Missing confirmed archive version/);
});

import {range,totals} from '../../js/member/pay114.js';
test('Damascus weekly and monthly calendar boundaries',()=>{
 assert.deepEqual(range('2027-01-01','week'),{date:'2026-12-26',days:7});
 assert.equal(range('2028-02-10','month').days,29);
});
test('Only completed attendance earns fixed pay, including overnight duty',()=>{
 const d={starts:'2027-01-01T22:00:00+03:00',arrived:'2027-01-01T22:05:00+03:00',left_at:'2027-01-02T06:00:00+03:00',status:'present',pay:500};
 assert.deepEqual(totals([d,{...d,status:'absent'},{...d,left_at:null},{...d,status:'cancelled'}]),{minutes:475,pay:500,late:10,absent:1,present:2,closed:1,planned:0});
});
