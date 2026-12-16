"""Run in a separate Blender process with --background --factory-startup."""
from pathlib import Path
import math
import bpy
import bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector

folder = Path(__file__).parent / "out"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for engine in ["manifold", "occt"]:
    for angle in [0, 90]:
        for part in ["body", "insert"]:
            file = folder / f"{engine}-{angle}-{part}.stl"
            bpy.ops.wm.stl_import(filepath=str(file), use_mesh_validate=False)
            ob = bpy.context.object
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            assert all(e.is_manifold and e.is_contiguous for e in bm.edges), file
            assert bm.calc_volume(signed=True) > 0
            bm.faces.ensure_lookup_table()
            tree = BVHTree.FromBMesh(bm)
            pairs = [(i,j) for i,j in tree.overlap(tree) if i < j and
                     set(bm.faces[i].verts).isdisjoint(bm.faces[j].verts)]
            print(file.name, tuple(round(v,3) for v in ob.dimensions), "nonadjacent overlaps", len(pairs))
            assert not pairs
            bm.free()
            if engine == "occt":
                bpy.data.objects.remove(ob, do_unlink=True)
                continue
            ob.color = (1, .185, .035, 1) if part == "body" else (.015, .09, .12, 1)
            ob.location.x = -122 if angle == 0 else 122
            ob.rotation_euler.z = math.radians(26)

bpy.ops.object.camera_add(location=(0,-500,395))
cam = scene.camera = bpy.context.object
cam.rotation_euler = (Vector((0,0,45))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 485
cam.data.clip_end = 2000
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 1600
scene.render.resolution_y = 660
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
style = scene.display.shading
style.color_type = 'OBJECT'
style.show_cavity = True
style.cavity_type = 'BOTH'
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(folder / 'comparison.png')
bpy.ops.render.render(write_still=True)
