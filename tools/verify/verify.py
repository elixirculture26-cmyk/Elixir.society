#!/usr/bin/env python3
"""يشغّل Elixir محلياً على خادم وهمي ويثبت أن المسارات الأساسية والحماية تعمل.

الاستخدام:  python3 tools/verify/verify.py [--shots DIR]
يحتاج:      pip install playwright && playwright install chromium
"""
import argparse
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

from mock_backend import PEER, Backend, serve, turnstile, uid

ROOT = Path(__file__).resolve().parents[2]
SECTIONS = "feed saved discover invest library people orgs jobs groups research courses messages ads dashboard".split()
results = []


def check(name, passed, detail=""):
    results.append(bool(passed))
    print(("✓ " if passed else "✗ ") + name + (f"  [{detail}]" if detail and not passed else ""))


class Session:
    """متصفح معزول مع خادم وهمي خاص به."""

    def __init__(self, browser, url, hostile=False, size=(1280, 900)):
        self.url, self.backend, self.errors, self.dialogs = url, Backend(hostile), [], []
        self.context = browser.new_context(viewport={"width": size[0], "height": size[1]}, locale="ar")
        self.context.route("https://*.supabase.co/**", self.backend.handle)
        self.context.route("https://challenges.cloudflare.com/**", turnstile)
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: m.type == "error" and "status of 4" not in m.text and self.errors.append(m.text))
        self.page.on("dialog", lambda d: (self.dialogs.append(d.message), d.accept()))

    def login(self, path="/"):
        p = self.page
        p.goto(self.url + path)
        p.fill("#mail", "rana@example.com")
        p.fill("#pass", "correct-horse-1")
        p.press("#pass", "Enter")
        p.wait_for_selector("#login", state="hidden")
        p.wait_for_timeout(400)
        return self

    def section(self, name):
        self.page.evaluate("s => [...document.querySelectorAll(s)].at(-1).click()", f'#nav [data-click="section"][data-arg="{name}"]')
        self.page.wait_for_timeout(200)

    def desk(self, tab):
        """يفتح قسماً من لوحة الإدارة مع كل ما يُطوى داخله."""
        self.page.click(f'#deskNav [data-tab="{tab}"]')
        self.page.wait_for_timeout(300)
        self.page.evaluate("t => document.querySelectorAll(`#tab${t} > details, #tab${t} > section > details`).forEach(d => d.open = true)", tab)
        self.page.wait_for_timeout(200)

    def called(self, text, op=None):
        return [c for c in self.backend.calls if text in c[1] and (op is None or c[3].get("op") == op)]

    @property
    def pwned(self):
        return self.page.evaluate("!!window.PWN")


def static_checks():
    code = [*ROOT.glob("*.html"), *ROOT.glob("admin/*.html"), *ROOT.glob("js/**/*.js")]
    inline = [f.name for f in code if re.search(r"""\son(click|input|change|toggle|submit|error|load)\s*=\s*["']""", f.read_text(encoding="utf8"))]
    check("لا يوجد كود مضمّن في HTML", not inline, inline)
    secrets = [f.name for f in [*code, ROOT / "config.js"] if re.search(r"sb_secret_|service_role|eyJ[\w-]{20}", f.read_text(encoding="utf8"))]
    check("لا توجد مفاتيح سرية", not secrets, secrets)
    csp = (ROOT / "_headers").read_text(encoding="utf8")
    check("سياسة CSP تمنع الكود المضمّن", "script-src 'self' https://challenges.cloudflare.com;" in csp and "script-src-attr 'none'" in csp)


