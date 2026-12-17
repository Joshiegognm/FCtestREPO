# FC Stadium Lab

A browser-first playable 3D football prototype built with the PlayCanvas Engine and Vite. The stadium and player models are generated in code.

## Current playable prototype

- Procedurally generated pitch, mowing stripes, markings, penalty areas and goals.
- Four stepped stadium stands, roof structures, scoreboard, LED advertising and floodlight towers.
- 22 grouped player models, including a controllable home player.
- Keyboard movement, sprinting, passing, shooting and simple ball possession.
- Ball motion with gravity, bounce, rolling friction and pitch boundaries.
- A goalkeeper that tracks the ball and a defender that pressures the controlled player.
- Goal detection, score display, match clock, goal notification and restart.
- Gameplay, broadcast and aerial camera views.
- Day/night lighting, pause, graphics presets and touchscreen controls.
- WebGPU-first graphics device setup with WebGL 2 fallback.

## Run on ChromeOS / Linux

Run the following commands in the repository folder:

    npm install
    npm run dev

Open http://localhost:3000 in Chrome. Keep the terminal running while playing.

For a production build:

    npm run build
    npm run preview

Node.js 20.19+ is required by the current Vite 8 toolchain.

## Controls

| Input | Action |
| --- | --- |
| W / A / S / D or Arrow keys | Move |
| Shift | Sprint |
| Space | Shoot |
| F | Pass |
| C | Return to gameplay camera |
| Mouse drag | Orbit when using a free camera |
| Mouse wheel | Zoom when using a free camera |

Use the on-screen camera buttons to switch between Gameplay, Broadcast and Aerial. Graphics presets change render pixel ratio to help balance quality and performance on Chromebooks.

## Project structure

    src/playcanvas/main.js                 Engine startup, controls, match clock and gameplay
    src/playcanvas/stadium-generator.js    Procedural stadium and player models
    src/playcanvas/styles.css              Responsive HUD and touch controls

The old React/Three.js source files are retained for reference during migration. The root index.html now boots the PlayCanvas application.

## Engine and Editor

This is a code-first PlayCanvas Engine project. It uses the PlayCanvas Engine that powers Editor projects, but it is not automatically synchronized with the separate hosted PlayCanvas Editor project. Scripts and assets can be imported into the Editor when visual editing is useful.

## Next milestones

1. Add rigged player models, skeletal animation, locomotion, tackles and celebrations.
2. Improve opponent AI, team movement, passing lanes and goalkeeper saves.
3. Improve ball contact, shot selection, collision response and match rules.
4. Upgrade stadium architecture, crowd detail, grass materials and lighting.
5. Reconnect team selection, squads, tournaments and original game menus.
6. Add graphics tiers that adjust scene detail as well as pixel ratio.
