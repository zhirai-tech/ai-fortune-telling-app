# I Ching knowledge module

This module owns the formal I Ching knowledge data contract and its validation. It does not implement casting, agent logic or persistence.

- `types.ts` — data shapes and verification status types.
- `clean.ts` — deterministic, targeted cleaning of the legacy source. It does not read or modify the backup.
- `load.ts` — reads the versioned dataset from `data/iching/v1`.
- `validate.ts` — structural, mapping, checksum and source-document checks.
- Tests live in `tests/data/` and read the real files, not mock objects.

## Query layer (Stage 2D)

`query.ts` provides `createKnowledgeService(dataset)` with ID/name/line/texts lookup, source metadata, verification status and revision linkage. It returns explicit `available: false` for missing fields such as the 62 absent Wenyan texts. It does not modify the dataset or recalculate casts.
