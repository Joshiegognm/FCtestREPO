# Processed player models

This directory contains the skinned GLB files produced by the automated GitHub Actions rigging workflow.

Do not upload raw OBJ/FBX files here. Put raw source models in `assets/players/source/`. The workflow writes processed `.glb` files here and registers them in `manifest.json`.

Each manifest entry has:
- `id`: unique model identifier.
- `file`: GLB filename in this directory.
- `role`: `outfield` or `goalkeeper`.
- `heightM`: intended in-game height in metres (normally 1.94).
- `animations` (optional): maps game actions to exact clip names, e.g. `{"jog":"Jog_InPlace","sprint":"Sprint_InPlace"}`.

If an auto-rigged source has no clips, the game uses the standard rig's procedural locomotion and action poses. Already-rigged GLBs can be uploaded directly to this directory and registered manually.
