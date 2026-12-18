# Fortune modules

## Implemented

- `modules/iching/` — Stage 2A knowledge data contract, cleaning and validation; Stage 2B deterministic 18-face casting engine and hexagram mapping. Agent tools, persistence, API and web UI are not implemented yet.

## Future modules

- `modules/tarot/` — deck, draws, spreads, reveal animation and interpretation.
- `modules/astro/` — birth chart, planetary positions, houses and interpretation.
- `modules/bazi/` — birth data, calendar conversion, four pillars and rules.

## Module requirements

Each module owns its domain types, engine, knowledge, application services, persistence, Agent tools, web entry and tests. A module must not import another module's internals; cross-module access uses documented contracts. The API and web apps compose modules through their public entry points only.

Planned modules stay absent or explicitly `planned`; they must never expose fake results.
