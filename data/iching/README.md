# I Ching data directory

Stage 2A has created a versioned dataset under `v1/`. The legacy backup remains read-only; no source file was modified.

## Current files

| Path | Purpose |
| --- | --- |
| `v1/hexagrams.zh.json` | Cleaned 64 hexagrams with six line texts and 用九/用六 |
| `v1/hexagrams.en.json` | Legacy English text, retained as UNVERIFIED |
| `v1/hexagrams.zh.extras.json` | Commentary with restored labels |
| `v1/hexagrams.en.extras.json` | Legacy English commentary, retained as UNVERIFIED |
| `v1/trigrams.json` | Eight trigrams |
| `v1/names.json` | Curated pinyin/English name mapping, UNVERIFIED |
| `v1/SOURCE.md` | Source, licence and verification record |
| `v1/REVISIONS.json` | Machine-readable revisions |
| `v1/DIFF-REPORT.md` | Actual changes and known issues |
| `v1/source-manifest.json` | Source hashes and reference commits |
| `v1/CHECKSUMS.sha256` | Checksums for formal data files |

## Rules

- Do not edit files in the sealed backup.
- Do not mark a file `VERIFIED` merely because it parses as JSON.
- Run `pnpm data:validate` after any data change.
- A future cast engine must consume this dataset through `modules/iching/knowledge`, not by re-reading the legacy backup.
