export const sections = {
  feed: ['الرئيسية', { general: 'منشور عام', science: 'علمي', discussion: 'نقاش', experience: 'تجربة مهنية' }],
  groups: ['المجموعات', { clinical: 'الصيدلة السريرية', industrial: 'الصيدلة الصناعية', graduates: 'طلاب وخريجو الصيدلة' }],
  jobs: ['الوظائف والورديات', { shift: 'وردية', full_time: 'دوام كامل', part_time: 'دوام جزئي', internship: 'تدريب' }],
  orgs: ['المؤسسات', { pharmacy: 'صيدلية', company: 'شركة دوائية', warehouse: 'مستودع', hospital: 'مشفى', university: 'جامعة' }],
  research: ['الأبحاث', { study: 'بحث علمي', review: 'مراجعة علمية', summary: 'ملخص بحث' }],
  courses: ['الدورات والفعاليات', { course: 'دورة', event: 'فعالية', workshop: 'ورشة عمل', seminar: 'ندوة' }],
  ads: ['الإعلانات', { professional: 'إعلان مهني', institutional: 'إعلان مؤسسي' }],
};

export const postStatus = { pending: 'بانتظار المراجعة', approved: 'منشور', rejected: 'مرفوض' };

export function routeOf(code) {
  for (const [key, [section, kinds]] of Object.entries(sections)) {
    if (Object.hasOwn(kinds, code)) return { key, section, kind: kinds[code], text: section + ' / ' + kinds[code] };
  }
  return { key: 'unknown', section: 'غير محدد', kind: 'غير محدد', text: 'وجهة غير معروفة' };
}

export async function fetchAllPosts(get) {
  const posts = [];
  for (;;) {
    const page = await get('/rest/v1/elixir_posts?select=id,author,body,status,created_at,route_code&order=created_at.desc,id.desc&limit=200&offset=' + posts.length);
    if (!Array.isArray(page)) throw new Error('posts');
    posts.push(...page);
    if (page.length < 200) return posts;
  }
}
