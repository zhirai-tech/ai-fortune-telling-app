# Legacy project record

## Identity

- Legacy application path: `E:\易经AI算命\yijing_dataset`
- Legacy backup path: `E:\archive\yijing_dataset_2026-10-25`
- New project path: `E:\yijing-agent`

The legacy directory was **not modified, moved, renamed or deleted**. It is treated as a historical reference only.

## File backup

- Verified on 2026-10-25.
- 518 files / 275.2 MB, excluding `node_modules/` (reproducible from `package-lock.json`).
- SHA-256 manifest: `_SHA256-MANIFEST.txt` (518 files).
- Source/backup comparison: 518/518 files; 0 missing, 0 extra, 0 SHA-256 mismatches.
- 97 JSON files parsed successfully; `output/yijing_node_app.zip` has 43 readable entries.
- Metadata: `_BACKUP-MANIFEST.json`, `_SEALED.md`.

The backup is **read-only for reference**. A future import script may read it explicitly, but the new project must never depend on the backup path at runtime.

## Database

- Status: **DEFERRED**.
- Legacy DB configuration pointed at `localhost:3306`; no MySQL server or client is available on this machine.
- A read-only connection attempt through the existing `mysql2` driver returned `ECONNREFUSED`.
- No SQL export has been produced.
- No restore verification has been executed.
- No read, write, migration, export or restore operation against the legacy database was performed.

## Historical records

**NOT MIGRATED.** There is no claim that legacy users, divination records, conversations, memories, daily fortunes or agent prompts have been transferred. The legacy `divination_records` only stores six line values, not 18 coin faces, so any future import must be labelled as legacy data and cannot reconstruct the original coin animation.

## Code and content policy

- No legacy business code, pages, chat routes, localStorage history or distillation prompts have been copied into this project.
- The legacy 64-hexagram knowledge files are a candidate source for a later, reviewed data-import stage.
- Any future import must run in `--dry-run` first and produce counts, skipped items, conflicts and errors before writing to the new database.
