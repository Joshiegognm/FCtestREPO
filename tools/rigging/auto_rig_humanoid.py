#!/usr/bin/env python3
"""Create an FC Standard Humanoid armature and export a normalized skinned GLB.

Run with:
  blender --background --python tools/rigging/auto_rig_humanoid.py -- \
    --input source.fbx --output public/assets/players/player.glb --height 1.84
"""

import argparse
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector


BONE_NAMES = (
    "Root", "Hips", "Spine", "Spine1", "Chest", "Neck", "Head",
    "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
    "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
    "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
)


def arguments():
    raw = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--name", default="FC_Player")
    parser.add_argument("--height", type=float, default=1.94)
    args = parser.parse_args(raw)
    if args.height < 1.4 or args.height > 2.2:
        parser.error("--height must be between 1.4 m and 2.2 m")
    return args


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for datablock in list(datablocks):
            if datablock.users == 0:
                datablocks.remove(datablock)


def import_mesh(path):
    extension = Path(path).suffix.lower()
    if extension in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif extension == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    elif extension == ".obj":
        if hasattr(bpy.ops.wm, "obj_import"):
            bpy.ops.wm.obj_import(filepath=path)
        else:
            bpy.ops.import_scene.obj(filepath=path)
    else:
        raise RuntimeError("Unsupported input. Use GLB, GLTF, FBX or OBJ.")

    armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    if armatures:
        raise RuntimeError(
            "This source already contains an armature. Do not run the auto-rigger on it. "
            "Upload the already-rigged GLB directly to public/assets/players/, run "
            "register_player.py, and add any clip-name mappings to manifest.json."
        )
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError("The uploaded file contains no mesh objects.")
    return meshes


def apply_mesh_transforms(meshes):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def mesh_bounds(meshes):
    points = []
    for obj in meshes:
        for corner in obj.bound_box:
            points.append(obj.matrix_world @ Vector(corner))
    if not points:
        raise RuntimeError("Unable to calculate the model bounds.")
    min_v = Vector((
        min(v.x for v in points),
        min(v.y for v in points),
        min(v.z for v in points),
    ))
    max_v = Vector((
        max(v.x for v in points),
        max(v.y for v in points),
        max(v.z for v in points),
    ))
    return min_v, max_v


def normalize_meshes(meshes, min_v, max_v, target_height):
    source_height = max_v.z - min_v.z
    if source_height < 0.25:
        raise RuntimeError("The model is too flat. Check that it is upright with Z as its up axis.")
    factor = target_height / source_height
    center_x = (min_v.x + max_v.x) * 0.5
    center_y = (min_v.y + max_v.y) * 0.5
    offset = Vector((center_x, center_y, min_v.z))

    for obj in meshes:
        for vertex in obj.data.vertices:
            vertex.co = (vertex.co - offset) * factor
        obj.data.update()

    width = (max_v.x - min_v.x) * factor
    depth = (max_v.y - min_v.y) * factor
    return target_height, max(width, 0.35), max(depth, 0.2)


def create_bone(armature, name, head, tail, parent=None, deform=True):
    bone = armature.edit_bones.new(name)
    bone.head = Vector(head)
    bone.tail = Vector(tail)
    bone.use_deform = deform
    if parent:
        bone.parent = parent
        bone.use_connect = False
    return bone