def security(browser, url):
    s = Session(browser, url).login()
    p = s.page
    p.evaluate("""() => { const d = document.createElement('div'); d.innerHTML = '<img src=x onerror="window.H=1">'; document.body.append(d);
                          const e = document.createElement('script'); e.textContent = 'window.H=1'; document.body.append(e); }""")
    p.wait_for_timeout(200)
    check("المتصفح يرفض تنفيذ كود محقون", not p.evaluate("window.H"))

    for kind in ("", "&type=signup"):
        s = Session(browser, url).login()
        p = s.page
        p.goto("about:blank")
        p.goto(url + "/#access_token=ATTACKER&refresh_token=x&expires_in=3600" + kind)
        p.wait_for_timeout(500)
        asked = p.locator("#confirmAccount").is_visible()
        if asked:
            check("رابط الدخول يعرض بريد الحساب قبل فتحه", "attacker@example.com" in p.inner_text("#confirmAccount"))
            p.click("#confirmAccount button:not(.alt)")
            p.wait_for_timeout(500)
        check(f"رابط مزوّر{kind or ' بلا نوع'} لا يبدّل الحساب", "رنا" in p.inner_text("#identity"))
        check("الرموز أزيلت من عنوان الصفحة", "access_token" not in p.url)
        if asked:
            p.goto("about:blank")
            p.goto(url + "/#access_token=ATTACKER&refresh_token=x&type=signup")
            p.click("#confirmAccount button.alt")
            p.wait_for_timeout(400)
            check("رابط تأكيد البريد الصحيح ما زال يعمل بعد الموافقة", "المهاجم" in p.inner_text("#identity"))

    s = Session(browser, url, hostile=True).login()
    for name in SECTIONS:
        s.section(name)
    for view in ("agenda", "saved", "sent", "inbox", "alerts", "browse"):
        s.page.click(f'#jobTabs [data-arg="{view}"]') if s.page.locator("#jobTabs").count() else (s.section("jobs"), s.page.click(f'#jobTabs [data-arg="{view}"]'))
        s.page.wait_for_timeout(100)
    s.section("people")
    s.page.click('[data-click="chatStart"]')
    s.page.wait_for_timeout(300)
    for action in ("openResume", "openProfile", "myCases"):
        s.page.evaluate("a => document.querySelector(`.menu [data-click=${a}]`).click()", action)
        s.page.wait_for_timeout(200)
        s.page.keyboard.press("Escape")
    for mode in ("all", "track", "todo", "network", "home"):
        s.page.evaluate("m => document.querySelector(`#hubBar [data-arg=${m}]`)?.click()", mode)
        s.page.wait_for_timeout(150)
    s.page.evaluate("document.querySelector('.menu [data-click=rights10]').click()")
    s.page.wait_for_timeout(300)
    s.page.keyboard.press("Escape")
    for path in (["shift"], ["owner"], ["student"]):
        s.backend.paths = path
        s.page.evaluate("document.querySelector('#pathHome [data-click=paths12][data-arg=prefs]').click()")
        s.page.wait_for_timeout(300)
        s.page.evaluate("p => document.querySelector(`#paths12 [data-arg=${p}]`)?.click()", path[0])
        s.page.wait_for_timeout(300)
        for tab in ("team", "calendar", "attendance", "pay", "settings", "home"):
            s.page.evaluate("t => document.querySelector(`#branchPanel114 [data-rx=tab][data-id=${t}]`)?.click()", tab)
            s.page.wait_for_timeout(120)
        if path == ["owner"]:
            check("محتوى خبيث داخل إدارة الصيدلية معروض كنص", s.page.locator("#branchPanel114").count() == 1 and "onerror" in s.page.inner_text("#branchPanel114"))
        s.page.keyboard.press("Escape")
    check("محتوى خبيث في كل أقسام العضو لا يُنفّذ", not s.pwned)

    s = Session(browser, url, hostile=True).login("/admin/")
    s.page.evaluate("document.querySelectorAll('#panel details').forEach(d => d.open = true)")
    shown = 0
    for tab in range(9):
        s.desk(tab)
        shown += len(s.page.inner_text("#panel"))
    s.desk(2)
    s.page.click("#membersButton")
    s.page.wait_for_timeout(600)
    check("محتوى خبيث في لوحة الإدارة لا يُنفّذ", not s.pwned and shown > 2000)
    bad = s.page.evaluate("[...document.querySelectorAll('a')].filter(a => a.protocol === 'javascript:').length")
    check("لا توجد روابط javascript:", bad == 0)


