# Player model rigging pipeline

This repository now supports generic humanoid player meshes as real skinned GLB characters.

## Upload workflow

1. Add a neutral-pose humanoid model to `assets/players/source/`.
2. Give it a descriptive filename. Start goalkeeper files with `gk-` or `goalkeeper-`; use any other prefix for outfielders.
3. Commit and push the source file to your development branch.
4. GitHub Actions runs Blender headlessly, normalizes the character, creates the FC Standard Humanoid armature, creates automatic skin weights, exports a GLB and updates `public/assets/players/manifest.json`.
5. Once the action succeeds, run the game. The PlayCanvas runtime loads the registered model and attaches it to the appropriate player entities.

The workflow is in `.github/workflows/player-assets.yml`.

## Local rigging (optional)

Install Blender 3.6 or newer. From the repository root, run:

```bash
blender --background --python tools/rigging/auto_rig_humanoid.py -- \
  --input assets/players/source/outfield-generic-01.fbx \
  --output public/assets/players/outfield-generic-01.glb \
  --name outfield-generic-01 \
  --height 1.94
```

Register it in the runtime manifest:

```bash
python3 tools/rigging/register_player.py \
  --id outfield-generic-01 \
  --role outfield
python3 tools/rigging/validate_player_assets.py
```

For a goalkeeper, use `--role goalkeeper`.

## FC Standard Humanoid bones

The generated armature uses these canonical names:

- `Root`, `Hips`, `Spine`, `Spine1`, `Chest`, `Neck`, `Head`
- `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`
- `RightShoulder`, `RightArm`, `RightForeArm`, `RightHand`
- `LeftUpLeg`, `LeftLeg`, `LeftFoot`, `LeftToeBase`
- `RightUpLeg`, `RightLeg`, `RightFoot`, `RightToeBase`

The runtime also recognizes common Mixamo-style bone names.

## Animations

The game can use clips included in the source GLB/FBX. It also maps common clip-name variants automatically. To be explicit, add an `animations` object to the relevant manifest entry. Supported game action keys are:

`idle`, `walk`, `jog`, `sprint`, `kick`, `tackle`, `dive`, `celebrate`, `stumble`, `shield`, and `lineup`.

Prefer **in-place** locomotion clips. The match engine owns translation, acceleration, rotation, ball control and collisions; root-motion clips can make a character slide or move twice.

An unrigged source model without clips is still usable: the runtime drives the generated standard humanoid joints procedurally. For an already-rigged character with authored clips, upload the skinned GLB directly to `public/assets/players/`, register it with `register_player.py`, and add its exact clip names to the manifest. Authored animation clips take priority where a matching action exists.

## Important limitations

Automatic rigging is geometric and heuristic. It cannot reliably infer anatomy from every arbitrary mesh. Start with a clean, single humanoid in A/T-pose, then inspect the weights and fix them in Blender where necessary. The script creates a standard skeleton and skin weights; it does not create photorealistic animation, detailed facial rigging, cloth simulation or motion capture.
