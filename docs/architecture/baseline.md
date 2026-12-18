# Stage 1 architecture baseline

## Scope

This stage establishes only the engineering substrate. It deliberately does not implement fortune-telling logic.

## Boundaries

| Directory        | Responsibility                                                    | Must not do                                       |
| ---------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| `apps/api`       | HTTP composition, health endpoint, future route mounting          | Hold I Ching rules or database access             |
| `infrastructure` | Environment/config, migration planning, future DB/AI/log adapters | Hold business rules                               |
| `shared`         | Cross-cutting types and errors                                    | Import apps, infrastructure or modules            |
| `modules`        | Future vertical fortune modules                                   | Exist as empty/fake modules before implementation |
| `data`           | Versioned knowledge/rule data with provenance                     | Mix raw and cleaned data without a source record  |
| `tests`          | Unit, integration, policy and future module tests                 | Hide failures behind script-only checks           |
| `docs`           | Architecture, legacy record, runbooks                             | Serve as the only implementation                  |

## Deliberate deferrals

- The legacy database is not connected in this stage. Its status is `DEFERRED`.
- No business tables are created. The only migration file creates `schema_migrations`, which is migration infrastructure.
- No I Ching data is imported. `data/iching/SOURCE-TEMPLATE.md` defines the required provenance record for the later import stage.
- No AI/model adapter is created. `AI_*` environment variables are reserved but unused.

## Next stage contract

When the I Ching module is implemented, it must live under `modules/iching/` and expose a documented public entry point. The API and web apps compose that module; they do not reach into its internals. The module will own its engine, knowledge, agent tools, persistence and tests. No parallel engine or duplicate prompt stack is allowed.

## Database adapter and migration policy

- Adapter: MySQL 8, reached only through the new project's own `DATABASE_URL`. No legacy connection string is accepted.
- Stage 1 opens no connection. `DATABASE_URL` is validated as a `mysql://` URL but is unused by the health endpoint and tests.
- Migration files live in `infrastructure/db/migrations/` and follow `NNNN_lower_snake_case.sql`.
- Execution records will be written to `schema_migrations` (`version`, `name`, `checksum`, `applied_at`).
- Migrations are forward-only. Destructive changes require a documented backup and a manual rollback SQL file; automatic down-migrations are intentionally not enabled in Stage 1.
- The baseline migration creates only `schema_migrations`; no business tables are created in this stage.
