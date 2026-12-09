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
- **Y**: Toggle Camera Lock (hold **Space** to snap to champion). With the camera unlocked, move the pointer to a screen edge, hold the left or middle mouse button and drag, use arrow keys, or click the minimap to pan.

## Architecture

- `src/data/`: Pure data-driven configs (`constants.js`, `map-config.js`, `minions-data.js`, `champions/*.js`).
- `assets/`: Separate placeholder SVG icons and sprite definitions (`icons/ability-icons.js`, `sprites/*.js`).
- `assets/art/`: Generated PNG terrain, blue/red structure and minion atlas (4×2), and champion animation atlases (6×8). Champion action sheets contain 48 frames in a 6×8 grid. Images load before Champion Select. Portrait images are generated reframings of the supplied splash references.
- `src/engine/`: Pure gameplay simulation (`game-world.js`, `combat.js`, `ability-system.js`, `status-effects.js`, `stats.js`, `ai.js`, `entities.js`, `math.js`).
- `src/render/`: Canvas 2D world & minimap renderers (`camera.js`, `world-renderer.js`, `minimap-renderer.js`).
- `src/input/` & `src/ui/`: Input controller, Champion Select, HUD, Target Panel, Victory/Defeat modal.

## Combat timing

Champion sprite frames are 124.8 px tall, 60% of the turret's 208 px draw height. Idle/run, basic attack, Q/W/E/R, hit, stun and death use separate animation rows. Windups show the first three action poses, release begins at the fourth pose, and recovery uses the remaining poses. Movement animation follows distance traveled.

| Champion | Basic range | Basic windup | Projectile speed | Movement speed |
| --- | ---: | ---: | ---: | ---: |
| Annalita | 325 | 0.4s | 550/s | 285 |
| Slayther | 155, empowered W 165 | 0.36s | Melee | 280 |
| Reeva | 350 | 0.24s | 1180/s | 290 |

| Champion | Q | W | E | R |
| --- | --- | --- | --- | --- |
| Annalita | 0.4s windup, fixed 450 length, width 90, 1s travel | 0.4s delay, placement 400, shared radius 170 | 0.52s windup, selected single target within 400 | 0.48s windup, selected champion within 400 |
| Slayther | 0.6s windup, radius 190 | 0.16s windup, grants 165 attack range until consumed/expired | 0.4s windup, radius 250 | 0.52s windup, 180 cast range, then 0.28s leap |
| Reeva | 0.28s windup, range 350 | 0.28s windup, placement 375, radius 190 | 0.16s windup, range 350, pierces 150 behind target, width 70 | 0.4s windup, radius 400 |

Reeva's windups and Slayther W's 0.16s windup are configurable defaults. Basic attack and targeted-cast ranges use center distance. Mana and cooldown are committed when casting starts. Stun, stasis, death, or Stop cancel a pending action. Movement or a new attack target cancels a basic attack windup. A spell can replace an attack windup. Targeted actions validate their target again at release. Already launched projectiles continue normally.

Champion windups have been reduced by 20%. Player-facing descriptions show the ability behavior and calculated damage. Cast timing and extra range/radius metadata are available in configuration.

Melee minions move at 235 units/s and attack at 0.6 attacks/s. Caster minions move at 225 units/s and attack at 0.5 attacks/s. Their six-frame attacks use 0.22s and 0.28s windups respectively, with damage/projectile release at the strike pose. The minion attack atlas and the frost, dust, vapor and ice-enclosure VFX atlas both use a 6×4 grid.

Ranged bots keep facing their opponent while backstepping. Sprite orientation retains its last side near vertical travel. Retreat uses separate entry and exit thresholds to avoid rapid direction oscillation.

Run the regressions with `node --test tests/*.test.mjs`.

## Body collision and hit registration

Living champions and minions separate using ground-circle footprints with a 6-unit gap. Buildings stay fixed. Movement steers around living buildings and projects destinations inside buildings to a reachable point outside them. Airborne leaps separate from ground bodies after landing.

Targeted missiles keep their selected target and register contact at the body boundary. Directional missiles use swept segment/circle contact ordered by first impact. Piercing waves track unit IDs so each unit is hit once. Minion health bars snap to screen pixels and use bounded integer fill widths to avoid subpixel shimmer during movement.
