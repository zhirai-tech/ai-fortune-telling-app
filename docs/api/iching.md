# I Ching HTTP API (Stage 2C)

Base URL for local development: `http://127.0.0.1:3100`

The API is a thin HTTP layer over the Stage 2B deterministic engine. It has no database, authentication, AI, SSE or history.

## Health

```http
GET /api/health
```

`200 OK`:

```json
{
  "ok": true,
  "status": "ok",
  "service": "yijing-agent",
  "version": "0.1.0",
  "stage": "stage-2c",
  "datasetVersion": "1.0.0"
}
```

No database or external service is queried.

## Deterministic cast

```http
POST /api/iching/cast
Content-Type: application/json
```

Request body: exactly one field, `throws`, containing six throws of three coin faces.

```json
{
  "throws": [
    ["back", "back", "back"],
    ["back", "back", "front"],
    ["back", "front", "front"],
    ["front", "front", "front"],
    ["back", "back", "back"],
    ["back", "back", "front"]
  ]
}
```

`200 OK`:

```json
{
  "ok": true,
  "data": {
    "input": { "throws": [["back", "back", "back"], "..."] },
    "normalizedInput": "back/back/back|back/back/front|...",
    "lines": [
      {
        "position": 1,
        "faces": ["back", "back", "back"],
        "value": 6,
        "yinYang": "yin",
        "changing": true
      }
    ],
    "values": [6, 7, 8, 9, 6, 7],
    "primary": { "id": 2, "binary": "000000" },
    "changingLines": [1, 4, 5],
    "relating": { "id": 1, "binary": "111111" }
  }
}
```

The response is deterministic: the same valid `throws` always returns the same `data`.

## Server-side random cast

```http
POST /api/iching/cast/random
```

The server calls `generateRandomCastInput()` (production source: `node:crypto.randomBytes`), then sends the real 18 faces through the same deterministic engine. The response uses the same `data` shape and includes the exact generated faces in `data.input.throws`.

The endpoint does not accept or use a seed; it never calls the test PRNG.

## Knowledge queries

These endpoints read the formal `data/iching/v1` dataset through `modules/iching/knowledge`. They never recalculate a cast and never modify data files or source metadata.

### Get a hexagram

```http
GET /api/iching/hexagrams/:id
```

`200 OK` returns the complete structured record: `datasetVersion`, `hexagramId`, `hexagramName`, `binary`, `upperTrigram`, `lowerTrigram`, Chinese judgment/lines/commentary, 用九/用六 where present, English content, and a flat `texts` array. Missing content is returned with `available: false` and `text: null`; it is not substituted from another field.

### Get one line

```http
GET /api/iching/hexagrams/:id/lines/:position
GET /api/iching/hexagrams/:id/lines/:position?lang=en
```

`position` is `1..6` (初爻至上爻); default language is `zh`. English text is marked `UNVERIFIED`.

### Get all texts

```http
GET /api/iching/hexagrams/:id/texts
```

Returns `datasetVersion`, `hexagramId`, `hexagramName`, and every available/missing text record. Every record includes:

- `language`: `zh` or `en`
- `contentType`: `judgment`, `line`, `tuan`, `xiang`, `wenyan`, `useNine`, `useSix`
- `position`: 1–6 for lines, `null` for other content
- `available`, `text`
- `verificationStatus`
- `sources[]` (legacy file hash, qiuqian/ctext references, licence notes)
- `revisionInfo[]` (matching entries from `REVISIONS.json`)

### Query by name

```http
GET /api/iching/hexagrams?name=乾为天
GET /api/iching/hexagrams?name=乾
GET /api/iching/hexagrams?name=qian
GET /api/iching/hexagrams?name=Initiating
```

Exact full name, short name, pinyin and candidate English name are accepted. If a name matches multiple hexagrams (for example `天`), the response is `409 AMBIGUOUS_HEXAGRAM_NAME` with `error.details` candidates. Unknown names return `404`.

## Model configuration metadata

```http
GET /api/iching/models
```

Returns the configured local model IDs and whether interpretation is available. It never returns the LAN model base URL, API key or other environment values. The UI uses this endpoint for its 3B/7B options and status; actual model identity is confirmed again in each interpretation response.

## Grounded interpretation (local models)

