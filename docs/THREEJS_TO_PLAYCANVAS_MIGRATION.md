# Three.js to PlayCanvas migration plan

## Direction

Keep **PlayCanvas as the target match renderer** and keep the Three.js build on
`main` as the stable reference until parity is demonstrated. Do not try to run
both renderers in one match or merge the two rendering scenes wholesale.

The project already has the right starting boundary: shared football rules and
data in `src/engine/gameLogic.ts`, with renderer-specific scenes in
`src/engine/stadiumScene.ts` (Three.js) and
`src/playcanvas/PlayCanvasMatchEngine.js` (PlayCanvas).

## Porting rule

For each feature, separate it into four layers:

1. **Rules and state** — move deterministic calculations, physics, AI decisions,
   weather modifiers, card/player data and input intent into shared TypeScript
   modules under `src/engine/`. These functions must not import Three.js or
   PlayCanvas.
2. **Engine adapter** — wire the shared rules into the PlayCanvas match update
   loop. Keep input capture, transforms, animation, collision representation
   and rendering in the PlayCanvas adapter.
3. **Presentation** — recreate the visual result with PlayCanvas materials,
   entities, meshes, animation and particles. Do not copy Three.js Mesh,
   Material, InstancedMesh or renderer objects into PlayCanvas.
4. **Parity tests** — add deterministic unit tests for shared rules and a
   repeatable in-game acceptance check for controls, animation and visuals.

## Feature migration order

| Area | Shared source of truth | PlayCanvas work still required |
| --- | --- | --- |
| Ball and player movement | `gameLogic.ts` velocity, braking, aim and interception helpers | Compare full match movement against main; tune acceleration, turning, first touch, ball attachment and collisions together. |
| Weather | `MatchWeather`, `getWeatherProfile`, turf/air modifiers and `stepBallPhysics` | Match lighting, fog, pitch response and precipitation visually; use batched/instanced particles rather than one entity per flake/drop. |
| Player models | `PlayerCard` identity, appearance data and the Three.js procedural model as the visual reference | Build a PlayCanvas rig/material adapter with near/far detail levels; validate faces, hair, kits, boots and goalkeeper silhouettes in motion. |
| Goalkeepers | Shared goalkeeper target/save contest logic and goalkeeper PlayStyles | Match keeper movement, reach, footwork, rushing, deflections and save animations in live play. |
| AI and pressing | Shared tactical decision/interception helpers | Compare team shape, support runs, defensive line, pressing and selection behaviour under the same scenarios. |
| HUD and modes | Shared match state, cards, tournament and Ultimate Team data | Keep React HUD callbacks and setup flows renderer-agnostic; test every mode on PlayCanvas. |

## Merge procedure

- Treat `main` as the reference branch and `playcanvas-feature-parity` as the
  integration branch during the transition.
- Compare changes with `git diff main...playcanvas-feature-parity` and port
  only gameplay/data/UI changes that are independent of renderer objects.
- For each feature, port pure rules first, then PlayCanvas wiring, then visuals;
  add tests before moving to the next feature.
- Never copy `stadiumScene.ts` into the PlayCanvas renderer or mix WebGL
  contexts. Translate its behaviour and appearance using PlayCanvas APIs.
- Keep the PlayCanvas performance checks in the same pull request as each
  feature. Do not merge the renderer branch into `main` until the acceptance
  checklist below passes.

## Acceptance checklist

- [ ] Keyboard, mouse movement/aim, sprint, passing, shooting, skill moves,
      switching and MMB pressing behave consistently with the reference.
- [ ] Ball movement, first touch, tackles, goalkeeper behaviour, collisions and
      match timing are validated in a live match.
- [ ] Sunny, rain and snow each have the correct lighting, pitch response,
      visible effects and saved settings.
- [ ] Player appearance and locomotion remain readable at broadcast and close
      camera distances, including goalkeeper-specific animations.
- [ ] Kickoff, tournament, Ultimate Team, walkout, pause and game-over flows
      work without switching renderers or losing saved data.
- [ ] Automated tests, TypeScript checks and production build pass.
- [ ] Chromebook play test has no persistent severe frame drops or input lag.

## Performance principles

- Prefer a capped/adaptive render pixel ratio on integrated GPUs.
- Avoid per-frame allocations and destroy/recreate cycles for effects.
- Keep precipitation counts modest until a single batched particle renderer is
  implemented.
- Use contact shadows and lightweight lighting before enabling expensive
  scene-wide shadow maps.
- Add model LOD and static batching after profiling identifies those draw calls
  as the next bottleneck; do not trade away match responsiveness speculatively.
