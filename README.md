# Stormchasers

A local, browser-based HTML5 MOBA prototype inspired by League of Legends, featuring a clean modular architecture with pure simulation separated from rendering/UI and data-driven champion definitions.

The battlefield uses painted forest ruins, stone paving, crystal towers, and armored melee/caster minions. Champions use reference-based sprite atlases and chest-up portraits. Idle, running, attacks, casting, hit, stun/stasis, death, and respawn visuals follow simulation events. Sprites use key poses with transitions and horizontal mirroring. Projectile trails, weapon impacts, frost crystals, axe sweeps, and chemical effects follow each champion's abilities.

## Running Locally

Because modern browsers block ES module imports over `file://`, serve the folder over local HTTP:

- **Windows Quick Start**: Double-click `Launch Game.bat` (uses built-in Windows PowerShell `HttpListener` on `http://127.0.0.1:8765/` and opens your browser).
- **Or any static server**: e.g. `npx serve .` or `python -m http.server 8765`.

## Launcher and saves

Returning players enter Home with their local Summoner profile. New players choose a name and avatar or import a portable save. The Summoner page tracks career XP, three rotating missions and the five most recent completed matches.

Choose **1v1** or **3v3 — Ancient Ruin** to enter blind pick. In 3v3, five bots hover and lock their champions within 5–20 seconds. Each team locks three distinct champions. Enemy identities are revealed on the loading screen. **5v5 — Fallen Relics** is locked.

Open **Runes** during blind pick or use the 15-second rune phase after everyone locks in. Select either gem to see the other nine choices. Choosing the other equipped path swaps the two. Both keystones activate in battle. Pick two bonuses from the primary path and one from the secondary path. Selecting a checked primary bonus exchanges it for the unselected one. **Recommended** restores the role defaults. The current selection applies automatically when time expires.

Use **Download Summoner save** to export the profile, missions and match history. Completing a match records its result locally. Leaving an unfinished match discards its stats and mission progress.

## Combat indicators

- Hover or focus an icon above your abilities to see the effect and its source. Blue bonuses appear on the left and red penalties on the right. Ciara’s Fencing Dash and Meiko’s Horizon Shear apply on-hit effects while retaining their skill damage.
- A turret draws a targeting line from its crystal to the champion it selects. The reticle closes over 0.75 seconds. Leaving its 400-unit range clears the lock. A shot already in flight still follows its target.
- Enemy fountains lock onto each intruder independently inside the 210-unit healing radius. After 0.5 seconds the laser deals 1,000 true damage per second. Leaving the area breaks the lock.

## Controls

- **Right-Click**: Move to ground location or select an enemy to attack.
- **Left-Click**: Select target unit (champion, minion, turret, nexus) and cast basic attack if enemy.
- **Q / W / E / R**: Cast abilities toward cursor / target.
- **+ Button or Ctrl + Q / W / E / R**: Rank up abilities (Q/W/E up to rank 5; R up to rank 3 unlocked at Lv 6, 11, 16).
- **S**: Stop moving/attacking.
- **Download Summoner save**: Export your Summoner profile as JSON.
- **Home**: Leave the match and return to mode selection.
- **Y**: Toggle Camera Lock (hold **Space** to snap to champion). With the camera unlocked, move the pointer to a screen edge, hold the left or middle mouse button and drag, use arrow keys, or click the minimap to pan.

## Architecture

- `src/data/`: Pure data-driven configs (`constants.js`, `map-config.js`, `minions-data.js`, `champions/*.js`).
- `assets/`: Separate placeholder SVG icons and sprite definitions (`icons/ability-icons.js`, `sprites/*.js`).
- `assets/art/`: Generated PNG terrain, blue/red structure and minion atlas (4×2), and champion animation atlases with 10 actions × 10 source poses (100 per champion). Atlas guides register uneven gutters, isolate silhouettes and align feet. Images and prepared frame caches load before the launcher. Portrait images are generated reframings of the supplied splash references.
- `src/engine/`: Pure gameplay simulation (`game-world.js`, `combat.js`, `ability-system.js`, `status-effects.js`, `stats.js`, `ai.js`, `entities.js`, `math.js`).
- `src/render/`: Canvas 2D world & minimap renderers (`camera.js`, `world-renderer.js`, `minimap-renderer.js`).
- `src/input/` & `src/ui/`: Input controller, summoner launcher, blind pick, loading, HUD, Target Panel, Victory/Defeat modal.
- `src/persistence/`: Versioned local profile and match save serialization, validation and restoration.

## Combat timing

