# Stormchasers

A local, browser-based HTML5 MOBA prototype inspired by League of Legends, featuring a clean modular architecture with pure simulation separated from rendering/UI and data-driven champion definitions.

The battlefield uses painted forest ruins, stone paving, crystal towers, and armored melee/caster minions. All three champions use reference-based sprite atlases and chest-up portraits. Idle, running, attacks, casting, hit, stun/stasis, death, and respawn visuals follow simulation events. Sprites use key poses with transitions and horizontal mirroring. Projectile trails, weapon impacts, frost crystals, axe sweeps, and chemical effects follow each champion's abilities.

## Running Locally

Because modern browsers block ES module imports over `file://`, serve the folder over local HTTP:

- **Windows Quick Start**: Double-click `Launch Game.bat` (uses built-in Windows PowerShell `HttpListener` on `http://127.0.0.1:8765/` and opens your browser).
- **Or any static server**: e.g. `npx serve .` or `python -m http.server 8765`.

## Controls

- **Right-Click**: Move to ground location or select an enemy to attack.
- **Left-Click**: Select target unit (champion, minion, turret, nexus) and cast basic attack if enemy.
- **Q / W / E / R**: Cast abilities toward cursor / target.
- **+ Button or Ctrl + Q / W / E / R**: Rank up abilities (Q/W/E up to rank 5; R up to rank 3 unlocked at Lv 6, 11, 16).
- **S**: Stop moving/attacking.
- **Y**: Toggle Camera Lock (hold **Space** to snap to champion). With the camera unlocked, move the pointer to a screen edge, hold the middle mouse button and drag, use arrow keys, or click the minimap to pan.

## Architecture

- `src/data/`: Pure data-driven configs (`constants.js`, `map-config.js`, `minions-data.js`, `champions/*.js`).
- `assets/`: Separate placeholder SVG icons and sprite definitions (`icons/ability-icons.js`, `sprites/*.js`).
- `assets/art/`: Generated PNG terrain, blue/red structure and minion atlas (4×2), and champion animation atlases (4×4). Images load before Champion Select. Portrait images are generated reframings of the supplied splash references.
- `src/engine/`: Pure gameplay simulation (`game-world.js`, `combat.js`, `ability-system.js`, `status-effects.js`, `stats.js`, `ai.js`, `entities.js`, `math.js`).
- `src/render/`: Canvas 2D world & minimap renderers (`camera.js`, `world-renderer.js`, `minimap-renderer.js`).
- `src/input/` & `src/ui/`: Input controller, Champion Select, HUD, Target Panel, Victory/Defeat modal.
