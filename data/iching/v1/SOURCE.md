# I Ching dataset v1 — source and verification record

## Dataset

- Dataset ID: `iching-v1`
- Version: `1.0.0`
- Storage: `data/iching/v1/`
- Verification date: 2026-10-25
- Primary source: sealed legacy backup `E:\archive\yijing_dataset_2026-10-25` (read-only during import).

## Original source files

The following files were read from `<backup>/api/src/`; their SHA-256 values are also machine-recorded in `source-manifest.json`.

| File | SHA-256 |
| --- | --- |
| `iching64.zh.json` | `041a2e5e338ce9bac035ba2197b055004f7bec78d16c6c2727106cf64cfa137f` |
| `iching64.en.json` | `eb5444ec01d322fe8ce0c459835bc92257c19487f00f47413f13270d9dc86445` |
| `iching64.zh.extras.json` | `8ddeeea051526c080fa34a0770a8758259f0f89646fc79197523148d589f040e` |
| `iching64.en.extras.json` | `08f425c53e4ad63d9cf552d334b32454bb1a94d5d3a107fc8f172dc6579d86bf` |
| `iching_trigrams.zh.json` | `d61a7c7beb279f98b54b1e8ffa6857e18bd926f3c465db402ab7259e828d12ee` |

The legacy source has no upstream citation. Its Chinese classical text is consistent with public-domain Zhouyi editions, but the exact edition is not established by the backup.

## Reference sources

### qiuqian-skill

- Repository: https://github.com/Kenn-W/qiuqian-skill
- Commit: `d527d87d9a3c3e5720475796f7e9784010a322db`
- License: MIT (LICENSE file and GitHub API).
- Files checked:
  - `data/hexagrams-1-64.json` — 55,083 bytes, SHA-256 `9420458c755aa7c1b6761c13baae764dfcaee0b75f2f0e3ae57a31d2cf973b0c`.
  - `data/index-64-full.json` — 7,360 bytes, SHA-256 `a0b7939c4b469bfb303a12015d203c3c5928c7fc5a6da6367ca75a0facc1e28c`.
  - `data/zhuang-gua-rules.json` — inspected for future structure; not imported in Stage 2A.
- Source note in that repository: `ctext.org/book-of-changes/`, 《武英殿十三經注疏》本《周易正義》.
- Actual use: candidate cross-check for 64 short names, 64 judgments and 384 line texts; source for 用九/用六; not copied as an engine.
- Verification scope: 64 names matched; 58/64 judgments and 359/384 lines matched after normalization (OpenCC traditional→simplified with 乾 protected, punctuation/whitespace removed). The remaining differences are recorded in `DIFF-REPORT.md` and are not silently rewritten.

### iching-divination

- Repository: https://github.com/wenyili/iching
- Commit: `a3c38432561abc1e2aa6325da563ca8c3ff07ffd`
- License: MIT (repository and npm package).
- File checked: `data/iching_simplified.json` — 79,781 bytes, SHA-256 `0ac024b0bd001d1200aaee81b1446f3cab559568fc6ac423a499a93fcc1545b4`.
- Actual use: candidate pinyin and English name labels only.
- **Text mapping defect confirmed:** the `judgment`/`lines` are shifted relative to `hex`/`binary`/`chinese` for multiple records (for example, its hex 3 is named 屯 but carries 蒙's judgment). Its Chinese/English body text is therefore **REJECTED** as a text cross-check source. Do not use it to “fix” the legacy text.

## Cross-check result

- 64/64 short names matched qiuqian-skill index.
- Pre-clean judgments: 58/64 exact after normalization.
- Pre-clean line texts: 359/384 exact after normalization.
- Post-clean comparison: 60/64 judgments and 360/384 line texts exact. Four judgment differences remain: three candidate-reference omissions (履/否/同人) and one 巽 wording variant. Twenty-four line differences remain; none were silently rewritten.
- Confirmed repairs applied:
  - 3 judgment placeholders (`'''`) replaced with the corresponding short hexagram name (履/否/同人).
  - 2 incomplete judgments restored (坤, 坎) from qiuqian-skill.
  - 1 targeted 乾卦 “终日干干” → “终日乾乾” correction, including the same confirmed phrase in 乾卦 commentary fields.
  - 用九 / 用六 added from qiuqian-skill (ctext-derived).
  - 130 commentary `'''` placeholders replaced by field labels (彖曰/象曰/文言曰).
- Not changed without a verified edition:
  - 24 remaining line-text differences vs the candidate reference (variant characters/readings).
  - 巽 judgment wording (`利有攸往`) where the candidate reference omits 有.
  - English translation body and its provenance/licence.
  - 64 English names; they are candidate labels, not authoritative translations.

## File status

| File | Status | Scope |
| --- | --- | --- |
| `hexagrams.zh.json` | PARTIALLY_VERIFIED | Structure, IDs, binary mapping, line order, targeted repairs; 24 line variants remain unverified. |
| `hexagrams.en.json` | UNVERIFIED | Structure only; translation source/licence not established. |
| `hexagrams.zh.extras.json` | PARTIALLY_VERIFIED | Structure and labels verified; commentary body not independently proofread. |
| `hexagrams.en.extras.json` | UNVERIFIED | Empty English Tuan/Wenyan retained; English Xiang source not established. |
| `trigrams.json` | VERIFIED | 8 trigrams and binary mapping; keyword annotations are editorial, not classical proof. |
| `names.json` | UNVERIFIED | Pinyin and English names are candidate labels only. |

## License status

- qiuqian-skill: MIT; attribution retained in this document and import metadata.
- iching-divination: MIT; only names/pinyin used as candidates; text rejected.
- Classical Chinese text: public-domain status assumed for the ancient text, but the concrete edition has not been verified. Do not claim a critical edition.
- English text: **provenance and redistribution licence unresolved**; do not present as an authoritative translation.
- This dataset is for internal development; release review is required before commercial redistribution.

## Artifacts

- `manifest.json` — machine-readable dataset status and known issues.
- `REVISIONS.json` — every before/after change with reason and evidence.
- `DIFF-REPORT.md` — summary of actual changes and known issues.
- `CHECKSUMS.sha256` — SHA-256 for every formal file.
- `source-manifest.json` — source file hashes and reference commits.