def member(browser, url, shots):
    s = Session(browser, url).login()
    p = s.page
    for name in SECTIONS:
        s.section(name)
        check(f"قسم {name} يعرض محتوى", len(p.inner_text("#main")) > 40)

    s.section("feed")
    p.click(".compose summary")
    p.fill("#newPost", "منشور تجريبي للتحقق من النشر")
    p.click("#sendShared")
    p.wait_for_timeout(300)
    sent = [c for c in s.called("/rest/v1/elixir_posts") if c[0] == "POST"]
    check("نشر منشور يصل إلى الخادم مرة واحدة", len(sent) == 1 and sent[0][3]["body"].startswith("منشور تجريبي"))
    check("تفريغ النموذج بعد النشر", p.input_value("#newPost") == "" and "بانتظار المراجعة" in p.inner_text("#toast"))

    s.backend.fail["elixir_posts?select"] = 422
    p.evaluate("document.querySelector('.compose').open = true")
    p.fill("#newPost", "منشور باسم غير مسموح")
    p.click("#sendShared")
    p.wait_for_timeout(300)
    check("رفض الاسم المنتحل يظهر بسبب واضح والنص محفوظ", "الاسم غير مسموح" in p.inner_text("#postInfo") and p.input_value("#newPost") == "منشور باسم غير مسموح")
    s.backend.fail.clear()

    s.section("jobs")
    p.click('#jobTabs [data-arg="browse"]')
    links = p.eval_on_selector_all("#externalContent .contact a", "a => a.map(x => x.getAttribute('href'))")
    check("رقم التواصل يظهر للعضو باتصال وواتساب", links == ["tel:+963912345678", "https://wa.me/963912345678", "https://t.me/+963912345678"], links)
    p.click(".compose summary")
    p.fill('[data-input="postField"][data-arg="0"]', "وردية ليلية")
    p.fill('[data-input="postField"][data-arg="1"]', "صيدلية الشام")
    p.fill("#jobPhone", "٠٩١٢٣٤٥٦٧٨")
    p.click('[data-click="addSlot"]')
    p.fill('[data-extra="start"][data-input="slotTime"]', "2099-01-01T20:00")
    p.fill('[data-extra="end"][data-input="slotTime"]', "2099-01-02T02:00")
    p.fill("#newPost", "تغطية وردية ليلية")
    p.click("#sendShared")
    p.wait_for_timeout(300)
    jobs = s.called("elixir_match86", "submit")
    args = jobs[0][3]["payload"]["post"] if jobs else {}
    check("نشر وردية بموعد ورقم بأرقام عربية", args.get("phone") == "+963912345678" and args.get("slots") == [{"start": "2099-01-01T20:00", "end": "2099-01-02T02:00"}], args)

    p.click('#jobTabs [data-arg="inbox"]')
    p.click('[data-click="job"][data-arg="accepted"]')
    p.wait_for_timeout(200)
    check("قبول طلب توظيف بعد التأكيد", s.called("elixir_jobs_v6", "accepted") and any("إتاحة رقمي واتساب" in d for d in s.dialogs))

    s.section("people")
    p.click('[data-click="chatStart"]')
    p.fill("#chatBody", "مرحباً")
    p.click("#chatForm [type=submit]")
    p.wait_for_timeout(300)
    messages = s.called("elixir_chat757", "send")
    check("إرسال رسالة لعضو", len(messages) == 1 and messages[0][3]["args"]["peer"] == PEER and p.input_value("#chatBody") == "")

    p.click("#accountMenu summary")
    p.keyboard.press("Escape")
    check("مفتاح Escape يغلق القائمة ويعيد التركيز", not p.evaluate("accountMenu.open") and p.evaluate("document.activeElement.matches('#accountMenu summary')"))
    p.click("#accountMenu summary")
    p.click("#profileButton")
    p.fill("#pName", "إدارة  Elixir")
    p.click("#profileForm [type=submit]")
    check("رفض اسم محجوز في الملف", "محجوز" in p.inner_text("#profileError"))
    p.fill("#pName", "رنا الأحمد")
    p.click('[data-click="addHistory"][data-arg="jobs"]')
    p.click("#profileForm [type=submit]")
    p.wait_for_timeout(300)
    check("حفظ الملف المهني", "رنا الأحمد" in p.inner_text("#identity") and not p.evaluate("modal.open"))

    p.click("#accountMenu summary")
    p.click('[data-click="openResume"]')
    p.fill("#cv-phone", "+963912345678")
    check("السيرة الذاتية تحسب الجاهزية", re.search(r"\d+%", p.inner_text("#cvScore")) and "رنا الأحمد" in p.inner_text("#resume"))
    pdf = p.pdf()
    check("طباعة السيرة تنتج PDF", len(pdf) > 5000)
    if shots:
        Path(shots, "resume.pdf").write_bytes(pdf)
    p.keyboard.press("Escape")

    p.click("#accountMenu summary")
    p.click('[data-click="logout"]')
    p.wait_for_timeout(300)
    clean = p.evaluate("Object.keys(sessionStorage).length === 0") and "رنا" not in p.inner_text("body")
    check("الخروج يمسح الجلسة والبيانات المعروضة", clean and s.called("logout?scope=local"))
    check("لا أخطاء في المتصفح (عضو)", not s.errors, s.errors[:3])

    p.click("#signup")
    p.check('[name="memberPath"][value="shift"]')
    p.fill("#displayName", "عضو جديد")
    p.fill("#mail", "new@example.com")
    p.fill("#pass", "short")
    for box in ("#acceptPrivacy", "#acceptRules"):
        p.check(box)
    p.click("#submitLogin")
    check("رفض كلمة مرور قصيرة", "12 محرفاً" in p.inner_text("#feedback"))
    p.fill("#pass", "long-enough-pass")
    p.click("#submitLogin")
    p.wait_for_timeout(300)
    signup = s.called("/auth/v1/signup")
    data = signup[0][3] if signup else {}
    check("إنشاء حساب مع رمز Turnstile وإصدار السياسة", len(signup) == 1 and data["gotrue_meta_security"]["captcha_token"] and data["data"]["policy760"] == data["data"]["terms10"] == "10.1" and data["data"]["elixir_paths111"] == ["shift"])

    s = Session(browser, url)
    s.page.goto(url + "/#type=recovery&access_token=R")
    s.page.fill("#recoveryNew", "a-new-password-1")
    s.page.fill("#recoveryRepeat", "a-new-password-1")
    s.page.click("#recoverySend")
    s.page.wait_for_timeout(300)
    check("استعادة كلمة المرور تنهي بقية الجلسات", "تم تغيير" in s.page.inner_text("#recoveryTitle") and s.called("logout?scope=global"))


