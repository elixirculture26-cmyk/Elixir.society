#!/usr/bin/env python3
"""يجمع مواد Elixir من المصادر المفعّلة في لوحة الإدارة، ويرسلها إلى «بانتظار المراجعة».

لا ينشر شيئاً. يحفظ عنواناً وملخصاً قصيراً ورابط المصدر. رقم صاحب الإعلان في حقل مستقل، وتُحذف الأرقام والحسابات من النص.
التشغيل:  ELIXIR_COLLECTOR_KEY=... python3 tools/collector/collect.py [--dry-run]
مع --dry-run يعرض النتائج ولا يرسلها. لا يحتاج إلى أي حزمة خارجية.
"""
import argparse
import html
import ipaddress
import json
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AGENT = "ElixirCollector/1.0 (+https://elixir-society.elixir-culture26.workers.dev/)"
DAMASCUS = timezone(timedelta(hours=3))
MAX_BYTES = 3_000_000
JOB_AGE, NEWS_AGE = 10, 21  # أقدم عمر مقبول بالأيام
LINKS_PER_PAGE = 8

# مدة العرض بعد تاريخ النشر. قاعدة البيانات لا تقبل للوظائف أكثر من 14 يوماً.
SHOW_DAYS = {"job": 14, "shift": 14, "investment": 30, "news": 30, "course": 21, "science": 180, "research": 180, "org": 180}
FEED_OF = {"job": "jobs", "shift": "jobs", "investment": "property", "news": "news", "org": "news", "course": "news", "science": "papers", "research": "papers"}
RSS = {"https://sana.sy/health/": "https://sana.sy/health/feed/",
       "https://www.ema.europa.eu/en/news/": "https://www.ema.europa.eu/en/news.xml",
       "https://www.fda.gov/drugs/": "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/drugs/rss.xml"}
FOREIGN = {"www.ema.europa.eu": "وكالة الأدوية الأوروبية", "www.fda.gov": "إدارة الغذاء والدواء الأمريكية"}

PHARMACY = re.compile(r"صيدل|صيادل|دوائي|أدوية|ادوية|pharmac", re.I)
SEEKER = re.compile(r"(أ|ا)بحث عن (عمل|فرصة|وظيفة)|يبحث عن (عمل|فرصة|وظيفة)|تبحث عن (عمل|فرصة|وظيفة)|أرغب بالعمل|^\s*(أنا|انا) صيدل")
UNLAWFUL = re.compile(r"(تأجير|تاجير|إيجار|ايجار|بيع)\s*(ال)?(ترخيص|شهادة|شهاده)|(ترخيص|شهادة|شهاده)\s*(ل)?(لإيجار|لايجار|للإيجار|للايجار|للبيع)")
SALE = re.compile(r"للبيع|للاستثمار|للإيجار|للايجار|للتسليم|للضمان")
PLACE = re.compile(r"صيدلي[ةه]|مستودع|محل")
WANTED = re.compile(r"مطلوب|فرص[ةه] عمل|شاغر|للعمل|توظيف|vacancy|job title", re.I)
SHIFT = re.compile(r"وردي[ةه]|ورديات|مناوب[ةه]|تغطي[ةه]")
LEARN = re.compile(r"دور[ةه]|ورش[ةه]|مؤتمر|ملتقى|ندو[ةه]|محاضر[ةه]")
ENDED = re.compile(r"اختتم|تختتم|اختتام|ختام")
CITIES = ["ريف دمشق", "دمشق", "حلب", "حمص", "حماة", "حماه", "اللاذقية", "طرطوس", "إدلب", "ادلب", "درعا", "السويداء", "القنيطرة", "دير الزور", "الرقة", "الحسكة", "القامشلي"]
MONTHS = {"كانون الثاني": 1, "شباط": 2, "آذار": 3, "نيسان": 4, "أيار": 5, "حزيران": 6, "تموز": 7, "آب": 8, "أيلول": 9, "تشرين الأول": 10, "تشرين الثاني": 11, "كانون الأول": 12,
          "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "مايو": 5, "يونيو": 6, "يوليو": 7, "أغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12}


# ---------- الشبكة ----------

