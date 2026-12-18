#!/usr/bin/env python3
"""Validate the player manifest and basic GLB/skinning structure using stdlib only."""

import json
import struct
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
ASSET_DIR = ROOT / "public" / "assets" / "players"
MANIFEST_PATH = ASSET_DIR / "manifest.json"


def fail(message):
    raise SystemExit("PLAYER ASSET VALIDATION FAILED: " + message)


def read_glb(path):
    data = path.read_bytes()
    if len(data) < 20:
        fail(f"{path.name} is too small to be a GLB.")
    magic, version, total_length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        fail(f"{path.name} does not have the GLB magic header.")
    if version != 2:
        fail(f"{path.name} is GLB version {version}; expected glTF 2.")
    if total_length != len(data):
        fail(f"{path.name} declares {total_length} bytes but contains {len(data)}.")
    json_length, json_type = struct.unpack_from("<I4s", data, 12)
    if json_type != b"JSON" or 20 + json_length > len(data):
        fail(f"{path.name} has no valid first JSON chunk.")
    try:
        return json.loads(data[20:20 + json_length].decode("utf-8").rstrip(" \t\r\n\0"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        fail(f"{path.name} has invalid glTF JSON: {exc}")


def main():
    if not MANIFEST_PATH.is_file():
        fail("public/assets/players/manifest.json is missing.")
    try:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail("manifest JSON is invalid: " + str(exc))

    if manifest.get("version") != 1:
        fail("manifest version must be 1.")
    models = manifest.get("models")
    if not isinstance(models, list):
        fail("manifest 'models' must be an array.")

    seen = set()
    for item in models:
        if not isinstance(item, dict):
            fail("every model entry must be an object.")
        model_id = item.get("id")
        filename = item.get("file")
        role = item.get("role")
        height = item.get("heightM", 1.84)
        if not isinstance(model_id, str) or not model_id:
            fail("every model needs a non-empty id.")
        if model_id in seen:
            fail("duplicate model id: " + model_id)
        seen.add(model_id)
        if role not in ("outfield", "goalkeeper"):
            fail(model_id + " must have role 'outfield' or 'goalkeeper'.")
        if not isinstance(height, (int, float)) or not 1.4 <= height <= 2.2:
            fail(model_id + " heightM must be between 1.4 and 2.2.")
        if not isinstance(filename, str) or not filename.lower().endswith(".glb"):
            fail(model_id + " file must be a .glb filename.")
        candidate = (ASSET_DIR / filename).resolve()
        if candidate.parent != ASSET_DIR.resolve():
            fail(model_id + " file must stay inside public/assets/players/.")
        if not candidate.is_file():
            fail(model_id + " references missing file: " + filename)

        gltf = read_glb(candidate)
        if not gltf.get("meshes"):
            fail(filename + " contains no meshes.")
        skins = gltf.get("skins")
        if not skins:
            fail(filename + " has no skin/armature; run the auto-rig workflow.")
        joint_count = max((len(skin.get("joints", [])) for skin in skins), default=0)
        if joint_count < 15:
            fail(filename + f" has only {joint_count} skin joints; expected a humanoid rig.")
        if not gltf.get("nodes"):
            fail(filename + " contains no nodes.")
        animations = gltf.get("animations", [])
        print(f"OK  {model_id}: {joint_count} joints, {len(animations)} animation clip(s)")

    if not models:
        print("No player models registered yet. Upload one to assets/players/source/ to start the workflow.")
    else:
        print(f"Validated {len(models)} registered player model(s).")


if __name__ == "__main__":
    main()
