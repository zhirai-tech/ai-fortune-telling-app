# Data source record (template)

Copy this file to `SOURCE.md` for each imported dataset and fill every field.

| Field                      | Value                                      |
| -------------------------- | ------------------------------------------ |
| Data file name             |                                            |
| Data version               |                                            |
| Original source            |                                            |
| Source URL / reference     |                                            |
| Licence / usage condition  |                                            |
| Verification status        | unverified / partially verified / verified |
| SHA-256                    |                                            |
| Import date                |                                            |
| Imported by                |                                            |
| Cleaning record            |                                            |
| Manual revisions           |                                            |
| Mapping from original rows |                                            |
| Known gaps                 |                                            |
| Reviewer                   |                                            |

## Cleaning rules

- Remove transport artefacts such as leading `'''` markers.
- Do not perform blanket character replacement. Fix only confirmed errors and record each one.
- Keep the original record identifier and the cleaned record identifier.
- Record every skipped or conflicting row; do not silently drop data.
- Recompute SHA-256 after cleaning and store both hashes.
