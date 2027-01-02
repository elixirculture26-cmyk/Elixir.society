---
name: elixir-e2e-testing
description: Exercise registration, consent and five Elixir dashboards offline.
---

# Elixir e2e-testing

Use python tools/verify/paths113.py with Playwright and matching Chromium. Keep the mock_backend server bound to loopback. Intercept remote calls and block service workers. Use a fresh context per role and wait for observable UI changes. Check the submitted role, consent and title, then the matching tile after simulated login. Report that email delivery and live authorization remain untested.

Adapted from https://github.com/affaan-m/ECC/blob/680ac1834b084ca5f4fc711ce75c2813cea2a6c2/skills/e2e-testing/SKILL.md (MIT, tools/ecc/LICENSE).