def build_armature(name, height, width):
    data = bpy.data.armatures.new(name + "_Armature")
    rig = bpy.data.objects.new(name + "_Armature", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    h = height
    half_shoulder = max(0.17, min(0.27, width * 0.19))
    upper_arm = max(0.18, min(0.27, width * 0.20))
    forearm = max(0.16, min(0.23, width * 0.17))
    hip_width = max(0.07, min(0.12, width * 0.085))

    root = create_bone(data, "Root", (0, 0, 0.02), (0, 0, 0.13), deform=False)
    hips = create_bone(data, "Hips", (0, 0, h * 0.47), (0, 0, h * 0.56), root)
    spine = create_bone(data, "Spine", (0, 0, h * 0.54), (0, 0, h * 0.65), hips)
    spine1 = create_bone(data, "Spine1", (0, 0, h * 0.64), (0, 0, h * 0.74), spine)
    chest = create_bone(data, "Chest", (0, 0, h * 0.73), (0, 0, h * 0.82), spine1)
    neck = create_bone(data, "Neck", (0, 0, h * 0.81), (0, 0, h * 0.89), chest)
    create_bone(data, "Head", (0, 0, h * 0.88), (0, 0, h * 0.98), neck)

    for side, label in ((1, "Left"), (-1, "Right")):
        shoulder = create_bone(
            data, label + "Shoulder",
            (side * 0.055, 0, h * 0.80),
            (side * half_shoulder, 0, h * 0.80),
            chest,
        )
        elbow_x = side * (half_shoulder + upper_arm)
        wrist_x = side * (half_shoulder + upper_arm + forearm)
        upper = create_bone(
            data, label + "Arm",
            (side * half_shoulder, 0, h * 0.80),
            (elbow_x, 0, h * 0.76),
            shoulder,
        )
        lower = create_bone(
            data, label + "ForeArm",
            (elbow_x, 0, h * 0.76),
            (wrist_x, 0, h * 0.73),
            upper,
        )
        create_bone(
            data, label + "Hand",
            (wrist_x, 0, h * 0.73),
            (wrist_x + side * 0.09, -0.025, h * 0.72),
            lower,
        )

        hip_x = side * hip_width
        knee_x = side * hip_width * 1.12
        ankle_x = side * hip_width * 1.08
        upper_leg = create_bone(
            data, label + "UpLeg",
            (hip_x, 0, h * 0.51),
            (knee_x, 0, h * 0.27),
            hips,
        )
        lower_leg = create_bone(
            data, label + "Leg",
            (knee_x, 0, h * 0.27),
            (ankle_x, 0, h * 0.055),
            upper_leg,
        )
        foot = create_bone(
            data, label + "Foot",
            (ankle_x, 0, h * 0.055),
            (ankle_x, -0.12, h * 0.035),
            lower_leg,
        )
        create_bone(
            data, label + "ToeBase",
            (ankle_x, -0.105, h * 0.035),
            (ankle_x, -0.20, h * 0.03),
            foot,
        )

    bpy.ops.object.mode_set(mode="OBJECT")
    rig.show_in_front = True
    rig.data.display_type = "STICK"
    return rig


def bind_automatic_weights(meshes, rig):
    bpy.ops.object.select_all(action="DESELECT")
    for mesh in meshes:
        mesh.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    try:
        result = bpy.ops.object.parent_set(type="ARMATURE_AUTO", xmirror=True)
    except RuntimeError as exc:
        raise RuntimeError(
            "Blender could not calculate automatic skin weights. Clean the mesh, "
            "remove loose geometry, make the arms/legs separable in the neutral pose, "
            "and try again. Original Blender error: " + str(exc)
        )
    if "FINISHED" not in result:
        raise RuntimeError("Automatic weight generation did not finish.")
    for mesh in meshes:
        if not any(mod.type == "ARMATURE" for mod in mesh.modifiers):
            raise RuntimeError("A mesh did not receive an Armature modifier.")


def export_glb(output_path, name, meshes, rig, height):
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    rig["fc_player_model"] = True
    rig["fc_model_name"] = name
    rig["fc_height_m"] = height
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_skins=True,
        export_animations=True,
        export_yup=True,
    )


def main():
    args = arguments()
    source = os.path.abspath(args.input)
    output = os.path.abspath(args.output)
    if not os.path.isfile(source):
        raise RuntimeError("Source model not found: " + source)
    if os.path.abspath(source) == output:
        raise RuntimeError("Input and output paths must be different.")

    clear_scene()
    meshes = import_mesh(source)
    apply_mesh_transforms(meshes)
    min_v, max_v = mesh_bounds(meshes)
    height, width, depth = normalize_meshes(meshes, min_v, max_v, args.height)
    rig = build_armature(args.name, height, width)
    bind_automatic_weights(meshes, rig)
    export_glb(output, args.name, meshes, rig, height)
    print("FC_PLAYER_RIG_SUCCESS=" + output)
    print("FC_PLAYER_HEIGHT_M=%.3f" % height)
    print("FC_PLAYER_BONES=" + ",".join(BONE_NAMES))
    print("FC_PLAYER_SOURCE_DEPTH_M=%.3f" % depth)


if __name__ == "__main__":
    main()