def captcha(browser, url):
    for path in ("/", "/admin/"):
        s = Session(browser, url)
        p = s.page
        p.goto(url + path)
        check(f"لا يُحمّل سكربت خارجي قبل الدخول {path}", not p.evaluate("!!window.turnstile"))
        s.backend.fail["grant_type=password"] = 400
        p.fill("#mail", "rana@example.com")
        p.fill("#pass", "wrong-password")
        p.click("#submitLogin")
        p.wait_for_timeout(300)
        s.backend.fail.clear()
        p.fill("#pass", "correct-horse-1")
        p.click("#submitLogin")
        p.wait_for_selector("#login", state="hidden")
        sent = [c[3].get("gotrue_meta_security", {}).get("captcha_token") for c in s.called("grant_type=password")]
        check(f"رمز جديد لكل محاولة دخول {path}", sent == ["token-1", "token-2"], sent)
        check(f"إزالة الاختبار بعد استخدامه {path}", p.evaluate("turnstile.live.size") == 0 and p.locator("#captcha > *").count() == 0)

        s = Session(browser, url)
        p = s.page
        p.goto(url + path)
        p.evaluate("window.TS_MODE = '110200'")
        p.fill("#mail", "rana@example.com")
        p.fill("#pass", "correct-horse-1")
        p.click("#submitLogin")
        p.wait_for_timeout(300)
        check(f"فشل الاختبار يعرض رمزه ولا يرسل كلمة المرور {path}", "110200" in p.inner_text("#feedback") and not s.called("grant_type=password") and p.is_enabled("#submitLogin"))

        for fails in (2, 9):
            s = Session(browser, url)
            p = s.page
            p.goto(url + path)
            p.evaluate("n => { window.TS_FAIL = n }", fails)
            p.fill("#mail", "rana@example.com")
            p.fill("#pass", "correct-horse-1")
            p.click("#submitLogin")
            p.wait_for_timeout(4000)
            modes = p.evaluate("turnstile.modes")
            if fails == 2:
                check(f"العطل المؤقت 300030 يُعاد تلقائياً ثم ينجح الدخول {path}", p.locator("#login").is_hidden() and modes == ["interaction-only", "always", "always"], modes)
            else:
                check(f"العطل المستمر يتوقف بعد 3 محاولات مع إرشاد {path}", len(modes) == 3 and "نافذة خاصة" in p.inner_text("#feedback") and p.is_enabled("#submitLogin") and p.input_value("#pass"))

        s = Session(browser, url)
        p = s.page
        s.context.route("https://challenges.cloudflare.com/**", lambda r: r.abort())
        p.goto(url + path)
        p.fill("#mail", "rana@example.com")
        p.fill("#pass", "correct-horse-1")
        p.click("#submitLogin")
        p.wait_for_timeout(300)
        check(f"حجب السكربت يعطي رسالة واضحة {path}", "تعذّر تحميل اختبار الأمان" in p.inner_text("#feedback"))

    s = Session(browser, url)
    p = s.page
    p.goto(url)
    p.click("#forgot")
    p.fill("#recoveryMail", "rana@example.com")
    p.click("#recoverySend")
    p.wait_for_timeout(300)
    check("طلب استعادة كلمة المرور يحمل الرمز", "تحقّق من بريدك" in p.inner_text("#recoveryTitle"))