Champion artwork uses tight alpha bounds, with feet anchored to the ground. Visible neutral heights are Slayther **125**, Annalita **116.5**, and Reeva **114** world display units. Both turret silhouettes are drawn at **285** units. Action poses share the neutral body's scale, so crouching and death do not stretch the character to a fixed height. Idle holds one neutral pose with ten subtle torso-breathing frames over a 4.8-second cycle; head, feet and weapons stay fixed. Returning to idle blends over 200ms. Windups use poses 1–5, release begins at pose 6, and recovery uses poses 7–10. Movement animation follows distance traveled.

| Champion | Basic range | Basic windup | Projectile speed | Movement speed |
| --- | ---: | ---: | ---: | ---: |
| Annalita | 300 | 0.35s | 725/s | 285 |
| Slayther | 155, empowered W 170 | 0.28s | Melee | 280 |
| Reeva | 325 | 0.27s | 1180/s | 290 |

| Champion | Q | W | E | R |
| --- | --- | --- | --- | --- |
| Annalita | 0.3s windup, fixed 310 length, width 70, 1s travel | 0.3s delay, placement 300, shared radius 150, lasts 4s | 0.3s windup, selected single target within 310, projectile 965/s | 0.3s windup, selected champion within 300 |
| Slayther | 0.75s windup, radius 275 | 0.1s windup, grants 170 attack range until consumed/expired | 0.27s windup, radius 300 | 0.5s windup, 225 cast range, then 0.28s leap |
| Reeva | 0.27s windup, range 325, projectile 1380/s | 0.3s windup, placement 325, radius 135, lasts 4s | 0.1s windup, 6s buff, range 325, pierces 175 behind target, width 55 | 0.3s windup, radius 375 |

All champion windups are configurable in their champion definitions. Basic attack and targeted-cast ranges use center distance. Mana and cooldown are committed when casting starts. Stun, stasis, death, or Stop cancel a pending action. Movement or a new attack target cancels a basic attack windup. A spell can replace an attack windup. Targeted actions validate their target again at release. Already launched projectiles continue normally.

Player-facing descriptions show the ability behavior and calculated damage. Cast timing and extra range/radius metadata are available in configuration.

Melee minions move at 235 units/s and attack at 0.6 attacks/s. Caster minions move at 225 units/s and attack at 0.5 attacks/s. Melee range is 130 and caster range is 300. Each type has ten native frames for walking, ten for attacking and ten for death, with blue/red cloth and crystal colors. Attacks use 0.22s and 0.28s windups respectively; frame six starts exactly when the strike/projectile releases. Walk cadence follows distance traveled. Corpses remain non-targetable and non-colliding for the 1.2s death sequence, then fade out and are removed. Turrets use ten destruction frames over 1.5s, then retain a low rubble silhouette. All flipbooks use transparent isolated cells, a fixed neutral-body scale and premultiplied-alpha interpolation.

Ranged bots keep facing their opponent while backstepping. Sprite orientation retains its last side near vertical travel. Retreat uses separate entry and exit thresholds to avoid rapid direction oscillation.

Run the regressions with `node --test tests/*.test.mjs`.

## Body collision and hit registration

Living champions and minions separate using ground-circle footprints with a 6-unit gap. Buildings stay fixed. Movement steers around living buildings and projects destinations inside buildings to a reachable point outside them. Airborne leaps separate from ground bodies after landing.

Targeted missiles keep their selected target and register contact at the body boundary. Directional missiles use swept segment/circle contact ordered by first impact. Piercing waves track unit IDs so each unit is hit once. Minion health bars snap to screen pixels and use bounded integer fill widths to avoid subpixel shimmer during movement.

## Minion targeting and VFX

All turrets have a 400-unit center-to-center attack range. Both minion types acquire targets within 380 units, prioritizing enemy minions, then targetable structures, then champions. They retain an equally ranked target to avoid interrupted swings. A champion starting a basic attack against an allied champion, or dealing champion damage, draws defensive minion aggro within 380. Defensive aggro overrides normal priorities until the attacker dies, becomes untargetable, or moves beyond 380; returning inside does not restore the old aggro.

The chemical pool has ten looping liquid frames, small seeded bubbles and soft vapor. Impact flipbooks interpolate premultiplied alpha and composite once with source-over. Isolated cells, transparent gutters, alpha cleanup and feathering remove rectangular texture borders. AoE and pool particles clip to their ground hit disks, frost waves clip to their traveled hit strip, and impact particles clip to the declared impact radius around the visible contact point. Upright character status art has its own local visual volume.

Canvas regressions can be run with `python tests/rendering-browser.py` using Python Playwright and Chromium at `/usr/bin/chromium`. They check 300 distinct champion poses, 34 VFX cells, transparent borders, loop continuity and pixel containment. Gameplay regressions use `node --test tests/*.test.mjs`.

