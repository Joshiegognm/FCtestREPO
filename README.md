# FC Stadium Lab

A browser-first 3D football environment prototype built with the **PlayCanvas Engine** and Vite. The procedural stadium is generated in code, so the first scene does not depend on hand-placing hundreds of objects in an editor.

## Current prototype

- Procedurally generated football pitch, mowing stripes, markings, penalty areas and goals.
- Four stepped stadium stands, roof structures, scoreboard, LED advertising boards and floodlight towers.
- 22 lightweight player placeholders and a match ball.
- Orbit, zoom, broadcast, aerial and touchline camera views.
- Day/night lighting toggle and pause control.
- Low, balanced and high pixel-ratio presets for Chromebook-friendly testing.
- WebGPU-first graphics-device setup with WebGL 2 fallback.

## Run on ChromeOS / Linux

Open the repository in GitHub Codespaces or in the Chromebook Linux environment.

\`\`\`bash
bun install
bun run dev
\`\`\`

Open the Vite address printed in the terminal (the dev server uses port 3000). For a production build:

\`\`\`bash
bun run build
bun run preview
\`\`\`

Node.js 22+ is recommended for the current Vite toolchain. If you use npm instead of Bun, run \`npm install\`, then \`npm run dev\`.

## Controls

- Drag on the 3D canvas to orbit the camera.
- Scroll to zoom.
- Use Broadcast / Aerial / Touchline to jump to camera presets.
- Choose Low / Balanced / High to cap the device pixel ratio.
- Day / Night changes the scene lighting.
- Pause / Resume stops or restarts the procedural ball idle motion.

## Project structure

\`\`\`text
src/
  playcanvas/
    main.js                 # Engine startup, camera controls and HUD wiring
    stadium-generator.js    # Procedural pitch, goals, stands, lighting and players
    styles.css              # Responsive interface
\`\`\`

The old React/Three.js source files are retained in the repository for reference during migration, but the root \`index.html\` now boots the PlayCanvas application.

## Engine and Editor

This is a **code-first PlayCanvas Engine project**. It uses the same PlayCanvas Engine that powers Editor projects, but it is not automatically synchronized with the separate hosted PlayCanvas Editor project. Scripts can be imported into the Editor's Asset Panel when we want to work with the visual editor.

## Next milestones

1. Replace player placeholders with rigged, animated footballers.
2. Add ball physics, player control, passing, shooting and goalkeeper behavior.
3. Upgrade stadium architecture, seating/crowd detail, materials and lighting.
4. Add quality tiers that adjust scene detail as well as pixel ratio.
5. Reconnect the game's menus, teams, squads and match systems to the PlayCanvas runtime.