def admin(browser, url):
    s = Session(browser, url).login("/admin/")
    p = s.page
    s.desk(2)
    p.click("#membersButton")
    check("المدير يرى صاحب الحساب والاسم المختلف", "اسم مختلف" in p.inner_text("#items") and PEER[:8] in p.inner_text("#items"))
    p.click('#items article:has-text("ينتظر المراجعة") button:has-text("اعتماد ونشر")')
    p.wait_for_timeout(400)
    patch = [c for c in s.backend.calls if c[0] == "PATCH"]
    check("اعتماد منشور يشترط حالته السابقة", len(patch) == 1 and uid(6) in patch[0][1] and "status=eq.pending" in patch[0][1] and patch[0][3] == {"status": "approved"})
    p.click("#sourcesButton")
    p.click('#sourcesPane details:has(#manualForm) > summary')
    p.select_option('#manualForm [name="kind"]', "course")
    p.fill('#manualForm [name="title"]', "دورة في مراجعة الأدوية")
    p.fill('#manualForm [name="summary"]', "للتواصل 0912345678")
    p.fill('#manualForm [name="url"]', "https://www.facebook.com/groups/1/posts/2/")
    p.click("#manualForm button")
    check("رفض رقم هاتف داخل نص الإضافة اليدوية", "خانة «رقم التواصل»" in p.inner_text("#manualStatus") and not s.called("content_v7", "import"))
    p.fill('#manualForm [name="summary"]', "دورة عملية ليومين في دمشق")
    p.fill('#manualForm [name="phone"]', "٠١١ ٦١٢٣٤٥٦")
    p.click("#manualForm button")
    p.wait_for_timeout(300)
    batch = s.called("content_v7", "import")[0][3]["args"]["batch"]
    check("الإضافة اليدوية تصل إلى المراجعة", batch[0]["kind"] == "course" and batch[0]["phone"] == "+963116123456" and batch[0]["until"] > batch[0]["date"] and "بانتظار المراجعة" in p.inner_text("#manualStatus"))
    draft = p.locator("#editorList article.job")
    draft.locator("details summary").click()
    draft.locator("textarea").first.fill("للتواصل 0933111222")
    draft.locator('[data-arg="edit"]').click()
    check("رقم داخل الملخص: سبب واضح والنص باقٍ", "خانة «رقم التواصل»" in p.inner_text("#toast") and "0933111222" in draft.locator("textarea").first.input_value() and not s.called("content_v7", "edit"))
    draft.locator("textarea").first.fill("مطلوب صيدلي لمستودع أدوية")
    draft.locator('input[type="tel"]').fill("0933 111 222")
    draft.locator('[data-arg="edit"]').click()
    p.wait_for_timeout(300)
    edits = s.called("content_v7", "edit")
    check("حفظ رقم التواصل من لوحة الإدارة", len(edits) == 1 and edits[0][3]["args"]["phone"] == "+963933111222")
    s.desk(3)
    p.fill('#sourceForm [name="label"]', "مصدر داخلي")
    p.fill('#sourceForm [name="url"]', "https://server.internal/")
    p.click("#sourceSave")
    check("رفض رابط مصدر داخلي", not s.called("sources760", "add"))
    check("جلسة المدير لا تُخزّن في المتصفح", p.evaluate("sessionStorage.length + localStorage.length") == 0)
    p.evaluate("() => { const now = Date.now; Date.now = () => now() + 31 * 60000; document.dispatchEvent(new Event('visibilitychange')); }")
    p.wait_for_timeout(600)
    check("الخمول 30 دقيقة ينهي الجلسة على الخادم", s.called("logout?scope=local") and p.locator("#panel").is_hidden())
    check("لا أخطاء في المتصفح (إدارة)", not s.errors, s.errors[:3])

    s = Session(browser, url)
    s.backend.fail["post_owners78"] = 404
    s.login("/admin/")
    s.desk(2)
    s.page.click("#membersButton")
    check("اللوحة تعمل قبل تنفيذ ملف SQL الأمني", s.page.locator("#ownersNotice").is_visible() and s.page.locator("#items article").count() == 8)


