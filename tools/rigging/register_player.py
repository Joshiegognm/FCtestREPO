#!/usr/bin/env python3
"""Register a processed player GLB in the runtime manifest."""

import argparse
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = ROOT / "public" / "assets" / "players"
MANIFEST = OUTPUT_DIR / "manifest.json"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--id", required=True)
    parser.add_argument("--role", choices=("outfield", "goalkeeper"), required=True)
    parser.add_argument("--height", type=float, default=1.94)
    args = parser.parse_args()

    model_id = re.sub(r"[^a-z0-9-]+", "-", args.id.lower()).strip("-")
    if not model_id:
        raise SystemExit("Model id must contain letters or numbers.")
    if not 1.4 <= args.height <= 2.2:
        raise SystemExit("Height must be between 1.4 m and 2.2 m.")

    glb_file = OUTPUT_DIR / (model_id + ".glb")
    if not glb_file.is_file():
        raise SystemExit("Processed GLB not found: " + str(glb_file))

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    if MANIFEST.is_file():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    else:
        manifest = {"version": 1, "standardHeightM": 1.84, "models": []}

    models = manifest.setdefault("models", [])
    entry = {
        "id": model_id,
        "file": model_id + ".glb",
        "role": args.role,
        "heightM": args.height,
    }
    existing = next((item for item in models if item.get("id") == model_id), None)
    if existing:
        existing.update(entry)
    else:
        models.append(entry)

    manifest["version"] = 1
    manifest.setdefault("standardHeightM", 1.84)
    MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("Registered " + model_id + " as " + args.role)


if __name__ == "__main__":
    main()
