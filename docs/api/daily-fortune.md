# Daily fortune API

Daily guidance for the 今日 page. The four-dimension reading is produced by the
server; a local model only adds two short accents.

## `GET /api/daily-fortune/today`

Query:

| Parameter | Required | Format       | Notes                                                                            |
| --------- | -------- | ------------ | -------------------------------------------------------------------------------- |
| `date`    | no       | `YYYY-MM-DD` | Defaults to the server's local date. Allowed range: 31 days back to 1 day ahead. |

Response `200`:

```json
{
  "ok": true,
  "data": {
    "date": "2026-10-26",
    "overall": "今天的关键词是「收着点」。……",
    "dimensions": [
      {
        "key": "wealth",
        "label": "财富",
        "icon": "财",
        "summary": "正财还稳，偏财别赌。今天适合守钱，不适合听消息追涨。",
        "do": "先保底，再做小额度尝试。",
        "avoid": "借钱投资，跟风加仓。"
      }
    ],
    "keyword": "收着点",
    "tip": "今天先保底，别冒进投资。",
    "source": "ai",
    "generatedAt": "2026-10-26T18:59:02.114Z",
    "model": "qwen2.5:7b",
    "available": true
  }
}
```

- `dimensions` always contains `wealth`, `health`, `career`, `love` in that order.
- `source` is `baseline` while the model accent is missing, and `ai` once it is cached.
- `keyword` and `tip` are `null` until the accent is available.
- `available` reports whether a local model is configured on the server. It is `false`
  when no model is set, and the endpoint still answers with the baseline.
- The response never contains a model address, API key or other server configuration.

Errors:

| Status | Code                 | When                                                |
| ------ | -------------------- | --------------------------------------------------- |
| 400    | `INVALID_DATE`       | `date` is not a real calendar date in `YYYY-MM-DD`. |
| 400    | `DATE_OUT_OF_RANGE`  | `date` is more than 31 days back or 1 day ahead.    |
| 405    | `METHOD_NOT_ALLOWED` | Anything other than `GET` (`Allow: GET`).           |

## Behaviour

1. The baseline reading is deterministic per date: the same date always yields the same
   four dimensions, so every visitor and every server restart sees identical copy.
2. The first request of a day returns the baseline immediately and starts accent
   generation in the background. The accent is validated (keyword 2-5 characters, tip
   10-40 characters, no absolute claims); a rejected answer is retried once with the
   rejection reason and then kept out for 10 minutes.
3. Results are cached in memory until the next local midnight. There is no database and
   no cross-process sharing, so a restart simply regenerates once.
4. `GET /api/health` reports `{ "dailyFortune": { "available": true, "model": "…" } }`.