def scale(browser, url):
    """يثبت أن الواجهة لا تطلب أكثر مما يظهر، ولا تكرر الطلبات دون سبب."""
    s = Session(browser, url)
    s.backend.extra = 70
    s.context.clock.install()
    p = s.page
    p.goto(url)
    p.fill("#mail", "rana@example.com")
    p.fill("#pass", "correct-horse-1")
    p.press("#pass", "Enter")
    for _ in range(12):
        p.clock.run_for(100)
        p.wait_for_timeout(40)
    settle = lambda: [p.clock.run_for(200) or p.wait_for_timeout(60) for _ in range(6)]
    settle()
    check("الصفحة الأولى 30 منشوراً فقط", p.locator("#items article").count() == 30, p.locator("#items article").count())
    p.click('[data-click="morePosts"]')
    settle()
    check("عرض المزيد يضيف الدفعة التالية", p.locator("#items article").count() == 60, p.locator("#items article").count())

    s.backend.calls.clear()
    for _ in range(10):
        p.clock.run_for(60000)
        p.wait_for_timeout(60)
    idle = [c[1].split("/rpc/")[-1] for c in s.backend.calls]
    pulses = [c for c in idle if c == "elixir_pulse83"]
    check("خمول 10 دقائق: نبضة في الدقيقة وتحديث واحد للفرص", 9 <= len(pulses) <= 11 and len(idle) - len(pulses) <= 3, idle)
    s.backend.calls.clear()
    s.backend.stamp = "2"
    p.clock.run_for(60000)
    p.wait_for_timeout(100)
    check("دعوة بديل جديدة تصل خلال دقيقة دون جلب الفرص", len(s.called("relief87")) == 1 and not s.called("match86"), [c[1][-30:] for c in s.backend.calls])

    s.backend.calls.clear()
    p.fill("#search", "قديم رقم 7")
    settle()
    found = [c for c in s.backend.calls if "elixir_posts" in c[1]]
    check("البحث يتم في الخادم بطلب واحد", len(found) == 1 and p.locator("#items article").count() == 1, len(found))
    p.fill("#search", '"),or(status.eq.rejected')
    settle()
    check("رموز البحث لا تغيّر الشرط", "تعذّر" not in p.inner_text("#items"))
    p.fill("#search", "")
    settle()

    s.backend.calls.clear()
    for name in ("groups", "feed", "groups", "feed"):
        s.section(name)
        settle()
    check("التنقل بين الأقسام لا يعيد جلب ما وصل للتو", len(s.called("elixir_posts")) <= 2 and len(s.called("content_v7")) <= 1, [c[1][:60] for c in s.backend.calls])

    s.section("people")
    settle()
    photos = s.called("photos83")
    check("الدليل: 20 عضواً وصور المعروضين فقط", p.locator("#main article").count() == 20 and len(photos) == 1 and len(photos[0][3]["ids"]) <= 20 and not s.called("members_v3"))
    p.click('[data-click="moreMembers"]')
    settle()
    check("الدليل: الدفعة التالية", p.locator("#main article").count() == 40)
    p.fill("#search", "حلب")
    settle()
    check("الدليل: بحث في الخادم", p.locator("#main article").count() == 1 and s.called("directory83")[-1][3]["q"] == "حلب")
    p.fill("#search", "")
    settle()

    s.section("discover")
    settle()
    s.backend.calls.clear()
    p.locator('#externalContent [data-arg="save"]').first.click()
    settle()
    saves = s.called("content_v7", "save")
    check("حفظ مادة لا يعيد تحميل القائمة", len(saves) == 1 and saves[0][3]["args"]["lean"] and p.locator('#externalContent [data-arg="unsave"]').count() >= 1 and not s.called("content_v7", "list"))

    s.section("saved")
    settle()
    check("المحفوظات تجلب منشوراتها بمعرّفاتها", "وردية مسائية" in p.inner_text("#items"))
    s.section("messages")
    settle()
    s.backend.calls.clear()
    p.clock.run_for(60000)
    p.wait_for_timeout(100)
    check("قائمة الرسائل دون محادثة مفتوحة لا تُحدّث كل 15 ثانية", len(s.called("chat757")) <= 1, len(s.called("chat757")))
    p.locator('[data-click="chatStart"]').first.click()
    settle()
    s.backend.calls.clear()
    p.clock.run_for(60000)
    p.wait_for_timeout(200)
    check("المحادثة المفتوحة تبقى حية", 3 <= len(s.called("chat757", "thread")) <= 5 and not s.called("chat757", "inbox"), len(s.called("chat757", "thread")))
    check("لا أخطاء في المتصفح (الحمل)", not s.errors, s.errors[:3])