```http
POST /api/iching/interpret
Content-Type: application/json
```

Request body must contain exactly three fields: `question`, `throws`, and `model`.

- `model` is `3b` or `7b`; the server maps it to `AI_MODEL_3B` / `AI_MODEL_7B`.
- The cast is computed server-side from `throws`; clients cannot supply hexagram IDs or classical text.
- The response keeps server-authoritative `hexagram`, `classicalTexts`, sources, statuses and revision IDs separate from model-generated `interpretation` fields.
- Model output is validated for JSON structure, unsupported quotes, third hexagram names and non-changing line labels.

Environment variables (never commit actual values): `AI_BASE_URL`, `AI_MODEL_3B`, `AI_MODEL_7B`, `AI_TIMEOUT_MS`, optional `AI_API_KEY`. The client accepts only the configured model IDs and rejects a response whose model ID differs.

## Errors

Error responses use:

```json
{ "error": { "code": "INVALID_COIN_FACE", "message": "..." } }
```

| HTTP | Code                        | Meaning                                                                      |
| ---: | --------------------------- | ---------------------------------------------------------------------------- |
|  400 | `INVALID_REQUEST_BODY`      | Body is not an object, has missing/extra fields, or `throws` is not an array |
|  400 | `INVALID_JSON`              | Body is not valid JSON                                                       |
|  400 | `INVALID_CAST_LENGTH`       | Not exactly six throws                                                       |
|  400 | `INVALID_THROW`             | A throw is not exactly three faces, or a flat 18-face list is supplied       |
|  400 | `INVALID_COIN_FACE`         | A face is not `back` or `front`                                              |
|  404 | `NOT_FOUND`                 | Unknown route                                                                |
|  405 | `METHOD_NOT_ALLOWED`        | Wrong method; `Allow` header is set                                          |
|  413 | `PAYLOAD_TOO_LARGE`         | Body exceeds 16 KB                                                           |
|  400 | `INVALID_HEXAGRAM_ID`       | Hexagram ID is not a positive integer                                        |
|  404 | `HEXAGRAM_NOT_FOUND`        | Hexagram or name not found                                                   |
|  400 | `INVALID_LINE_POSITION`     | Line position is not 1..6                                                    |
|  400 | `INVALID_LANGUAGE`          | Language is not `zh`/`en`                                                    |
|  400 | `INVALID_QUERY`             | Missing or empty name query                                                  |
|  409 | `AMBIGUOUS_HEXAGRAM_NAME`   | Name matches multiple hexagrams; `error.details` lists candidates            |
|  500 | `KNOWLEDGE_DATA_ERROR`      | Formal dataset cannot be used                                                |
|  503 | `MODEL_NOT_CONFIGURED`      | Local model environment is not configured                                    |
|  503 | `MODEL_UNAVAILABLE`         | Local model connection failed                                                |
|  504 | `MODEL_TIMEOUT`             | Local model request timed out                                                |
|  502 | `MODEL_HTTP_ERROR`          | Local model returned a non-2xx response                                      |
|  502 | `MODEL_ID_MISMATCH`         | Response model ID differs from the requested configured ID                   |
|  502 | `MODEL_OUTPUT_INVALID`      | Response is not valid JSON / lacks required fields                           |
|  502 | `MODEL_UNSUPPORTED_QUOTE`   | Model quoted text that is not in the provided knowledge                      |
|  502 | `MODEL_HEXAGRAM_MISMATCH`   | Model mentioned a third hexagram                                             |
|  502 | `MODEL_LINE_MISMATCH`       | Model mentioned a non-changing line position                                 |
|  500 | `INTERPRETATION_DATA_ERROR` | Knowledge data for the cast could not be loaded                              |
|  500 | `CAST_DATA_ERROR`           | Hexagram data or calculation is unavailable                                  |
|  500 | `INTERNAL_ERROR`            | Unhandled server error                                                       |

Error responses never include stack traces, absolute paths or environment variables. The server logs only a short diagnostic code for data errors.

## Limits and boundaries

- Body limit: 16 KB.
- No authentication, quota, history, database, SSE or frontend; local model calls are server-side only.
- The API does not recalculate hexagrams itself; it calls the Stage 2B engine.
- The API loads the formal dataset via `modules/iching/knowledge`, not the legacy backup.
