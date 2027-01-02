---
name: elixir-postgres-patterns
description: Review Elixir database and archive changes.
---

# Elixir postgres-patterns

Compare migrations against current schemas and grants. Verify least privilege and admin authorization. Inspect index usage on representative non-production rows. Check that only receipts for the exact archived version satisfy the deletion guard. Keep keys in Vault. Test migrations on disposable fixtures. Never infer an actual restore from static SQL checks.

Adapted from https://github.com/affaan-m/ECC/blob/680ac1834b084ca5f4fc711ce75c2813cea2a6c2/skills/postgres-patterns/SKILL.md (MIT, tools/ecc/LICENSE).
