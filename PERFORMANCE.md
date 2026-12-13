# Stormchasers performance plan

## Current runtime

- Camera math, pointer input and HUD layout stay in CSS pixels. Only the battlefield backing canvas changes resolution. Two-second sampling windows drop one step (100%, 85%, 70%) when more than 25% of frame intervals exceed 22 ms. Recovery takes six consecutive windows below 4% misses. The minimap refreshes at up to 20 Hz.
- Shared resources warm up in separate tasks. Champion action sheets load for unique picks with two concurrent decodes. Over six unique picks, or over two on devices reporting at most 4 GB, the loader requests 75% linear resolution. Unsupported bitmap resizing falls back to original art. Returning home closes resized bitmaps and releases sheet references.
- Author action cells with both dimensions divisible by four. Register new action sheets with their champion ID in the asset loader. Use the sheet draw method with original pixel coordinates, including for shadows or transformations. Do not derive combat geometry from texture dimensions.
- Each minion phase shares live vision sources and enemy lists per team. Target priority and retained targets are evaluated in one scan. Collision passes reject separated bodies before calculating distances. Keep the lists local to this phase because deaths and reveals can change between phases.

## Repeatable checks

Run these separately from the repository root on an idle machine.

| Command | Measurement |
| --- | --- |
| `node --test tests/*.test.mjs` | Gameplay regressions and resolution controller |
| `node tests/simulation-benchmark.mjs` | CPU time per simulation step, including bots, with 8, 24 and 40 initial minions |
| `python tests/render-benchmark.py` | Scripted combat at 1280 × 720 with 24 minions, both render scales and forced canvas readback |
| `python tests/match-assets-browser.py` | Lobby loading, duplicate picks, ten champions, bitmap release and second match |
| `python tests/render-cache-browser.py` | Terrain reuse, zoom, minimap and HUD cache invalidation |

Browser tests require Playwright and Chromium. Readback timing excludes HUD, input and display presentation. Texture estimates assume four bytes per pixel. Browser caches, temporary decodes, canvas buffers and GPU allocations add to process memory.

## Before opening 5v5

1. Record real presentation intervals and long tasks during a ten-minute fight on integrated graphics at 720p and 1080p. Include camera sweeps, recalls, deaths, the shop and scoreboard. Track p95, p99 and counts above 33 ms. For 60 Hz, the whole frame has 16.7 ms.
2. Compare memory after five lobby → match → lobby cycles. Record separate JavaScript heap, renderer process and GPU estimates. Investigate retained references if post-match usage keeps growing. If peak decoding dominates, generate compact sheets offline and serve those directly.
3. If simulation p95 exceeds 4 ms on target hardware, profile dense waves and add a spatial index for nearby collision candidates. Preserve deterministic pair order and compare target selection and replay outcomes.
4. If rendering remains dominant, profile translucent effects and atlas uploads before moving sprite batches to WebGL. Keep telegraphs, damage timing, hit boundaries and fog rules identical. Check visual parity at each resolution.
5. Validate team spawn spacing, pathing, role balance, HUD and map objectives separately. The ten-hero stress scene uses the current lane and does not enable the 5v5 mode.