def personas(browser, url, shots):
    """أعضاء مختلفون على هواتف مختلفة ينجزون أول مهمة لهم."""
    people = [("طالبة بهاتف صغير", "student", 4, (320, 568)), ("صيدلي مناوب", "shift", 1, (360, 780)), ("صاحب صيدلية", "owner", 0, (390, 844)), ("خريجة على لوحي", "graduate", 3, (820, 1180))]
    for label, path, index, size in people:
        s = Session(browser, url, size=size)
        s.backend.agreed, s.backend.paths = False, [path]
        p = s.page
        overflow = lambda: p.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        p.goto(url)
        p.wait_for_timeout(300)
        wide = [("زائر", overflow())]
        p.click("#signup")
        box = p.locator("#roleChoices input").nth(index)
        box.check()
        p.fill("#displayName", "عضو جديد")
        p.fill("#mail", "new@example.com")
        p.fill("#pass", "sama-zaytoun-nahr")
        p.check("#acceptPrivacy")
        p.check("#acceptRules")
        wide.append(("تسجيل", overflow()))
        if shots:
            p.screenshot(path=f"{shots}/persona-{path}-signup.png", full_page=True)
        p.click("#submitLogin")
        p.wait_for_timeout(300)
        signup = s.called("/auth/v1/signup")
        check(f"{label}: التسجيل يرسل الحالة المهنية", len(signup) == 1 and signup[0][3]["data"]["elixir_paths111"] == [path] and "راجع بريدك" in p.inner_text("#feedback"))
        p.fill("#mail", "rana@example.com")
        p.fill("#pass", "correct-horse-1")
        p.click("#submitLogin")
        p.wait_for_selector("dialog.sheet[open] input[type=checkbox]")
        check(f"{label}: الموافقة مطلوبة قبل الدخول", p.locator("#login").is_visible())
        for box in p.locator("dialog[open] input[type=checkbox]").all():
            box.check()
        p.click('dialog[open] button[value="yes"]')
        p.wait_for_selector("#login", state="hidden")
        p.wait_for_timeout(500)
        for name in SECTIONS:
            s.section(name)
            wide.append((name, overflow()))
        s.section("feed")
        if shots:
            p.screenshot(path=f"{shots}/persona-{path}-home.png")
        p.click('#pathHome .tile111')
        p.wait_for_timeout(400)
        wide.append(("لوحة", p.evaluate("(m => m.scrollWidth - m.clientWidth)(document.querySelector('#modal'))")))
        if path == "owner":
            panel = p.locator("#branchPanel114")
            for tab in ("home", "team", "calendar", "attendance", "pay", "settings"):
                panel.locator(f'.rxTabs [data-rx="tab"][data-id="{tab}"]').click()
                p.wait_for_timeout(120)
                wide.append(("صيدلية " + tab, p.evaluate("(m => m.scrollWidth - m.clientWidth)(document.querySelector('#modal'))")))
            panel.locator('.rxTabs [data-id="team"]').click()
            p.wait_for_timeout(120)
            s.backend.calls.clear()
            check("الحذف النهائي متاح للموظف الموقوف فقط", panel.locator('[data-rx="remove"]').count() == 1)
            panel.locator('[data-rx="remove"]').click()
            p.wait_for_timeout(200)
            check("حذف سجل موظف بعد التأكيد", len(s.called("pharmacy114", "remove")) == 1)
            panel.locator('[data-rx="staff"]').first.click()
            panel.locator('[name="label"]').fill("موظف جديد")
            panel.locator('form [type="submit"]').click()
            check("إضافة موظف تتطلب تأكيد إذنه", not s.called("pharmacy114", "staff"))
            panel.locator('[data-rx="back"]').click()
            panel.locator('.rxTabs [data-id="home"]').click()
            p.wait_for_timeout(120)
            check("صاحب صيدلية: مناوبة الأمس الليلية المستمرة تظهر اليوم", "مستمرة من الأمس" in panel.inner_text())
            check("صاحب صيدلية: الأزرار خارج شبكة الأرقام", panel.locator(".rxMetrics > *").count() == 4 and panel.locator(".rxMetrics button").count() == 0)
            if shots:
                p.screenshot(path=f"{shots}/pharmacy-home.png")
            p.click("#paths12 .rxAds > summary")
            p.click('#paths12 [data-arg="publish"]')
            p.check('[name="branches"]')
            p.fill('[name="body"]', "خبرة سنة على الأقل")
            p.fill('[name="phone"]', "٠٩١٢٣٤٥٦٧٨")
            p.fill('[name="pay"]', "50000")
            p.fill('[name="start"]', "2099-01-01T14:00")
            p.fill('[name="end"]', "2099-01-01T20:00")
            p.click("#paths12 form [type=submit]")
            p.wait_for_timeout(300)
            sent = s.called("paths12", "publish")
            check("صاحب صيدلية: جدولة وردية لفرعه", len(sent) == 1 and sent[0][3]["args"]["phone"] == "+963912345678" and "للمراجعة" in p.inner_text("#paths12 [role=status]"))
        if shots:
            p.screenshot(path=f"{shots}/persona-{path}-desk.png")
        check(f"{label}: لا تمرير أفقي في أي شاشة", all(x <= 0 for _, x in wide), [x for x in wide if x[1] > 0])
        check(f"{label}: لا أخطاء في المتصفح", not s.errors, s.errors[:3])

    s = Session(browser, url, size=(390, 844)).login()
    p = s.page
    check("زر الفريق يعرض عدد تنبيهات العضو", "فريقي ودعواتي · 2" in p.inner_text("#pathHome"), p.inner_text("#pathHome"))
    p.locator('#hubBar [data-arg="all"]').click()
    p.wait_for_timeout(300)
    hub = p.inner_text("#hubPanel")
    check("إلغاء المناوبة يظهر أولاً في مركز الإشعارات", 0 < hub.find("أُلغيت مناوبتك") < hub.find("أُضيفت لك 4 مناوبات") and "طلب عضو الارتباط بسجل رنا" in hub)
    if shots:
        p.locator("#hubPanel").screenshot(path=f"{shots}/team-notices.png")
    p.locator("#hubPanel button", has_text="قراءة كل تنبيهات الفريق").click()
    p.wait_for_timeout(300)
    check("قراءة التنبيهات تزيلها", "أُلغيت مناوبتك" not in p.inner_text("#hubPanel") and "·" not in p.inner_text('#pathHome [data-click="team114"]'))
    text = p.inner_text("body")
    check("لا عبارات تجريبية أمام الأعضاء", "تجريبي" not in text and "للتجربة" not in text)
    s.backend.extra = 3
    s.section("people")
    s.backend.fail["community94"] = 429
    p.locator('[data-click="hub94"][data-arg="connect"]').last.click()
    p.wait_for_timeout(300)
    check("بلوغ حد طلبات التواصل له رسالة واضحة", "بلغت حد" in p.inner_text("#toast"))
    s.backend.fail.clear()
    s.backend.fail["rights10"] = 503
    p.reload()
    p.wait_for_timeout(600)
    s.backend.fail.clear()
    p.reload()
    p.wait_for_timeout(600)
    check("انقطاع مؤقت لا يُخرج العضو من حسابه", p.locator("#login").is_hidden())


def layout(browser, url, shots):
    for width, height in ((320, 640), (390, 844), (820, 1100), (1280, 900)):
        s = Session(browser, url, size=(width, height)).login()
        wide = []
        for name in SECTIONS:
            s.section(name)
            if s.page.evaluate("document.documentElement.scrollWidth > innerWidth"):
                wide.append(name)
            if shots:
                s.page.wait_for_timeout(150)
                s.page.screenshot(path=str(Path(shots, f"{width}-{name}.png")))
        check(f"لا تمرير أفقي عند عرض {width}", not wide, wide)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", help="مجلد لحفظ لقطات الشاشة")
    options = parser.parse_args()
    if options.shots:
        Path(options.shots).mkdir(parents=True, exist_ok=True)
    server, url = serve(ROOT)
    static_checks()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        security(browser, url)
        member(browser, url, options.shots)
        captcha(browser, url)
        admin(browser, url)
        scale(browser, url)
        personas(browser, url, options.shots)
        layout(browser, url, options.shots)
        browser.close()
    server.shutdown()
    print(f"\n{sum(results)}/{len(results)} نجح")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
