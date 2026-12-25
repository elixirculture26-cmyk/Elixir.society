---
name: verify-elixir
description: Launch and drive the Elixir web app (member site and admin panel) against a mock Supabase backend to prove a change works. Use after any edit to js, css, index.html, admin/index.html or _headers.
---

# Verify Elixir

Static site, no build step. The harness never contacts the real Supabase project.

## Run

    python3 tools/verify/verify.py --shots /tmp/elixir-shots

Needs Python with `playwright` and its Chromium. Exit code 0 means every check passed. The server uses a free port and stops with the script, so parallel runs are safe.

## What it covers

- CSP from `_headers` is applied and blocks inline code.
- Sign-in links ask before switching accounts.
- Hostile text in every section and in the admin panel does not execute.
- Posting, job shifts, chat, profile, resume, signup, password recovery, logout.
- Admin approval, owner display, idle logout.
- No horizontal scroll at 320, 390, 820 and 1280 px.

Look at the screenshots after a visual change. Passing checks do not prove the page looks right.

## Extending

- Add server responses in `tools/verify/mock_backend.py`, one branch per RPC.
- Drive the page through `data-click`, `data-arg` and element ids, never coordinates.
- A new feature gets one check for its result on screen and one for the request it sends.

## Gotchas

- The mock does not enforce permissions. Database rules must be tested against Postgres with the files in `sql/`.
- Dialogs from `confirm()` are accepted automatically and recorded in `session.dialogs`.
