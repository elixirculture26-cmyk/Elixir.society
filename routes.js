const sections={
  "feed": [
    "الرئيسية",
    {
      "general": "منشور عام",
      "science": "علمي",
      "discussion": "نقاش",
      "experience": "تجربة مهنية"
    }
  ],
  "groups": [
    "المجموعات",
    {
      "clinical": "الصيدلة السريرية",
      "industrial": "الصيدلة الصناعية",
      "graduates": "طلاب وخريجو الصيدلة"
    }
  ],
  "jobs": [
    "الوظائف والورديات",
    {
      "shift": "وردية",
      "full_time": "دوام كامل",
      "part_time": "دوام جزئي",
      "internship": "تدريب"
    }
  ],
  "orgs": [
    "المؤسسات",
    {
      "pharmacy": "صيدلية",
      "company": "شركة دوائية",
      "warehouse": "مستودع",
      "hospital": "مشفى",
      "university": "جامعة"
    }
  ],
  "research": [
    "الأبحاث",
    {
      "study": "بحث علمي",
      "review": "مراجعة علمية",
      "summary": "ملخص بحث"
    }
  ],
  "courses": [
    "الدورات والفعاليات",
    {
      "course": "دورة",
      "event": "فعالية",
      "workshop": "ورشة عمل",
      "seminar": "ندوة"
    }
  ],
  "ads": [
    "الإعلانات",
    {
      "professional": "إعلان مهني",
      "institutional": "إعلان مؤسسي"
    }
  ]
};
function routeOf(code){
 for(const [key,[section,map]] of Object.entries(sections)){
  if(Object.hasOwn(map,code))return {key,section,kind:map[code],text:section+'  /  '+map[code]}
 }
 return {key:'unknown',section:'غير محدد',kind:'غير محدد',text:'وجهة غير معروفة'}
}
async function fetchAllPosts(get){
 const output=[];
 for(let offset=0;;){
  const rows=await get('/rest/v1/elixir_posts?select=id,author,body,status,created_at,route_code&order=created_at.desc,id.desc&limit=200&offset='+offset);
  if(!Array.isArray(rows))throw Error('posts');
  output.push(...rows);if(rows.length<200)return output;offset+=rows.length
 }
}
