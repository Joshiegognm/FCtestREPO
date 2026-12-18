# Upload source player models here

Put **one humanoid source model per file** in this folder, then commit and push it to your working branch.

Supported **unrigged mesh** source formats:
- `.glb` / `.gltf`
- `.fbx`
- `.obj`

Do not put an already-rigged model in this folder. Upload existing skinned GLBs directly to `public/assets/players/`, then register them with `python3 tools/rigging/register_player.py --id MODEL_ID --role outfield`.

The GitHub Actions workflow will:
1. Import the source mesh with Blender.
2. Normalize it to a 1.84 m standing height and a ground-level origin.
3. Add the FC Standard Humanoid armature (hips, spine, chest, neck, head, arms, hands, legs, feet and toes).
4. Generate automatic skin weights.
5. Export a skinned GLB to `public/assets/players/`.
6. Register the model in `public/assets/players/manifest.json`.

**Model preparation requirements**

- Use a single human character in a neutral A-pose or T-pose.
- The character must be upright, with its feet at the bottom and its face pointing toward Blender's front direction (-Y).
- Keep the arms separated from the torso and legs; do not upload a seated, crouched or heavily bent pose.
- Apply a clean humanoid mesh. Avoid loose accessories that are not connected to the character.
- Keep source files below GitHub's 100 MB per-file limit; aim for under 25 MB.
- Do not upload copyrighted/licensed models unless you have permission to use them.

Models whose names start with `gk-` or `goalkeeper-` are registered as goalkeepers. Other names are registered as outfield players. Example: `gk-generic-01.fbx`, `outfield-generic-01.glb`.

The automatic rig is a starting rig, not a replacement for checking deformation. Inspect shoulders, elbows, hips, knees and ankles in Blender before using the model widely. Automatic weights can need manual cleanup on complex clothing, skirts, overlapping limbs, non-manifold geometry or disconnected parts.

The runtime can animate the standard rig procedurally even when the source has no animation clips. When clips are included in the source GLB/FBX, the game also loads them and can map them through the manifest.

See `tools/rigging/README.md` for the full workflow.
