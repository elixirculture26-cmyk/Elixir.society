// Check new passwords locally. Never normalize the value passed to Auth.
export function passwordProblem(value,email=''){
 const cleaned=value.normalize('NFKC').toLowerCase().trim()
  .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))
  .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
 if(Array.from(cleaned).length<12)return 'استخدم 12 محرفاً على الأقل دون احتساب الفراغات في الطرفين.';
 const simple=cleaned.replace(/[^\p{L}\p{N}]/gu,'');
 const local=email.trim().toLowerCase().split('@')[0].replace(/[^\p{L}\p{N}]/gu,'');
 if(local.length>=5&&simple.includes(local))return 'اختر عبارة لا تتضمن اسم بريدك الإلكتروني.';
 const weak='اختر عبارة أطول من كلمات غير مترابطة وتجنّب التكرار والتسلسلات الشائعة.';
 if(new Set(cleaned).size<5||/^(.{1,12})\1+$/u.test(cleaned)||/^(password|passw0rd|qwerty|qwertyuiop|admin|administrator|iloveyou|elixir|كلمةالمرور|كلمةالسر|صيدلي|صيدلاني|الصيدلة|سوريا)\d*$/u.test(simple))return weak;
 if(simple.length>=8&&['0123456789','9876543210','abcdefghijklmnopqrstuvwxyz','qwertyuiopasdfghjklzxcvbnm','ابجدهوزحطيكلمنسعفصقرشتثخذضظغ'].some(v=>v.repeat(6).includes(simple)))return weak;
 return '';
}
