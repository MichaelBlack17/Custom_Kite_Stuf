"""Run from web with Blender in background mode after node test/recesses.mjs --all --save."""
from pathlib import Path
from math import degrees, radians

import bpy
import bmesh
from mathutils.bvhtree import BVHTree


def check(path):
    bpy.ops.wm.stl_import(filepath=str(path.resolve()), use_mesh_validate=False)
    obj = bpy.context.object
    data = obj.data
    mesh = bmesh.new()
    try:
        mesh.from_mesh(data)
        mesh.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(mesh)
        intersections = sum(
            1 for i, j in tree.overlap(tree)
            if i < j and set(mesh.faces[i].verts).isdisjoint(mesh.faces[j].verts)
        )
        volume = mesh.calc_volume(signed=True)
        invalid = sum(not edge.is_contiguous for edge in mesh.edges)
        degenerate = sum(face.calc_area() < 1e-10 for face in mesh.faces)
        if volume <= 0 or invalid or degenerate or intersections:
            raise ValueError(f"{path}: {volume=} {invalid=} {degenerate=} {intersections=}")
        if path.name.endswith("_body.stl"):
            # Flag convex knife edges on the frame, excluding sub-0.12 mm fragments.
            for edge in mesh.edges:
                if edge.calc_length() > 0.12:
                    angle = edge.calc_face_angle_signed()
                    if angle > radians(155):
                        raise ValueError(f"{path}: {180-degrees(angle):.3f}° at {edge.verts[0].co}")
    finally:
        mesh.free()
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(data)


if not bpy.app.background:
    raise RuntimeError("Run in a separate Blender background process")
files = sorted(Path("test-output/audit").glob("*.stl"))
if not files:
    raise RuntimeError("No exported parts in test-output/audit")
for file in files:
    check(file)
print(f"Verified {len(files)} STL files", flush=True)
