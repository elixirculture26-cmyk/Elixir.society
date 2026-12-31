export const roles={
 owner:['صاحب صيدلية','صيدلياتي','الفروع وتنظيم مناوبات الفريق'],
 shift:['صيدلي مناوب','مناوباتي','التفرّغ والبدائل وجدول العمل'],
 career:['صيدلي في مجال مهني آخر','مسيرتي المهنية','المعامل والتدريس والدعاية والإدارة'],
 graduate:['حديث التخرّج وأبحث عن عمل','بداية مسيرتي','السيرة الذاتية وفرص البداية'],
 student:['طالب صيدلة','مجتمعي الجامعي','التدريب والأنشطة والمجموعات']
};
export function validPaths(input){
 if(!Array.isArray(input)||input.some(k=>typeof k!=='string'||!Object.hasOwn(roles,k)))return [];
 const all=[...new Set(input)];
 return all.includes('student')&&all.length!==1?[]:all;
}
export function choices(current=[],allowStudent=true){
 return Object.entries(roles).filter(([id])=>allowStudent||id!=='student').map(([id,[label,,sub]])=>`<label class="choice111"><input type="checkbox" name="memberPath" value="${id}" ${current.includes(id)?'checked':''}><span><b>${label}</b><small>${sub}</small></span></label>`).join('');
}
export const selected=root=>validPaths([...root.querySelectorAll('[name=memberPath]:checked')].map(e=>e.value));
export function bindChoices(root,change){
 root.onchange=e=>{
  if(e.target.name!=='memberPath')return;
  if(e.target.checked)for(const item of root.querySelectorAll('[name=memberPath]')){
   if((item.value==='student')!==(e.target.value==='student'))item.checked=false;
  }
  change?.(selected(root));
 };
}
