---
name: elixir-verification-loop
description: Validate a change to Elixir before release.
---

# Elixir verification-loop

Run node --test tools/verify/quality113.test.mjs with Node 22.14+ and check changed modules with node --check. Inspect the diff, including the asset exclusions. Run the browser suite for user flows. Record passing, failed and unrun checks separately. A Git commit does not prove Cloudflare deployment. Verify the visible release and the affected flow after deployment.

Adapted from https://github.com/affaan-m/ECC/blob/680ac1834b084ca5f4fc711ce75c2813cea2a6c2/skills/verification-loop/SKILL.md (MIT, tools/ecc/LICENSE).
