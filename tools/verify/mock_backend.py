"""خادم Supabase وهمي للاختبار. لا يتصل بأي خدمة حقيقية."""
import functools
import http.server
import json
from datetime import datetime, timedelta, timezone
import re
import threading
import urllib.parse
from pathlib import Path

ME, PEER, ADMIN = (c * 8 + "-1111-4111-8111-" + c * 12 for c in "abc")
XSS = "<img src=x onerror=\"window.PWN=1\">'\"><svg onload=\"window.PWN=1\">"
NOW, START, END = "2026-12-20T08:15:00Z", "2099-06-01T07:00:00Z", "2099-06-01T15:00:00Z"


def uid(n):
    return f"33333333-3333-4333-8333-{n:012d}"


class Backend:
    """يرد على طلبات الواجهة ويسجلها. hostile=True يملأ كل نص بحمولة حقن."""

    def __init__(self, hostile=False):
        self.hostile, self.calls, self.fail, self.used, self.extra = hostile, [], {}, set(), 0
        self.stamp = self.team_stamp = "1"
        base = {"n": 1, "starts": START, "ends": END, "created": NOW, "seen": False, "title": "صيدلية الشفاء", "who": None, "own": False}
        self.notices = [{**base, "id": uid(951), "kind": "cancelled"}, {**base, "id": uid(952), "kind": "planned", "n": 4}, {**base, "id": uid(953), "kind": "claimed", "own": True, "who": "رنا", "starts": None, "ends": None}]
        self.agreed, self.paths = True, ["shift"]

    def t(self, text):
        return XSS if self.hostile else text

    def user(self, token):
        attacker = token == "ATTACKER"
        name = "المهاجم" if attacker else self.t("رنا الخطيب")
        return {
            "id": PEER if attacker else ME,
            "email": "attacker@example.com" if attacker else "rana@example.com",
            "user_metadata": {
                "display_name": name,
                "elixir_profession": self.t("صيدلانية سريرية"),
                "elixir_city": self.t("دمشق"),
                "elixir_profile75": {
                    "bio": self.t("خبرة في الصيدلة السريرية ومراجعة الأدوية داخل المشفى."),
                    "skills": self.t("مراجعة الأدوية، الاستشارات، إدارة المخزون"),
                    "degree": self.t("إجازة في الصيدلة"),
                    "university": self.t("جامعة دمشق"),
                    "jobs": [{"role": self.t("صيدلانية"), "company": self.t("مشفى المواساة"), "from": "2019", "to": "", "description": self.t("متابعة 40 وصفة يومياً")}],
                    "studies": [],
                },
            },
        }

    def posts(self):
        rows = [
            ("general", "approved", "ليث حمدان", "أهلاً بالزملاء. نجمع ملاحظاتكم حول تنظيم نوبات الصيدليات المناوبة خلال الشتاء."),
            ("science", "approved", "هبة ناصر", "كيف تتعاملون مع التداخلات الدوائية لدى مرضى تعدد الأدوية؟ أبحث عن نموذج مراجعة مختصر."),
            ("shift", "approved", "سارة العلي", "عنوان الفرصة — وردية مسائية\nالمؤسسة — صيدلية الياسمين\nالمحافظة — دمشق\nتغطية وردية مسائية ليوم واحد."),
            ("full_time", "approved", "رنا الخطيب", "عنوان الفرصة — صيدلي بدوام كامل\nالمؤسسة — صيدلية الندى\nدوام صباحي مع خبرة سنتين."),
            ("clinical", "approved", "ليث حمدان", "اقتراح لقاء شهري لمناقشة حالات سريرية دون بيانات مرضى."),
            ("study", "approved", "هبة ناصر", "عنوان البحث — الالتزام الدوائي\nاستبيان قصير حول الالتزام بالعلاج."),
            ("general", "pending", "رنا الخطيب", "منشور ينتظر المراجعة من الإدارة."),
            ("professional", "rejected", "رنا الخطيب", "إعلان مهني لم تعتمده الإدارة."),
        ]
        return [{"id": uid(i), "author": self.t(a), "body": self.t(b), "status": s, "created_at": NOW, "route_code": r} for i, (r, s, a, b) in enumerate(rows)]

    def people(self):
        t = self.t
        rows = [{"display_name": t("رنا الخطيب"), "profession": t("صيدلانية سريرية"), "city": t("دمشق"), "is_me": True, "hidden": False, "contact": None, "pictured": False},
                {"display_name": t("ليث حمدان"), "profession": t("صيدلي صناعي"), "city": t("حلب"), "is_me": False, "hidden": False, "contact": PEER, "pictured": True}]
        return rows + [{"display_name": t(f"عضو رقم {n}"), "profession": "صيدلي", "city": "حمص", "is_me": False, "hidden": False, "contact": uid(500 + n), "pictured": n % 2 == 0} for n in range(self.extra)]

    def select_posts(self, path):
        """ينفّذ شروط PostgREST التي تستخدمها الواجهة، ويرفض ما عداها."""
        query = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(path).query))
        rows = self.posts() + [{"id": uid(1000 + n), "author": self.t("ليث حمدان"), "body": self.t(f"منشور قديم رقم {n}"), "status": "approved", "created_at": NOW, "route_code": "general"} for n in range(self.extra)]
        if "id" in query:
            wanted = query["id"].removeprefix("in.(").removesuffix(")").split(",")
            rows = [r for r in rows if r["id"] in wanted]
        rule = query.get("and", "")
        if rule:
            full = re.fullmatch(r'\((?:route_code\.in\.\(([\w,]+)\))?,?(?:or\(status\.eq\.approved,route_code\.in\.\(([\w,]+)\)\))?,?(?:or\(author\.ilike\."%([^"%]+)%",body\.ilike\."%\3%"(?:,route_code\.in\.\(([\w,]+)\))?\))?\)', rule)
            assert full, "شرط غير متوقع: " + rule
            kinds, feed, term, labels = full.groups()
            rows = [r for r in rows if (not kinds or r["route_code"] in kinds.split(",")) and (not feed or r["status"] == "approved" or r["route_code"] in feed.split(","))
                    and (not term or self.hostile or term in r["author"] or term in r["body"] or (labels and r["route_code"] in labels.split(",")))]
        start = int(query.get("offset", 0))
        return rows[start:start + int(query.get("limit", 1000))]

    def items(self):
        rows = [
            ("job", "صيدلي لمستودع أدوية", "دمشق", "المدينة: دمشق\nالدوام: كامل\nيطلب المعلن خبرة سنتين في إدارة المستودعات."),
            ("science", "مراجعة الأدوية عند الخروج من المشفى", "سلامة الدواء", "كيف تُقارن قائمة الأدوية السابقة بقائمة الخروج؟"),
            ("news", "تحديث حول ساعات المناوبة", "سوريا", "ملخص لأبرز ما ورد في الإعلان الأصلي."),
            ("org", "شركة دوائية · صفحة التوظيف", "حلب", "مرجع لمتابعة ما تعرضه الشركة."),
            ("course", "ورشة العدّ الحبي", "حمص", "تدريب عملي ليوم واحد."),
            ("research", "دراسة حول المضادات الحيوية", "اللاذقية", "ملخص الدراسة ونتائجها."),
            ("investment", "صيدلية مجهزة للبيع", "دمشق", "المساحة: 45 م²\nتحقق من الترخيص."),
        ]
        stages = ["pending", "published", "archived"]
        return [{"id": uid(100 + i), "kind": k, "title": self.t(t), "area": self.t(a), "summary": self.t(s), "url": ('https://e.co/"onmouseover="x' if i % 2 else "javascript:window.PWN=1") if self.hostile else f"https://example.org/{k}/",
                 "date": self.t("2026-12-18"), "until": "2099-01-01", "phone": self.t("+963912345678") if k == "job" else "", "stage": stages[i % 3], "flags": ["save"] if i == 0 else [], "version": 1, "claims": []} for i, (k, t, a, s) in enumerate(rows)]

    def rpc(self, name, op, body):
        t = self.t
        if name == "elixir_pulse83":
            return {"chat": 2, "support": 1, "jobs": 1, "relief": self.stamp, "team": self.team_stamp, "links": "1"}
        if name == "elixir_rights10":
            if op == "accept":
                self.agreed = True
            if op == "queue":
                return [{"id": uid(400), "person": PEER, "kind": "privacy", "status": "open", "body": t("أطلب نسخة من بياناتي"), "created": NOW, "until_at": None, "response": None, "related": None, "revision": None}]
            return {"agreed": NOW if self.agreed else None, "admin": False, "limited": False, "blocked": [], "items": [], "last": None, "rev": 0}
        if name == "elixir_community94":
            if op == "posts":
                return [{"id": uid(6), "route_code": "general", "status": "approved", "created_at": NOW, "body": t("منشوري الأول"), "views": 12, "applicants": 0}]
            if op == "badges":
                return []
            if op == "queue":
                return [{"person": PEER, "kind": "degree", "claim": t("إجازة"), "state": "pending", "reason": t(""), "updated": NOW}]
            if op == "views":
                return True
            return {"home": "all", "badges": [{"kind": "degree", "state": "rejected", "claim": t("إجازة"), "reason": t("راجع السنة"), "updated": NOW}],
                    "links": [{"id": PEER, "state": "pending", "incoming": True, "name": t("ليث حمدان"), "changed": NOW}]}
        if name == "elixir_match86" and op == "submit":
            post = body["payload"]["post"]
            return [{"id": uid(50), "author": "رنا الخطيب", "body": post["body"], "route_code": post["route_code"], "status": "pending", "created_at": NOW}]
        if name == "elixir_match86":
            return {"prefs": {"kind": "all", "areas": t("دمشق"), "terms": "", "hours": [], "off": [], "alerts": True, "partial": True}, "seen": [], "busy": [], "today": "2027-01-02",
                    "weights": {"time": 30, "area": 25, "sector": 20, "experience": 15, "pay": 10},
                    "offers": [{"id": uid(2), "kind": "shift", "title": t("وردية مسائية"), "area": t("دمشق"), "body": t("نص الوردية"), "internal": True, "starts": START, "ends": END, "stamp": NOW, "terms": {}, "contract": "shift"}]}
        if name == "elixir_relief87":
            return [] if op == "find" else [{"id": uid(500), "starts": START, "ends": END, "area": t("المزة"), "location": t("قرب الحديقة"), "pay": 50000, "currency": "SYP", "urgent": True, "changed": NOW, "outgoing": False, "state": "pending", "unread": True, "future": True, "peer": PEER, "name": t("ليث حمدان")}]
        if name == "elixir_paths12":
            owner = self.paths == ["owner"]
            return {"student": self.paths == ["student"], "prefs": {"paths": self.paths, "university": t("دمشق"), "year": "3", "specialty": t("سريرية")},
                    "branches": [{"id": uid(700), "title": t("صيدلية الشفاء"), "place": t("المزة")}] if owner else [],
                    "jobs": [{"job": uid(2), "branch": uid(700), "attendance": None, "status": "approved", "starts": START, "ends": END, "applicants": 1, "assigned": t("رنا")}] if owner else []}
        if name == "elixir_pharmacy114":
            now = datetime.now(timezone.utc)
            night = [{"id": uid(900), "worker": uid(910), "status": "planned", "pay": 50000, "arrived": None, "left_at": None, "substitute": None, "previous": uid(911),
                      "starts": (now - timedelta(days=1)).isoformat(), "ends": (now + timedelta(hours=1)).isoformat()}]
            if op in ("notices", "seen"):
                gone = body["args"].get("id", "all") if op == "seen" else None
                self.notices = [{**n, "seen": n["seen"] or gone in ("all", n["id"])} for n in self.notices]
                return [{**n, "title": t(n["title"]), "who": t(n["who"]) if n["who"] else None} for n in self.notices]
            if op == "mine":
                return {"teams": [{"id": uid(910), "title": t("صيدلية الشفاء"), "linked": True, "duties": night}]}
            return {"hours": t("9 ص - 11 م"), "duties": night,
                    "staff": [{"id": uid(910), "label": t("سلمى"), "phone": t("+963912345678"), "specialty": t("مناوبة"), "active": True, "linked": False, "invited": False, "candidate": PEER, "who": t("ليث")},
                              {"id": uid(911), "label": t("منى"), "phone": "", "specialty": "", "active": True, "linked": True, "invited": False, "candidate": None, "who": None},
                              {"id": uid(912), "label": t("هدى"), "phone": "", "specialty": "", "active": False, "linked": False, "invited": False, "candidate": None, "who": None}]}
        if name == "elixir_preview84":
            return [{"id": uid(2), "kind": "shift", "title": t("وردية عامة"), "area": t("دمشق"), "expires": t("2027-02-01"), "internal": True, "closing": None}]
        if name == "elixir_desk85":
            return {"today": "2027-01-02", "at": NOW, "people": [{"id": PEER, "name": t("ليث حمدان"), "admin": False, "active": True, "joined": NOW}, {"id": ME, "name": t("المدير"), "admin": True, "active": True, "joined": NOW}],
                    "external": [{"ref": uid(100), "kind": "job", "title": t("صيدلي"), "summary": t("وصف"), "area": t("دمشق"), "url": "https://example.org/a", "at": NOW, "changed": NOW, "until": "2027-02-01", "state": "pending"}],
                    "members": [{"ref": uid(6), "kind": "general", "title": t("منشور"), "summary": t("نص"), "at": NOW, "state": "pending"}],
                    "events": [], "cases": [], "sources": 3, "unread": 1, "alerts": []}
        if name == "elixir_watch11":
            return [] if op == "reports" else {"health": {"last_run": NOW}, "summary": {"open": 1, "critical": 1}, "today": {}, "devices": 0, "admins": [ME], "history": [], "sources": [], "latest": {},
                    "edits": [{"at_time": NOW, "who": ME, "kind": "access", "detail": {"event": t("INSERT")}}],
                    "rules": [{"code": "R04", "title": t("رسوم"), "enabled": True, "action": "hold", "threshold": 1, "level": 4, "push": True, "recipient": None, "rev": 1}],
                    "alerts": [{"id": uid(800), "scope": "external", "code": "R04", "ref": uid(100), "subject": t("إعلان"), "effect": "hold", "severity": 4, "opened": NOW}]}
        if name == "elixir_editor101":
            return {"day": "2027-01-02", "reset": END, "now": NOW, "enabled": False, "extra": 0, "daily": {"used": 0, "calls": 0, "ready": 0, "reserved": 0, "quota": False, "busy": False, "errors": 0},
                    "proposals": {uid(100): {"version": NOW, "state": "ready", "data": {"title": t("صيدلي"), "description": t("وصف"), "area": t("دمشق")}, "flags": []}}}
        if name in ("elixir_health112", "elixir_continuity112"):
            return None
        if name in ("elixir_live112",):
            return True
        if name == "elixir_photos83":
            return {i: t("/9j/AAAA") for i in body["ids"]}
        if name == "elixir_directory83":
            q, people = body["q"].strip(), self.people()
            found = [p for p in people if self.hostile or q in f"{p['display_name']} {p['profession']} {p['city']}"]
            return {"total": len(found), "rows": found[body["skip"]:body["skip"] + 20]}
        if name == "elixir_chat757":
            return {"inbox": [{"peer": PEER, "name": t("ليث حمدان"), "preview": t("هل الوردية ما زالت متاحة؟"), "unread": 2, "sent": NOW}],
                    "thread": {"rows": [{"id": 1, "mine": True, "body": t("مرحباً دكتور ليث"), "sent": NOW, "seen": True}, {"id": 2, "mine": False, "body": t("هل الوردية ما زالت متاحة؟"), "sent": NOW, "seen": False}], "allowed": True, "blocked": False},
                    "count": 1, "send": True, "blocked": [{"peer": PEER, "name": t("عضو محظور")}],
                    "cases": [{"id": 1, "report": True, "reporter": t("هبة"), "subject": t("مازن"), "actor": t("a1"), "target": t("b2"), "body": t("نص الرسالة المبلّغ عنها"), "created": NOW, "sent": NOW}]}.get(op, [])
        if name == "elixir_jobs_v6":
            if op == "audit":
                return [{"id": uid(2), "title": t("وردية مسائية"), "place": t("صيدلية الياسمين"), "author": t("سارة العلي"), "batch": t("batch-0001"), "kind": "shift", "status": "approved", "starts": START, "ends": END,
                         "rows": [{"name": t("رنا الخطيب"), "ref": t("aaaaaaaa"), "stage": "pending", "date": NOW}]}]
            if op == "publish":
                return [{"id": uid(50), "author": "رنا الخطيب", "body": body["args"]["body"], "route_code": body["args"]["route_code"], "status": "pending", "created_at": NOW}]
            return {"requests": [{"id": uid(200), "job": uid(3), "title": t("صيدلي بدوام كامل"), "place": t("صيدلية الندى"), "name": t("مازن"), "note": t("خبرة ثلاث سنوات"), "stage": "pending", "incoming": True, "open": True, "unread": True, "date": NOW},
                                 {"id": uid(201), "job": uid(2), "title": t("وردية مسائية"), "place": t("صيدلية الياسمين"), "name": t("سارة العلي"), "note": "", "stage": "accepted", "incoming": False, "open": True, "unread": False, "date": NOW, "decided": NOW, "phone": "+963912345678"}],
                    "saved": [uid(2)], "mine": [uid(3)], "active": [uid(2), uid(3)], "slots": [{"job": uid(2), "starts": START, "ends": END, "state": "held"}]}
        if name == "elixir_content_v7":
            if body.get("args", {}).get("lean") and op in ("save", "unsave"):
                return {"items": None, "flags": ["save"] if op == "save" else []}
            return {"items": self.items(), "inserted": 1 if op == "import" else 0, "runs": [{"feed": t("jobs"), "result": t("ok"), "ran_at": NOW, "added": 3, "skipped": 1}]}
        if name == "elixir_support764":
            return {"count": 1, "mine": [uid(7)], "list": [{"post": uid(7), "owner": ME, "title": t("إعلان مهني"), "name": t("رنا الخطيب"), "preview": t("ما سبب الرفض؟"), "unread": 1, "sent": NOW}],
                    "thread": {"rows": [{"id": 1, "staff": False, "body": t("ما سبب الرفض؟"), "sent": NOW}], "subject": t("إعلان مهني لم تعتمده الإدارة.")}, "send": True}.get(op, [])
        if name == "elixir_service75":
            if op == "capacity":
                return {"bytes": 42_000_000, "readonly": False}
            if op in ("report", "claim"):
                return {"created": True}
            return [{"verb": v, "id": uid(300), "decision": "open", "title": t("صيدلي لمستودع أدوية"), "claimant": t("مازن"), "account": t(PEER), "reason": t("معلومات غير دقيقة"), "note": t("تغيّر موعد التقديم"), "body": t("نص الإعلان"),
                     "url": 'https://e.co/"><svg/onload=PWN=1>' if self.hostile else "https://example.org/job/", "created": NOW} for v in ("report", "claim")]
        if name == "elixir_sources760":
            return [{"label": t("موقع وظائف"), "url": "https://example.org/jobs/", "active": True, "n": 12, "kinds": t("job,shift"), "latest": NOW}]
        if name == "elixir_notices75":
            return [{"title": t("إعلان منتهٍ"), "earliest": t("2027-01-10")}]
        if name == "elixir_photo756":
            return t("") if op == "get" else None
        if name == "elixir_post_owners78":
            names = {r["id"]: r["author"] for r in self.posts()}
            return [{"id": i, "owner": PEER, "account_name": self.t("اسم مختلف") if i == uid(6) else names.get(i)} for i in body["ids"]]
        return []

    def handle(self, route):
        req = route.request
        path = req.url.split(".supabase.co", 1)[1]
        token = req.headers.get("authorization", "")[7:]
        body = json.loads(req.post_data or "null") or {}
        self.calls.append((req.method, path, token, body))
        reply = lambda data, status=200: route.fulfill(status=status, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(data))
        for key, status in self.fail.items():
            if key in path:
                return reply({"code": "PT422" if status == 422 else "x"}, status)
        guarded = "grant_type=password" in path or "/signup" in path or "/recover" in path
        if guarded:
            proof = body.get("gotrue_meta_security", {}).get("captcha_token")
            if not proof or proof in self.used:
                return reply({"error_code": "captcha_failed"}, 400)
            self.used.add(proof)
        if "/auth/v1/user" in path:
            user = self.user(token)
            if req.method == "PUT":
                user["user_metadata"] = body.get("data", user["user_metadata"])
            return reply(user)
        if "/auth/v1/token" in path:
            return reply({"access_token": "MEMBER", "refresh_token": "r", "expires_in": 3600, "user": {"id": ME}})
        if "/auth/v1/" in path:
            return reply({})
        if "elixir_admins" in path:
            return reply([{"user_id": ME}])
        if "/rest/v1/elixir_posts" in path:
            if req.method == "POST":
                return reply([{"id": uid(60), "author": "رنا الخطيب", "body": body["body"], "route_code": body["route_code"], "status": "pending", "created_at": NOW}])
            return reply([{"id": uid(6)}] if req.method == "PATCH" else self.select_posts(path))
        name = path.split("/rpc/")[1].split("?")[0]
        return reply(self.rpc(name, body.get("op"), {**body, "_path": path}))


TURNSTILE = """
window.turnstile = { n: 0, live: new Set(), mode: window.TS_MODE || 'ok',
  modes: [],
  render(box, o) { this.modes.push(o.appearance); const id = 'w' + ++this.n; this.live.add(id); window.TS_KEY = o.sitekey;
    const code = window.TS_FAIL > 0 ? (window.TS_FAIL--, '300030') : window.TS_MODE;
    setTimeout(() => code ? o['error-callback'](code) : o.callback('token-' + this.n), 30); return id; },
  remove(id) { this.live.delete(id); } };
"""


def turnstile(route):
    """نسخة وهمية من سكربت Cloudflare."""
    route.fulfill(status=200, content_type="text/javascript", body=TURNSTILE)


def serve(root):
    """يشغّل الملفات الثابتة مع سياسة CSP الموجودة في ‎_headers."""
    lines = Path(root, "_headers").read_text(encoding="utf8").splitlines()
    csp = next(l.split(":", 1)[1] for l in lines if "Content-Security-Policy" in l).replace("; upgrade-insecure-requests", "").strip()

    class Handler(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2"}

        def end_headers(self):
            self.send_header("Content-Security-Policy", csp)
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"
