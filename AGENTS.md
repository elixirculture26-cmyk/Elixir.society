# Elixir development

Project-specific adaptations of ECC at 680ac1834b084ca5f4fc711ce75c2813cea2a6c2. See tools/ecc/LICENSE. No external hooks, MCP servers or global settings are required.

- Review .agents/skills/elixir-verification-loop/SKILL.md when preparing changes.
- For member flows use .agents/skills/elixir-e2e-testing/SKILL.md.
- For SQL use .agents/skills/elixir-postgres-patterns/SKILL.md.
- Preserve Arabic RTL and separate member/admin roles. Do not use production accounts, credentials or personal data in tests.
- Local setup: Node 22.14+, Python 3.12, pip install playwright==1.55.0 and python -m playwright install chromium. Run node --test tools/verify/quality113.test.mjs then python tools/verify/paths113.py.
- Report the exact tested revision and unresolved failures. Treat operational health as distinct from release approval.