def check_public(url):
    """يرفض أي عنوان ليس HTTPS عاماً، حتى بعد إعادة التوجيه."""
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https" or parts.port not in (None, 443) or parts.username or not parts.hostname:
        raise ValueError("رابط غير مسموح")
    for info in socket.getaddrinfo(parts.hostname, 443, proto=socket.IPPROTO_TCP):
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise ValueError("عنوان غير عام")


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Web:
    """قراءة مهذبة: تحترم robots.txt، وتنتظر بين الطلبات إلى الموقع نفسه."""

    def __init__(self):
        self.opener = urllib.request.build_opener(SafeRedirect)
        self.rules, self.last = {}, {}

    def raw(self, url):
        check_public(url)
        request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Language": "ar,en;q=0.8"})
        with self.opener.open(request, timeout=30) as response:
            data = response.read(MAX_BYTES)
            return data.decode(response.headers.get_content_charset() or "utf-8", "replace")

    def robots(self, host):
        if host not in self.rules:
            rules = urllib.robotparser.RobotFileParser()
            try:
                rules.parse(self.raw(f"https://{host}/robots.txt").splitlines())
            except urllib.error.HTTPError as error:
                rules.allow_all = 400 <= error.code < 500 and error.code not in (401, 403)
                rules.disallow_all = not rules.allow_all
            self.rules[host] = rules
        return self.rules[host]

    def get(self, url):
        host = urllib.parse.urlsplit(url).hostname
        rules = self.robots(host)
        if not rules.can_fetch(AGENT, url):
            raise PermissionError("الموقع لا يسمح بالجمع الآلي (robots.txt)")
        pause = min(float(rules.crawl_delay(AGENT) or 2), 30)
        wait = self.last.get(host, 0) + pause - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        try:
            return self.raw(url)
        finally:
            self.last[host] = time.monotonic()


# ---------- النص ----------

