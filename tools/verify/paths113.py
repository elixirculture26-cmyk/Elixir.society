"""Offline Playwright flow. No real email, database, accounts or challenge requests."""
from pathlib import Path
from urllib.parse import urlsplit

import re
from playwright.sync_api import sync_playwright, expect
from mock_backend import Backend, serve, turnstile

ROOT = Path(__file__).resolve().parents[2]
ROLES = dict(owner="صيدلياتي", shift="مناوباتي", career="مسيرتي المهنية",
             graduate="بداية مسيرتي", student="مجتمعي الجامعي")


class Member(Backend):
    def user(self, token):
        return {**super().user(token), "user_metadata": self.profile}

    def rpc(self, name, op, body):
        if name == "elixir_rights10":
            return dict(agreed=True, blocked=[], items=[])
        if name == "elixir_paths12":
            return dict(student=self.profile["elixir_paths111"] == ["student"])
        return super().rpc(name, op, body)


def flow(browser, url, role, label):
    ctx = browser.new_context(viewport={"width":390,"height":844}, service_workers="block")
    backend = Member(False)
    errors = []
    def offline(route):
        u = urlsplit(route.request.url)
        if route.request.url == url + "/config.js":
            return route.fulfill(content_type="text/javascript", body=(
                'window.ELIXIR={url:"' + origin + '",publishableKey:"sb_publishable_fixture",turnstileSiteKey:"fixture"};'))
        if route.request.url.startswith(url + "/"):
            return route.continue_()
        if u.hostname == "challenges.cloudflare.com":
            return turnstile(route)
        if u.hostname == urlsplit(origin).hostname:
            return backend.handle(route)
        errors.append("unexpected external request")
        route.abort()
    origin = re.search(r"connect-src 'self' (https://[a-z0-9-]+\.supabase\.co)", (ROOT/"_headers").read_text())[1]
    ctx.route("**/*", offline)
    p = ctx.new_page()
    p.set_default_timeout(5000)
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.goto(url)
    p.click("#signup")
    expect(p.locator('label[for="displayName"]')).to_have_text("الاسم", use_inner_text=True)
    p.check('[name="memberPath"][value="student"]' if role!="student" else '[name="memberPath"][value="owner"]')
    p.check(f'[name="memberPath"][value="{role}"]')
    expect(p.locator('[name="memberPath"]:checked')).to_have_count(1)
    expect(p.locator("#rolePreview")).to_contain_text(label)
    p.fill("#displayName", "رنا الخطيب")
    p.fill("#mail","rana@example.com")
    p.fill("#pass","Sample-Blue!79Qz")
    for box, link in (("acceptPrivacy","privacy"),("acceptRules","terms")):
        expect(p.locator(f'#terms a[href="/{link}.html"]')).to_have_count(1)
        p.check("#"+box)
    p.click("#submitLogin")
    expect(p.locator("#nameBox")).to_be_hidden()
    requests = [x[3] for x in backend.calls if x[1]=="/auth/v1/signup"]
    assert len(requests)==1 and requests[0]["gotrue_meta_security"]["captcha_token"]
    backend.profile = data = requests[0]["data"]
    assert data["terms10"]==data["policy760"]=="10.0"
    assert data["elixir_paths111"]==[role] and data["elixir_doctor"]==(role!="student")
    p.fill("#pass","Sample-Blue!79Qz")
    p.click("#submitLogin")
    expect(p.locator("#pathHome .tile111 b")).to_have_text([label])
    expect(p.locator("#pathHome")).to_be_visible()
    assert not errors, errors[:2]
    ctx.close()
    print("PASS",role,label,flush=True)


if __name__=="__main__":
    server, url = serve(ROOT)
    try:
        with sync_playwright() as pw:
            with pw.chromium.launch() as browser:
                for role,label in ROLES.items():
                    flow(browser,url,role,label)
    finally:
        server.shutdown()
