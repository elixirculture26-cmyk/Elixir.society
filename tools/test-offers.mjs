import assert from 'node:assert/strict';
import {offerHTML,unpack,serialize,offerEditor,readOffer} from '../js/shared/opportunity.js';
const example={id:'a',kind:'job',title:'صيدلانية',area:'دمشق',summary:'دمشق\nصيدلانية\nتطلب صيدلية موظفة للدوام الجزئي\nالعنوان: قرب المدرسة\nالدوام: صباحي\nتواصل معنا عالتلغرام حصراً لنشر فرص العمل على الرقم',phone:'٠٩١٢٣٤٥٦٧٨'};
const render=(extra={})=>offerHTML({...example,...extra});
const html=render();
assert(!html.includes('لنشر فرص'));
assert.equal(html.match(/صيدلانية/g).length,1);
assert(html.indexOf('الدوام')<html.indexOf('المنطقة')&&html.indexOf('المنطقة')<html.indexOf('العنوان')&&html.indexOf('العنوان')<html.indexOf('التواصل'));
assert(html.includes('https://wa.me/963912345678')&&html.includes('https://t.me/+963912345678'));
assert(!/wa.me|t.me\//.test(render({phone:'0111234567'})));
assert(!render({phone:''}).includes('href'));
for(const [channel,ok,no] of [['تلغرام','t.me/','wa.me/'],['واتساب','wa.me/','t.me/'],['اتصال فقط','tel:','wa.me/']]){
 const result=render({summary:example.summary+'\nوسيلة التواصل: '+channel});
 assert(result.includes(ok)&&!result.includes(no));
}
for(const kind of ['job','investment','shift']){
 const row={...example,kind,title:'<script>',summary:'عن الفرصة: <img src=x> فرصة جديدة\nالمنطقة: حمص\nالعنوان: "وسط البلد"'};
 const data=unpack(row);
 assert(!offerHTML(row).includes('<img')&&!offerEditor(row).includes('<script>'));
 const root={querySelectorAll:()=>Object.entries(data).map(([part,value])=>({dataset:{part},value}))};
 const result=readOffer(row,root,row.title,row.phone);
 assert.equal(result.issue,'');
 assert.equal(result.summary,serialize(kind,data));
 assert.deepEqual(unpack({...row,summary:result.summary}),data);
}
console.log('PASS opportunity layout, editing, phone channels, escaping and missing fields');
