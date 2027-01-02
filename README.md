# Elixir | مجتمع الصيادلة

موقع ثابت (HTML وCSS وJavaScript) يتصل بـ Supabase. لا يحتاج إلى أداة بناء.

## النشر
ارفع محتويات المجلد إلى الاستضافة. ملف `.assetsignore` يمنع Cloudflare من نشر ما لا يخص الزوار. عند الرفع اليدوي لا ترفع: `.github` و`.claude` و`tools` و`sql` و`README.md` و`.oxlintrc.json`.

`config.js` يحوي رابط المشروع ومفتاح النشر العام ومفتاح Turnstile العام (Site Key) فقط. مفتاح Turnstile السري مكانه إعدادات Supabase. إذا أضفت نطاقاً للموقع فأضفه في Hostname Management داخل Turnstile. لا تضع فيه مفتاح `secret` أو `service_role`. إذا تغيّر رابط Supabase فعدّله أيضاً في `_headers`، وإذا تغيّر عنوان الموقع فعدّله في `js/core/config.js`.

## البنية
| المجلد | المسؤولية |
|---|---|
| `js/core` | الشبكة، الإجراءات، النوافذ، أدوات العرض |
| `js/shared` | ما تستخدمه صفحة الأعضاء والإدارة معاً |
| `js/member` | صفحة الأعضاء، تبدأ من `main.js` |
| `js/admin` | لوحة الإدارة، تبدأ من `main.js` |
| `css` | `base` الأساس، `components` المكونات، ثم ملف لكل صفحة |
| `sql` | ملفات قاعدة البيانات |

الوحدات المشتركة لا تعرف في أي صفحة تعمل. كل صفحة تعرّف نفسها عبر `configureHost` في `main.js`.

## قواعد تحفظ السرعة
- لا تطلب جدولاً كاملاً. المنشورات والأعضاء على دفعات، والبحث في الخادم.
- لا تضف `setInterval` يطلب الشبكة. أضف العدد الجديد إلى `elixir_pulse83` واستقبله عبر `onPulse`.
- الصور تُطلب وحدها ولمن يظهر على الشاشة فقط.

## قواعد تحفظ الأمان
- لا تكتب `onclick` داخل HTML. استخدم `data-click="الاسم"` وسجّل الإجراء بـ `actions`. سياسة CSP ترفض غير ذلك.
- كل نص من الخادم يدخل HTML يمر عبر `esc`.
- إخفاء زر ليس حماية. الصلاحية يقررها الخادم دائماً.

## ملفات SQL
الترتيب لمشروع جديد: `setup` ثم `Elixir-Members` ثم `Elixir-Sections` ثم `Elixir-Calendar` ثم `Elixir-Content` ثم `Elixir-Security-78` ثم `Elixir-Security-79` ثم `Elixir-Security-80` ثم `Elixir-Collector-81` ثم `Elixir-Contact-82` ثم `Elixir-Scale-83` ثم دوال 84 (غير محفوظة هنا) ثم `Match86` و`Relief87` و`OfferLayout` و`Desk85` و`Community94` و`Permissions97` و`Push96` و`Sender96` و`Schedule96` و`Release10` و`Hardening101` و`Editor101` و`Supervisor11` ثم `tools/paths12/schema.sql` ثم ملفات 112 ثم `Elixir-Repair-113` ثم `pharmacy114` ثم `Elixir-Pharmacy-115` ثم `Elixir-Pharmacy-116`. هذه الملفات لا تكفي وحدها: دوال الرسائل والدعم والصور والبلاغات والتسجيل موجودة في Supabase فقط. استخرج نسخة منها بـ `Elixir-Export.sql` واحفظها هنا.

## الجمع اليومي
`.github/workflows/collect.yml` يشغّل `tools/collector/collect.py` كل صباح. يقرأ المصادر المفعّلة من لوحة الإدارة ويرسل المواد إلى المراجعة، ولا ينشر شيئاً.
- المفتاح محفوظ في GitHub باسم `ELIXIR_COLLECTOR_KEY`. لتبديله أعد تنفيذ `sql/Elixir-Collector-81.sql`.
- للتشغيل فوراً: Actions ثم «جمع مواد Elixir» ثم Run workflow.
- الاختبار دون شبكة: `python3 tools/collector/test_collect.py`

## الاختبار
```
python3 tools/verify/verify.py
```
يشغّل الموقع على خادم وهمي ولا يلمس Supabase.
