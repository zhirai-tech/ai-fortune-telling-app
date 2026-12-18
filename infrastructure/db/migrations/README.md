# Database migrations

- Naming: `NNNN_lower_snake_case.sql` (for example `0001_baseline.sql`).
- Execution record: `schema_migrations(version, name, checksum, applied_at)`.
- Policy: forward-only. Destructive changes require a verified backup and a documented manual rollback; there is no automatic down-migration in Stage 1.
- Stage 1 has no database client and opens no connection. Do not add a runtime connection here.
- The baseline migration creates only the migration bookkeeping table, never business tables.
