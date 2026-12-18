# I Ching casting engine

Pure, deterministic calculation from 18 coin faces to six lines, primary/relating hexagrams and changing lines. It performs no I/O, network, database, AI or animation work.

## Coin encoding

| Face    | Value |
| ------- | ----- |
| `back`  | 2     |
| `front` | 3     |

- `back/back/back` = 6 (old yin; changing)
- `back/back/front` = 7 (young yang; stable)
- `back/front/front` = 8 (young yin; stable)
- `front/front/front` = 9 (old yang; changing)

## Ordering

- Six throws are ordered **first throw = 初爻 (line 1)** through sixth throw = 上爻 (line 6).
- The dataset `binary` string is **top line → bottom line** (line 6 first, line 1 last). This matches the Stage 2A dataset (e.g. 水雷屯 = 010001; upper 010 坎, lower 001 震) and the legacy algorithm's `reverse()`.
- `primaryBinary` and `relatingBinary` use that same top-to-bottom display order.

## API

```ts
const index = buildHexagramIndex(hexagrams);
const engine = createIChingEngine(index);
const result = engine.cast(input);
```

`cast` validates the exact six-by-three structure; invalid input throws `CastInputError` and never returns partial results. `CastResult` is frozen, including line arrays and values.

## Randomness

`generateRandomCastInput` uses a `RandomSource`. The production source uses `node:crypto.randomBytes`; tests use an injected deterministic source for reproducibility. The calculator never generates randomness internally.

## Not in this module

No interpretation, AI, API, DB, SSE or animation. `data/iching/v1` is consumed only through an injected `HexagramIndex`.
