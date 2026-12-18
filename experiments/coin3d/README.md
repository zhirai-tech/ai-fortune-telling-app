# 3D Coin Lab (evaluation only)

Isolated Three.js evaluation demo. It does **not** replace the production page at `apps/web` / port 3101.

## Run

```bash
node experiments/coin3d/server.mjs
```

- Demo: `http://127.0.0.1:3110/`
- API proxy: `/api` → `http://127.0.0.1:3100` (`API_BASE_URL` override)
- No npm dependency was added. Three.js r160.1 is vendored under `vendor/` (MIT; see `vendor/LICENSE-three.txt`).

## What is tested

- Three procedural 3D coins with thickness, bevel, square holes, front/back canvas/PBR textures, lighting and contact shadows.
- Real backend `POST /api/iching/cast/random`; first toss group drives all three coin faces.
- Independent 3D trajectories/spins; final face orientation is selected from the real API result.
- Replay uses the saved faces and makes no new random request.

## Asset boundary

The demo deliberately does not ship a downloaded external Chinese coin scan. Candidate models and their licenses are documented in the Stage 2G evaluation report. To test a GLB scan later:

1. Download a model with a compatible license.
2. Put it in `models/` (do not commit unknown-license assets).
3. Add `GLTFLoader` and preserve the attribution/NOTICE.
4. Replace only the visual mesh; keep the production six-toss state machine and API binding.

## Candidate model notes

- Artec 3D, "Chinese Coin", Sketchfab, **CC BY 4.0** — real scan, 4.9 MB GLB, ~114k faces. Best visual fidelity after web optimization.
- AyoubBani, "Chinese Coin", Sketchfab, **CC BY 4.0** — 27,648 faces, 0 textures, GLB 781,788 bytes. Lightweight fallback.
- BenP5, "Chinese coin (Tang dynasty)", Sketchfab, **CC BY 4.0** — 30,944 faces, ~40 MB GLB, 4096 textures; too heavy before optimization.
- Global Digital Heritage "Chinese coin" — **CC BY-NC 4.0**, excluded from commercial use.
- No modern pound/US coin asset is used.

## License

Three.js is MIT. The procedural demo code is part of this repository. External scan assets are **not** included and remain subject to their own attribution/license requirements.