Portraits retain their native resolution: Annalita is 1254×1254; Slayther and Reeva are lossless 887×887 crops of their source panels. The launcher, blind pick, loading, HUD and battle announcer share the same decoded portrait URLs, without a thumbnail resize step.

Launcher end-to-end checks run with `python tests/frontend-browser.py`. They cover English qualitative tooltips, hidden enemy picks, locked modes, profile persistence, JSON download/import, restored progression, and desktop/mobile layouts. Image checks compare portrait pixels against the source and verify visible images decode without bitmap upscaling at 2× display density.

## Battle announcer

Champion deaths trigger an English top-center banner over the map. Killer and victim portraits are circular, with blue/red team borders. Banners use a translucent, feathered background and do not intercept map clicks. Multikills replace the standard kill banner for the second through fifth consecutive kills, with an inclusive ten-second window measured from the previous kill.

The no-death streak resets when its owner dies. It announces Killing Spree at three kills, Rampage at four, Unstoppable at five, and Godlike from six onward. A matching Triple/Quadra/PENTA suppresses its corresponding streak message. Other earned streak messages follow the kill/multikill banner. ACE follows the sequence when the last living champion on the victim's team dies; in the current 1v1 mode this can happen on each champion kill. Posthumous kills still qualify for the time-based multikill window.

Each banner lasts 2.4 seconds. Notifications queue in order, retain portrait snapshots and advance with match time. Environmental champion deaths use a victim portrait and “has been slain.”

Run announcer gameplay tests with `node --test tests/announcer.test.mjs` and browser presentation checks with `python tests/announcer-browser.py`. The browser check covers an actual projectile kill, the following ACE, all multikill/streak tiers, team-colored portrait borders, and mobile containment.

## Size and distance tuning

Edit champion visible heights and turret height in `assets/sprites/unit-sizes.js`. Basic attack ranges, derived ability-distance scales, minion size/range scale and turret range live in `src/data/constants.js`. Champion ability lengths, widths, placement ranges and effect radii are tuned explicitly in `src/data/champions/`. Ancillary ice-pillar core/projectile dimensions and Slayther landing visuals retain derived scaling from their attack-range baselines. Minion rendering and collision radius are doubled from the previous 0.7 scale to 1.4: draw height 85.4, melee body radius 23.8, caster body radius 21. Attack ranges are tuned independently: melee 130 and caster 300. Minion acquisition/defensive aggro remains 380. Older saves adopt the current minion geometry and turret range when restored.

`python tests/champion-idle-browser.py` checks the actual cropped draw heights, motion restricted to the torso, fixed idle silhouettes and ground anchors, and run-to-idle transitions. It also captures a short comparison clip in `/tmp/stormchasers-idle-heights.webm`.

## Expanded battlefield

The playable lane is 720 units wide (previously 480). Nexus-to-nexus length is 4367.8 units, exactly 1200 longer than the previous 3167.8. World bounds expand to about 3648.5 units per side while retaining the diagonal layout. Bases, towers, wave spawns and waypoints derive from the extended endpoints; battlefield and minimap artwork share an aligned stretch along/across the lane. Camera zoom defaults to 0.88, with screen/world picking, drag panning, camera bounds and minimap clicks accounting for zoom and current world size. Legacy saves remap their positions once onto the larger battlefield while preserving progression.

Run `node --test tests/*.test.mjs` for map geometry, camera inversion, corpse lifetime and save migration regressions. `python tests/unit-animation-browser.py` checks 140 isolated unit/turret frames, all ten frames per action, reduced corpse/rubble height, attack release timing, zoom-aware dragging and minimap input, and captures the expanded map in `/tmp/stormchasers-expanded-map.png`.

### Bot profiles for new champions

Lane decisions and purchases use `src/engine/bot-profile.js`. A champion's
`role`, `attackType`, `stats.attackRange`, `stats.maxMana` and damage type
supply defaults. Each 3v3 team sends its highest scoring bot to scout before
the first wave. The others wait near the outer turret. For example, a new
ranged mage with a standard offensive Q can use this definition fragment.

```js
ai: {
  damageType: 'magic',
  lane: 'poke',
  skills: { Q: { purpose: 'poke' } }
}
```

Use `lane: 'farm'` to prioritize preparing last hits. Leave `build` unset for
automatic gear selection or set it to a shared profile such as `'duelist'`.
The shop walks the existing recipes, buys boots after the first completed
item and uses recent incoming damage for adaptive defense slots.
No champion ID registration is needed for these decisions.

Declare only supported skill purposes in `ai.skills` (see `bot-actions.js`).
The engine still requires the ability's targeting, values and cast logic.
Unique mechanics such as swapping with a shadow need a dedicated strategy.
Omit `skills` on champions retaining a legacy combat strategy.
Run `node --test tests/bot-lane.test.mjs` to exercise the shared path.