class Text(HTMLParser):
    """يستخرج نصاً عادياً من HTML، ويحفظ فواصل الأسطر."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1
        elif tag in ("br", "p", "div", "li", "h1", "h2", "h3"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def plain(markup):
    parser = Text()
    parser.feed(markup or "")
    parser.close()
    return "".join(parser.parts)


FOOTER = re.compile(r"➿|تواصل معنا|راسلنا|لنشر (فرص|إعلان|اعلان)|لنشر الإعلان|تابعونا|للمزيد من فرص")
PHONE = re.compile(r"(?<!\d)(?:(?:\+|00)?963|0)[\s\-]?(?:9\d|[1-8]\d)(?:[\s\-]?\d){6,7}(?!\d)")


def own_text(text):
    """نص صاحب الإعلان وحده، دون تذييل القناة الذي يحمل رقم مديرها."""
    found = FOOTER.search(text)
    return text[: found.start()] if found else text


def phone_of(text):
    """أول رقم سوري في نص الإعلان بصيغته الدولية. الجوال يُقدّم على الأرضي."""
    western = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"))
    numbers = []
    for found in PHONE.findall(western):
        digits = re.sub(r"^(00963|963|0)", "", re.sub(r"\D", "", found))
        if re.fullmatch(r"9\d{8}|[1-8]\d{7,8}", digits):
            numbers.append("+963" + digits)
    return next((n for n in numbers if n.startswith("+9639")), numbers[0] if numbers else "")


def clean(text):
    """يحذف الهواتف والروابط والحسابات والرموز التعبيرية، ويرتب المسافات."""
    text = re.sub(r"https?://\S+|www\.\S+|\S+@\S+|@\w+", " ", text)
    text = re.sub(r"[+٠-٩0-9][٠-٩0-9\s\-/.()]{6,}[٠-٩0-9]", " ", text)
    text = re.sub(r"\S*(الواتس|واتساب|الاتصال على|للتواصل|التواصل على)[^\n]*", " ", text)
    text = re.sub(r"[#*_|<>`~]+", " ", text)
    text = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe0f\u25a0-\u27bf\u2b00-\u2bff\U0001f000-\U0001faff]", " ", text)
    lines = [re.sub(r"\s+", " ", line).strip(" -–—•.،:") for line in text.splitlines()]
    return "\n".join(line for line in lines if len(line) > 1)


def shorten(text, limit):
    if len(text) <= limit:
        return text
    return text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ،.:-") + "…"


def city(text):
    return next((name.replace("حماه", "حماة").replace("ادلب", "إدلب") for name in CITIES if name in text.replace("_", " ")), "سوريا")


def classify(text):
    """نوع المادة، أو None إذا كانت لا تخص الصيادلة أو لا يصح عرضها."""
    if not PHARMACY.search(text) or SEEKER.search(text) or UNLAWFUL.search(text):
        return None
    wanted = WANTED.search(text)
    if SALE.search(text) and PLACE.search(text) and not re.search(r"مطلوب (صيدلي|صيدلان)[^ةه]", text):
        return "investment"
    if LEARN.search(text) and not wanted:
        return "course"
    if wanted:
        return "shift" if SHIFT.search(text) else "job"
    return None


def material(kind, title, area, summary, url, posted, today, phone=""):
    limit = JOB_AGE if kind in ("job", "shift") else NEWS_AGE
    if not posted or posted > today or (today - posted).days > limit:
        return None
    title, summary = shorten(clean(title).replace("\n", " "), 140), shorten(clean_facts(summary), 780)
    if len(title) < 4 or len(summary) < 8:
        return None
    contact = {"phone": phone} if phone and kind in ("job", "shift", "investment", "course") else {}
    return {**contact, "kind": kind, "title": title, "area": shorten(area, 85), "summary": summary, "url": url,
            "date": posted.isoformat(), "until": (posted + timedelta(days=SHOW_DAYS[kind])).isoformat()}


def clean_facts(summary):
    return re.sub(r"[٠-٩0-9]{8,}", " ", summary).strip()


# ---------- المصادر ----------

def offer_draft(kind, tidy, original, area):
    """Suggest labeled facts for review. Only the editor finalizes the description."""
    facts, lines = [], []
    aliases = {"الراتب": "الأجر", "الموقع": "العنوان", "المتطلبات": "الشروط",
               "الدوام": "موعد الوردية" if kind == "shift" else "الدوام"}
    for line in tidy.splitlines():
        if line in (area, "إعلان توظيف", "فرصة عمل", "التواصل", "هاتف", "تفاصيل الصيدلية"):
            continue
        m = re.fullmatch(r"(المنطقة|العنوان|الموقع|الراتب|الأجر|المساحة|السعر|التجهيزات|الشروط|المتطلبات|الدوام|موعد الوردية)\s*[:：]\s*(.+)", line)
        if m:
            if m[1] == "المنطقة":
                region = m[2]
                area = (area + " · " + region if area and area not in ("سوريا", region) and area not in region else region)[:85]
            else:
                facts.append(aliases.get(m[1], m[1]) + ": " + m[2])
        elif line not in lines:
            lines.append(line)
    if phone_of(original):
        wa = re.search(r"واتس(?:اب| اب)?|wa\.me/", original)
        tg = re.search(r"تي?لي?[غج]رام|t\.me/\+", original)
        if wa or tg:
            facts.append("وسيلة التواصل: " + ("واتساب وتلغرام" if wa and tg else "واتساب" if wa else "تلغرام"))
        elif re.search(r"اتصال (?:فقط|حصر)", original):
            facts.append("وسيلة التواصل: اتصال فقط")
    return area, shorten("\n".join(lines + facts) or tidy, 760)


def telegram(web, url, today):
    channel = url.rstrip("/").split("/")[-1]
    page = web.get(f"https://t.me/s/{channel}")
    for block in re.split(r'(?=<div class="tgme_widget_message_wrap)', page)[1:]:
        post = re.search(r'data-post="([\w]+/\d+)"', block)
        body = re.search(r'<div class="tgme_widget_message_text js-message_text"[^>]*>(.*?)</div>', block, re.S)
        when = re.search(r'<time[^>]+datetime="([^"]+)"', block)
        if not (post and body and when):
            continue
        text = own_text(re.sub(r"[\u200b-\u200f\u2060]", "", plain(body[1])))
        kind = classify(text)
        if not kind:
            continue
        tidy = clean(text)
        lines = tidy.split("\n")
        heading = next((line for line in lines if PHARMACY.search(line) and len(line) >= 12), lines[0] if lines else "")
        posted = datetime.fromisoformat(when[1]).astimezone(DAMASCUS).date()
        area = city(text)
        if kind in ("job", "shift", "investment"):
            area, tidy = offer_draft(kind, tidy, text, area)
        yield material(kind, shorten(heading, 110), area, tidy, f"https://t.me/s/{post[1]}", posted, today, phone_of(text))


def tag(block, name):
    found = re.search(rf"<{name}(?:\s[^>]*)?>(.*?)</{name}>", block, re.S)
    if not found:
        return ""
    return html.unescape(re.sub(r"^\s*<!\[CDATA\[|\]\]>\s*$", "", found[1])).strip()


def rss_date(text):
    for zone, offset in ((" EST", " -0500"), (" EDT", " -0400")):
        text = text.replace(zone, offset)
    return parsedate_to_datetime(text).astimezone(DAMASCUS).date()


def rss(web, url, today):
    # تحليل متسامح: خلاصة سانا مثلاً ليست XML سليماً تماماً.
    for block in re.findall(r"<item\b.*?</item>", web.get(RSS[url]), re.S)[:40]:
        title, link = plain(tag(block, "title")), tag(block, "link").replace("http://", "https://", 1)
        body = plain(plain(tag(block, "description")))
        host = urllib.parse.urlsplit(link).hostname
        if not host:
            continue
        posted = rss_date(tag(block, "pubDate"))
        if host in FOREIGN:
            summary = f"المصدر: {FOREIGN[host]}\nاللغة: الإنجليزية\n" + shorten(clean(body), 260)
            yield material("news", title, FOREIGN[host], summary, link, posted, today)
            continue
        text = title + "\n" + body
        if PHARMACY.search(text):
            kind = "course" if LEARN.search(title) and not ENDED.search(text) else "news"
            yield material(kind, title, city(text), shorten(clean(body), 260) or "راجع الخبر كاملاً لدى المصدر.", link, posted, today)


def europe_pmc(web, url, today):
    query = '(TITLE:pharmacist OR TITLE:"clinical pharmacy") AND OPEN_ACCESS:y sort_date:y'
    types = {"Randomized Controlled Trial": "تجربة سريرية عشوائية", "Systematic Review": "مراجعة منهجية", "Meta-Analysis": "تحليل تلوي", "Review": "مراجعة علمية", "Observational Study": "دراسة رصدية"}
    page = web.get("https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=" + urllib.parse.quote(query, safe="():") + "&format=json&resultType=core&pageSize=40")
    count = {"science": 0, "research": 0}
    for row in json.loads(page).get("resultList", {}).get("result", []):
        published = [name.lower() for name in row.get("pubTypeList", {}).get("pubType", [])]
        if row.get("source") != "MED" or not re.fullmatch(r"\d+", str(row.get("id", ""))) or not row.get("firstPublicationDate"):
            continue
        if not any(name in ("journal article", "research-article", "review", "review-article") for name in published):
            continue
        kind = "science" if any("review" in name for name in published) else "research"
        count[kind] += 1
        if count[kind] > 6:
            continue
        study = next((label for name, label in types.items() if name.lower() in published), "مقالة بحثية")
        journal = (row.get("journalInfo") or {}).get("journal", {}).get("title", "غير محدد")
        summary = f"نوع الدراسة: {study}\nالمجلة: {shorten(journal, 120)}\nالإتاحة: نص كامل مفتوح\nاللغة: الإنجليزية"
        yield material(kind, plain(row.get("title", "")).rstrip("."), "أبحاث الصيدلة", summary, f"https://europepmc.org/article/MED/{row['id']}", date.fromisoformat(row["firstPublicationDate"]), today)


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.found, self.href, self.text = [], None, []

    def handle_starttag(self, name, attrs):
        if name == "a":
            self.href, self.text = dict(attrs).get("href"), []

    def handle_data(self, data):
        if self.href:
            self.text.append(data)

    def handle_endtag(self, name):
        if name == "a" and self.href:
            self.found.append((self.href, re.sub(r"\s+", " ", " ".join(self.text)).strip()))
            self.href = None


def page_date(page):
    """تاريخ نشر الإعلان من بياناته المنظمة أو من نصه."""
    found = re.search(r'"datePosted"\s*:\s*"(\d{4}-\d\d-\d\d)|"datePublished"\s*:\s*"(\d{4}-\d\d-\d\d)|article:published_time"\s+content="(\d{4}-\d\d-\d\d)', page)
    if found:
        return date.fromisoformat(next(filter(None, found.groups())))
    text = plain(page)
    found = re.search(r"(?:تاريخ النشر|نشر في|نُشر في)\s*:?\s*(\d{1,2})\s+(" + "|".join(MONTHS) + r")\s*،?\s*(\d{4})", text)
    return date(int(found[3]), MONTHS[found[2]], int(found[1])) if found else None


def website(web, url, today):
    """موقع عام أضافته الإدارة: عنوان الإعلان ورابطه فقط، دون نسخ نصه."""
    parser = Links()
    parser.feed(web.get(url))
    host, seen = urllib.parse.urlsplit(url).hostname, set()
    for href, text in parser.found:
        link = urllib.parse.urljoin(url, href).split("#")[0]
        if len(seen) >= LINKS_PER_PAGE:
            return
        if link in seen or "?" in link or not link.startswith(url) or link == url or len(text) < 8 or not PHARMACY.search(text):
            continue
        kind = classify(text)
        if not kind:
            continue
        seen.add(link)
        page = web.get(link)
        found = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
        title = re.sub(r"\s+", " ", plain(found[1])).strip() if found else text
        yield material(kind, shorten(title, 110), city(title + " " + text), f"إعلان منشور لدى {host}.\nراجع المصدر لمعرفة التفاصيل والشروط وطريقة التقديم.", link, page_date(page), today)


def collect(web, url, today):
    if url.startswith("https://t.me/"):
        adapter = telegram
    elif url in RSS:
        adapter = rss
    elif url.startswith("https://europepmc.org/"):
        adapter = europe_pmc
    else:
        adapter = website
    return [item for item in adapter(web, url, today) if item]


# ---------- الإرسال ----------

def settings():
    text = (ROOT / "config.js").read_text(encoding="utf8")
    return [re.search(rf'{name}\s*:\s*"([^"]+)"', text)[1] for name in ("url", "publishableKey")]


def call(op, args=None):
    base, key = settings()
    body = json.dumps({"secret": os.environ["ELIXIR_COLLECTOR_KEY"].strip(), "op": op, "args": args or {}}).encode()
    request = urllib.request.Request(base + "/rest/v1/rpc/elixir_collect81", data=body, headers={"apikey": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as error:
        hint = {401: "المفتاح غير صحيح", 403: "المفتاح غير صحيح", 404: "نفّذ Elixir-Collector-81.sql أولاً"}.get(error.code, "خطأ من الخادم")
        sys.exit(f"تعذّر الاتصال بقاعدة البيانات: {hint} ({error.code})")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="عرض النتائج دون إرسالها")
    options = parser.parse_args()
    if not os.environ.get("ELIXIR_COLLECTOR_KEY", "").strip():
        sys.exit("المفتاح ELIXIR_COLLECTOR_KEY غير موجود. أضفه في GitHub: Settings > Secrets and variables > Actions")
    today, web, groups, failed = datetime.now(DAMASCUS).date(), Web(), {}, 0
    sources = call("sources")
    health = []
    for source in sources:
        try:
            items = collect(web, source["url"], today)
        except Exception as error:  # مصدر معطل لا يوقف البقية
            health.append({"url": source["url"], "ok": False})
            failed += 1
            print(f"✗ {source['label']}: {type(error).__name__}: {error}")
            continue
        health.append({"url": source["url"], "ok": True})
        print(f"✓ {source['label']}: {len(items)} مادة")
        for item in items:
            groups.setdefault(FEED_OF[item["kind"]], []).append(item)
            if options.dry_run:
                print("   ", item["kind"], "|", item["title"], "|", item["date"], "|", item["url"])
    if not options.dry_run:
        try:
            call("health11", {"sources": health})
        except (Exception, SystemExit):
            print("تعذّر تسجيل حالة المصادر. يستمر إرسال المسودات.")
        for feed, items in groups.items():
            total = {"added": 0, "duplicate": 0, "rejected": 0}
            for start in range(0, len(items), 100):
                for name, value in call("submit", {"feed": feed, "items": items[start:start + 100]}).items():
                    total[name] += value
            print(f"{feed}: جديد {total['added']} · مكرر {total['duplicate']} · مرفوض {total['rejected']}")
    if sources and failed == len(sources):
        sys.exit("فشلت كل المصادر.")


if __name__ == "__main__":
    main()
