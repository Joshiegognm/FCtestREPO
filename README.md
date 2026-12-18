# FC Stadium Lab

A browser-first 3D football game foundation built with the PlayCanvas Engine and Vite. The project is being developed as an original football experience inspired by the FIFA 22 keyboard-and-mouse style, with historical football eras and club-building systems.

## Current foundation

### 3D match prototype
- Procedural stadium, pitch, markings, goals, stands, advertising boards and floodlights.
- 22 player entities with procedural fallback models and a standard humanoid rig/animation driver.
- Optional imported, skinned GLB footballers with automatic role-based assignment and authored animation clips.
- Player locomotion uses acceleration-limited movement, braking distance, inertia-aware turning and lower human-scale top speeds.
- Ball movement with gravity, bounce, rolling friction and pitch boundaries.
- Driven shots, ground passes, through balls, lofted passes/crosses and finesse-curved deliveries.
- Hold left mouse to charge a pass; release to send it toward the cursor. Aim at a teammate for a weighted pass, or into open grass for a through ball into space.
- Hold the Finesse modifier while passing (before or during the charge) to add a controlled curve to ground or lofted deliveries.
- Hold right mouse to charge a shot; release to shoot. The inside-foot strike is selected by attacking flank, so right-flank shots use the left foot and left-flank shots use the right foot.
- Hold middle mouse while defending to close down and pressure the opponent. PlayStyle activations appear as a short badge over the player who triggered them.
- Directional skill-move shortcuts while the player has possession.
- Simple goalkeeper tracking, defender pressure, goals, scoreboard, match clock and restart.
- Gameplay, broadcast and aerial cameras, day/night lighting, graphics presets and touch controls.

### Historical club and season selection
- Season selector covers 2008/09 through 2023/24.
- Curated club selection for the Premier League, La Liga, Bundesliga, Serie A and Ligue 1.
- Classic competition mode selector with league-season, continental cup, European cup, domestic cup and international-style tournament templates.
- The current classic-mode screen starts a match using the selected setup. Full group tables, fixtures, knockout brackets and season simulations are still planned.

### Ultimate Team foundation
- Local browser profile with a starting coin balance and saved collection.
- One-time free starter pack and coin-priced premium packs.
- Original demo player cards with ratings and attribute values.
- Add/remove players from an 11-player matchday squad.
- Demo transfer market purchases and local player-card listings.
- Coin rewards when a match reaches full time.

### Custom keyboard controls
- Remappable movement, sprint, shoot, passing, finesse, skill moves, player switch, pause and camera actions.
- Key bindings are stored locally in the browser.
- Default actions: WASD, Shift, Space, F, G, V, E, Q, R, Tab, Escape and C.

## Important prototype boundaries

This is a playable foundation, not yet a complete FIFA-scale game. The fallback footballers use procedural low-detail geometry, but the game now supports imported skinned GLB characters, a standard humanoid joint map and authored animation clips. The automatic rig is a geometric starting point: complex meshes may need weight cleanup in Blender. Ball and player interactions remain simplified rather than reproducing a fully tuned historical FIFA physics model.

The club and season archive currently provides selection data, not verified full historical squads for every season. Ultimate Team currently uses original fictional demo cards and a local browser save. The transfer market is a local demonstration, not a live online economy. Classic competition screens are templates; complete fixtures and tournament progression remain in development.

Official club crests, licensed kits, player likenesses, commentary, music and proprietary game assets are not bundled. The project will use original assets, appropriately licensed material or user-provided content.

## Run on ChromeOS / Linux

From the repository folder:

    npm install
    npm run dev

Open http://localhost:3000 in Chrome and keep the terminal running.

For a production build:

    npm run build
    npm run preview

Node.js 20.19+ is required by the current Vite 8 toolchain.

## Project structure

    src/playcanvas/main.js                 Engine startup, match logic, UI wiring and controls
    src/playcanvas/stadium-generator.js    Stadium geometry and procedural fallback footballers
    src/playcanvas/player-model-pipeline.js GLB loading, humanoid joint mapping and animation selection
    assets/players/source/                  Upload folder for unrigged source characters
    public/assets/players/                  Processed skinned GLBs and runtime manifest
    tools/rigging/                          Blender auto-rig, registration and validation scripts
    src/playcanvas/football-data.js         Season, league, club and competition catalogue
    src/playcanvas/controls.js              Default and saved keyboard bindings
    src/playcanvas/ultimate-team.js         Local profile, packs, player cards and transfer market
    src/playcanvas/styles.css               Responsive match HUD and game hub interface
    index.html                              Game hub, match HUD and touch controls

The old React/Three.js source remains on the main branch as migration reference. A complete pre-PlayCanvas backup is available at:

https://github.com/Joshiegognm/FCtestREPO/tree/backup/threejs-before-playcanvas-2026-12-17

## Player model uploads and rigging

Upload an unrigged generic humanoid source model to `assets/players/source/` and push the branch. GitHub Actions runs Blender to normalize it, generate an FC Standard Humanoid armature, assign automatic skin weights, export a skinned GLB and register it in `public/assets/players/manifest.json`. Goalkeepers are detected from filenames beginning with `gk-` or `goalkeeper-`.

The PlayCanvas runtime loads registered GLBs, attaches the model to the match player state and drives its joints through standard locomotion/action poses. Supplied animation clips are loaded and can be mapped through the manifest; unanimated models use the procedural joint driver. Prefer in-place locomotion clips because gameplay owns player translation and rotation.

See [the rigging guide](tools/rigging/README.md) and [the upload folder instructions](assets/players/source/README.md). Inspect automatic weights in Blender before using a new character across the whole squad.

## Engine and Editor

This is a code-first PlayCanvas Engine project. It uses the PlayCanvas Engine that powers Editor projects, but it is not automatically synchronized with the separate hosted PlayCanvas Editor project. Scripts and assets can be imported into the Editor when visual editing is useful.

## Next development stages

1. Expand the player library with inspected/licensed models, clean skin weights and authored in-place football locomotion, tackling, shooting, goalkeeper and celebration clips.
2. Build player collision, physical challenges, foot/ball contact, shot variation, headers, goalkeeper saves and more complete match rules.
3. Add verified historical squads, player attributes, club kits and season-accurate team data for the selected years.
4. Implement complete league seasons, cup fixtures, group stages, knockout brackets and tournament progression.
5. Expand Ultimate Team with squad chemistry, formations, positions, objectives, rewards, auctions, online accounts and server-backed market transactions.
6. Add career mode, manager progression, online multiplayer, replays, audio presentation and stadium upgrades.
7. Add Chromebook graphics tiers that adjust scene detail, animation frequency and rendering quality as well as pixel ratio.
