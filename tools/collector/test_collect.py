#!/usr/bin/env python3
"""اختبار قارئ المصادر على صفحات نموذجية، دون اتصال بالشبكة."""
import json
import unittest
from datetime import date

import collect as c

TODAY = date(2026, 12, 25)


def message(n, text, day="2026-12-24"):
    return (f'<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="chan/{n}">'
            f'<div class="tgme_widget_message_text js-message_text" dir="auto">{text}</div>'
            f'<a class="tgme_widget_message_date"><time datetime="{day}T20:41:00+00:00" class="time">20:41</time></a></div></div>')


class Fake:
    def __init__(self, pages):
        self.pages = pages

    def get(self, url):
        return next(body for start, body in self.pages.items() if url.startswith(start))


class Collector(unittest.TestCase):
    def telegram(self, *texts, day="2026-12-24"):
        page = "".join(message(i, t, day) for i, t in enumerate(texts, 1))
        return c.collect(Fake({"https://t.me/s/chan": page}), "https://t.me/s/chan/", TODAY)

    def test_job(self):
        [item] = self.telegram("فرصة عمل في #دمشق<br/>- مطلوب للعمل #صيدلانية بصيدلية في دف الشوك<br/>بدوام صباحي<br/>للتواصل على الرقم 0958359442 أو @user https://wa.me/963958359442")
        self.assertEqual((item["kind"], item["area"], item["url"]), ("job", "دمشق", "https://t.me/s/chan/1"))
        self.assertIn("دف الشوك", item["title"])
        self.assertNotRegex(json.dumps(item["summary"], ensure_ascii=False), r"\d{6}|@|http|0958")
        self.assertEqual((item["date"], item["until"]), ("2026-12-24", "2027-01-07"))

    def test_editorial_fields(self):
        [row] = self.telegram("مطلوب صيدلي للعمل بصيدلية بدمشق<br/>المنطقة: المزة<br/>العنوان: قرب الحديقة<br/>الدوام: صباحي<br/>للتواصل واتساب 0912345678<br/>تواصل معنا عالتلغرام حصراً لنشر فرص العمل 0999999999")
        self.assertEqual(row["area"], "دمشق · المزة")
        self.assertEqual(row["phone"], "+963912345678")
        self.assertIn("العنوان: قرب الحديقة", row["summary"])
        self.assertIn("وسيلة التواصل: واتساب", row["summary"])
        self.assertNotIn("تلغرام", row["summary"])
        self.assertNotIn("0999999999", row["summary"])

    def test_phone(self):
        items = self.telegram("مطلوب صيدلانية لصيدلية في دمشق للتواصل 0958359442<br/>➿➿➿<br/>تواصل معنا لنشر فرص العمل على الرقم 0934415484",
                              "مطلوب صيدلي لصيدلية بجرمانا ٠٩٣٣ ١٤٨ ٩٣٤", "مطلوب صيدلي لمستودع بدمشق هاتف 011-6123456 أو 00963944111222",
                              "مطلوب صيدلي لصيدلية بحلب هاتف 021 2662871", "مطلوب صيدلي لصيدلية بحمص<br/>راسلنا لنشر إعلانك 0934415484")
        self.assertEqual([i.get("phone") for i in items], ["+963958359442", "+963933148934", "+963944111222", "+963212662871", None])
        self.assertTrue(all("تواصل معنا" not in i["summary"] for i in items))

    def test_arabic_digits_removed(self):
        [item] = self.telegram("مطلوب صيدلانية للعمل في صيدلية بجرمانا الخبرة مطلوبة ٠٩٣٣ ١٤٨ ٩٣٤")
        self.assertNotRegex(item["summary"], "٠٩٣٣")

    def test_kinds(self):
        kinds = [i["kind"] for i in self.telegram("موجود صيدلية للاستثمار في دمشق مع الديكور", "مطلوب صيدلي لتغطية وردية مسائية في صيدلية بحمص", "دورة في الصيدلة السريرية تبدأ الأسبوع القادم في حلب")]
        self.assertEqual(kinds, ["investment", "shift", "course"])

    def test_ignored(self):
        self.assertEqual(self.telegram("مطلوب معلم حلاقة في طرطوس", "صيدلانية خريجة أبحث عن عمل في دمشق", "شهادة صيدلة للإيجار في حلب", "صباح الخير زملائي الصيادلة"), [])
        self.assertEqual(self.telegram("مطلوب صيدلانية للعمل في صيدلية بدمشق", day="2026-11-20"), [])

    def test_sana(self):
        feed = ('garbage<item><title>صحة دير الزور تضبط مخالفات دوائية</title><link>https://sana.sy/health/1/</link><pubDate>Fri, 25 Dec 2026 05:53:32 +0000</pubDate><description><![CDATA[<p>ضبطت مديرية الصحة مخالفات في عدد من الصيدليات.</p>]]></description></item>'
                '<item><title>افتتاح مدرسة</title><link>https://sana.sy/x/2/</link><pubDate>Fri, 25 Dec 2026 05:53:32 +0000</pubDate><description>خبر عام</description></item>')
        [item] = c.collect(Fake({"https://sana.sy": feed}), "https://sana.sy/health/", TODAY)
        self.assertEqual((item["kind"], item["area"]), ("news", "دير الزور"))

    def test_fda(self):
        feed = "<item><title>FDA Approves New Therapy &amp;amp; More</title><link>http://www.fda.gov/drugs/a</link><description>Text</description><pubDate>Thu, 17 Dec 2026 16:58:53 EST</pubDate></item>"
        [item] = c.collect(Fake({"https://www.fda.gov": feed}), "https://www.fda.gov/drugs/", TODAY)
        self.assertEqual((item["url"], item["kind"]), ("https://www.fda.gov/drugs/a", "news"))
        self.assertIn("الإنجليزية", item["summary"])

    def test_research(self):
        row = {"id": "43210518", "source": "MED", "title": "Effect of <i>pharmacist</i> staffing.", "firstPublicationDate": "2026-12-18", "pubTypeList": {"pubType": ["research-article", "Randomized Controlled Trial", "Journal Article"]}, "journalInfo": {"journal": {"title": "Critical care explorations"}}}
        review = dict(row, id="43210519", title="Pharmacist roles: a review", pubTypeList={"pubType": ["review-article", "Review", "Journal Article"]})
        letter = dict(row, id="43210520", pubTypeList={"pubType": ["Letter"]})
        items = c.collect(Fake({"https://www.ebi.ac.uk": json.dumps({"resultList": {"result": [row, review, letter, {"id": "PMC1", "source": "PMC"}]}})}), "https://europepmc.org/article/", TODAY)
        self.assertEqual([i["kind"] for i in items], ["research", "science"])
        self.assertEqual(items[0]["title"], "Effect of pharmacist staffing")
        self.assertIn("تجربة سريرية عشوائية", items[0]["summary"])

    def test_website(self):
        root = "https://jobs.example/medical/"
        pages = {root + "a/": "<h1>مطلوب صيدلانيات بدوام 6 ساعات</h1>نص طويل خاص بالموقع<p>تاريخ النشر: 19 كانون الأول 2026</p>",
                 root: '<a href="a/">مطلوب صيدلانيات للعمل في صيدلية</a><a href="b/">مطلوب ممرضة للعمل</a><a href="https://evil.example/">مطلوب صيدلي للعمل</a><a href="a/?q=1">مطلوب صيدلي للعمل</a>'}
        [item] = c.collect(Fake(pages), root, TODAY)
        self.assertEqual((item["date"], item["url"]), ("2026-12-19", root + "a/"))
        self.assertNotIn("نص طويل", item["summary"])

    def test_private_addresses(self):
        for url in ("http://example.org/", "https://127.0.0.1/", "https://169.254.169.254/", "https://localhost/", "https://u:p@example.org/", "https://example.org:8443/"):
            with self.assertRaises(ValueError):
                c.check_public(url)


if __name__ == "__main__":
    unittest.main()
