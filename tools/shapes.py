"""Model the career poses the brain morphs into, in Blender.

Run headless (after tools/brain.py has written brain-points.bin):
    blender -b --python tools/shapes.py -- <assets_dir> [--render <png_dir>]

Writes <assets_dir>/shapes.bin: uint32 shapeCount, uint32 pointCount, then
shapeCount blocks of pointCount int16 triples * 8000, in three.js axes.
Point i of every pose corresponds to point i of brain-points.bin: both sides
are ranked along a Morton (z-order) curve, so neighbours stay neighbours and
the morph flows instead of scrambling.

Poses, oldest role first:
    1 Associate (2022–24): a figure climbing a staircase
    2 Consultant (2024–25): a figure building a block wall, hammer raised,
      with a star above it (the CSSC Star award)
    3 Senior (2025–26): the figure on the finished structure, planting a flag

Everything is built directly in three.js axes: x right, y up, z toward the viewer.
"""
import math
import os
import random
import struct
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ASSETS = os.path.abspath(ARGS[0] if ARGS else "assets")
RENDER_DIR = ARGS[ARGS.index("--render") + 1] if "--render" in ARGS else None
SEED = 11
FIT_HEIGHT, FIT_WIDTH = 4.6, 5.4  # every pose is scaled to fit this box, centred


def V(x, y, z):
    return Vector((x, y, z))


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def segment(p, q, r, weight=3.0):
    """A rounded limb from joint p to joint q."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1)
    ob = bpy.context.active_object
    d = q - p
    ob.location = (p + q) / 2
    ob.scale = (r, r, d.length / 2 + r * 0.55)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
    ob["weight"] = weight
    return ob


def ball(c, r, weight=3.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=r, location=c)
    ob = bpy.context.active_object
    ob["weight"] = weight
    return ob


def box(c, size, weight=1.0, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    ob = bpy.context.active_object
    ob.scale = size
    if rot is not None:
        ob.rotation_euler = rot
    ob["weight"] = weight
    return ob


def star(c, r, depth=0.16, weight=2.5):
    verts, faces = [], []
    for side in (-1, 1):
        verts.append(V(c.x, c.y, c.z + side * depth / 2))
        for i in range(10):
            a = math.pi / 2 + i * math.pi / 5
            rr = r if i % 2 == 0 else r * 0.45
            verts.append(V(c.x + math.cos(a) * rr, c.y + math.sin(a) * rr, c.z + side * depth / 2))
    for s in (0, 11):
        for i in range(10):
            faces.append((s, s + 1 + i, s + 1 + (i + 1) % 10))
    for i in range(10):
        j = (i + 1) % 10
        faces.append((1 + i, 1 + j, 12 + j, 12 + i))
    me = bpy.data.meshes.new("Star")
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ob = bpy.data.objects.new("Star", me)
    bpy.context.collection.objects.link(ob)
    ob["weight"] = weight
    return ob


def figure(j):
    """A glowing person from a dict of joints."""
    segment(j["pelvis"], j["chest"], 0.36)
    segment(j["chest"], j["neck"], 0.12)
    ball(j["head"], 0.3)
    for s in ("L", "R"):
        segment(j["shoulder" + s], j["elbow" + s], 0.14)
        segment(j["elbow" + s], j["hand" + s], 0.12)
        ball(j["hand" + s], 0.11)
        segment(j["hip" + s], j["knee" + s], 0.19)
        segment(j["knee" + s], j["ankle" + s], 0.15)
        segment(j["ankle" + s], j["toe" + s], 0.1)
    segment(j["shoulderL"], j["shoulderR"], 0.13)


def pose_climb():
    """Associate: climbing the stairs, walking toward +x, seen from the side."""
    for i in range(5):  # stairs rising to the right
        top = -2.3 + 0.45 * (i + 1)
        box(V(-2.15 + 0.9 * i, (top - 2.3) / 2, 0), (0.9, top + 2.3, 1.0), weight=0.55)
    j = {
        "pelvis": V(-0.75, 0.25, 0), "chest": V(-0.55, 1.2, 0), "neck": V(-0.47, 1.55, 0), "head": V(-0.4, 1.9, 0),
        "shoulderL": V(-0.55, 1.35, 0.4), "elbowL": V(-0.2, 0.95, 0.45), "handL": V(0.12, 0.72, 0.42),
        "shoulderR": V(-0.55, 1.35, -0.4), "elbowR": V(-0.9, 0.95, -0.45), "handR": V(-1.1, 0.6, -0.42),
        "hipL": V(-0.72, 0.2, 0.2), "kneeL": V(-0.15, -0.3, 0.22), "ankleL": V(-0.3, -1.12, 0.2), "toeL": V(0.0, -1.22, 0.2),
        "hipR": V(-0.78, 0.2, -0.2), "kneeR": V(-0.75, -0.75, -0.22), "ankleR": V(-1.3, -1.55, -0.2), "toeR": V(-1.0, -1.62, -0.2),
    }
    figure(j)


def pose_build():
    """Consultant: building a wall, hammer raised, the CSSC Star above."""
    # A wall facing the viewer, the top row still going up.
    rows = [(-2.3, 3), (-1.6, 3), (-0.9, 2), (-0.2, 1)]
    for y0, n in rows:
        for k in range(n):
            box(V(1.0 + k * 0.72, y0 + 0.35, 0), (0.7, 0.68, 0.7), weight=0.8)
    j = {
        "pelvis": V(-0.3, -0.2, 0), "chest": V(-0.15, 0.75, 0), "neck": V(-0.1, 1.1, 0), "head": V(-0.06, 1.45, 0),
        "shoulderL": V(-0.12, 0.95, 0.42), "elbowL": V(0.35, 0.55, 0.55), "handL": V(0.85, 0.62, 0.42),
        "shoulderR": V(-0.12, 0.95, -0.42), "elbowR": V(0.0, 1.6, -0.5), "handR": V(0.4, 2.0, -0.45),
        "hipL": V(-0.3, -0.3, 0.2), "kneeL": V(-0.25, -1.25, 0.28), "ankleL": V(-0.4, -2.15, 0.32), "toeL": V(-0.1, -2.25, 0.32),
        "hipR": V(-0.3, -0.3, -0.2), "kneeR": V(-0.45, -1.25, -0.25), "ankleR": V(-0.6, -2.15, -0.3), "toeR": V(-0.3, -2.25, -0.3),
    }
    figure(j)
    segment(V(0.32, 1.9, -0.45), V(0.75, 2.45, -0.45), 0.05, weight=2.0)  # hammer handle
    box(V(0.8, 2.52, -0.45), (0.22, 0.22, 0.5), weight=2.0, rot=(0, 0, -0.65))  # hammer head
    star(V(0.6, 3.2, 0), 0.6)


def pose_flag():
    """Senior: on top of the finished structure, planting a flag."""
    for r, n in enumerate((4, 3, 2)):
        for k in range(n):
            x = (k - (n - 1) / 2) * 0.75
            box(V(x, -2.3 + 0.375 + r * 0.75, 0), (0.72, 0.72, 0.72))
    g = -2.3 + 3 * 0.75  # top of the pile
    j = {
        "pelvis": V(0, g + 2.0, 0), "chest": V(0, g + 2.95, 0), "neck": V(0, g + 3.3, 0), "head": V(0, g + 3.65, 0),
        "shoulderL": V(0.42, g + 3.15, 0), "elbowL": V(0.95, g + 2.75, 0.1), "handL": V(1.3, g + 2.4, 0.15),
        "shoulderR": V(-0.42, g + 3.15, 0), "elbowR": V(-0.75, g + 3.75, 0), "handR": V(-0.85, g + 4.3, 0),
        "hipL": V(0.2, g + 1.9, 0), "kneeL": V(0.28, g + 0.95, 0.05), "ankleL": V(0.32, g + 0.12, 0), "toeL": V(0.32, g + 0.04, 0.3),
        "hipR": V(-0.2, g + 1.9, 0), "kneeR": V(-0.28, g + 0.95, 0.05), "ankleR": V(-0.32, g + 0.12, 0), "toeR": V(-0.32, g + 0.04, 0.3),
    }
    figure(j)
    segment(V(-0.85, g + 3.6, 0), V(-0.85, g + 5.4, 0), 0.05, weight=2.0)  # pole
    box(V(-0.35, g + 5.1, 0), (1.0, 0.6, 0.05), weight=1.5)  # flag


def sample_scene(count, rng):
    bpy.context.view_layer.update()
    tris, weights = [], []
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        me = ob.data
        me.calc_loop_triangles()
        vs = [ob.matrix_world @ v.co for v in me.vertices]
        w = ob.get("weight", 1.0)
        for t in me.loop_triangles:
            a, b, c = (vs[i] for i in t.vertices)
            tris.append((a, b, c))
            weights.append((b - a).cross(c - a).length / 2 * w)
    pts = []
    for k in rng.choices(range(len(tris)), weights=weights, k=count):
        a, b, c = tris[k]
        r1, r2 = rng.random(), rng.random()
        if r1 + r2 > 1:
            r1, r2 = 1 - r1, 1 - r2
        pts.append(a + (b - a) * r1 + (c - a) * r2)
    # Fit every pose to the same box, centred, so the camera frames them alike.
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    s = min(FIT_HEIGHT / (hi[1] - lo[1]), FIT_WIDTH / max(hi[0] - lo[0], hi[2] - lo[2]))
    mid = [(lo[i] + hi[i]) / 2 for i in range(3)]
    return [V(*((p[i] - mid[i]) * s for i in range(3))) for p in pts]


def morton_rank(pts):
    """Index order of pts along a z-order curve over their own bounding box."""
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]

    def key(p):
        q = [min(1023, int((p[i] - lo[i]) / ((hi[i] - lo[i]) or 1) * 1023)) for i in range(3)]
        k = 0
        for bit in range(10):
            for i in range(3):
                k |= ((q[i] >> bit) & 1) << (bit * 3 + i)
        return k

    return sorted(range(len(pts)), key=lambda i: key(pts[i]))


def render(path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = 600
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.025, 0.04, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 3
    scene.world = world
    # A Blender camera with no rotation looks down -z with +y up: the site's front view.
    bpy.ops.object.camera_add(location=(0, 0.3, 16), rotation=(0, 0, 0))
    cam = bpy.context.active_object
    scene.camera = cam
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    with open(os.path.join(ASSETS, "brain-points.bin"), "rb") as f:
        raw = f.read()
    n = len(raw) // 6
    brain = [V(*(c / 8000 for c in struct.unpack_from("<3h", raw, i * 6))) for i in range(n)]
    brain_rank = morton_rank(brain)  # brain_rank[r] = brain point index at rank r

    shapes = []
    for k, build in enumerate((pose_climb, pose_build, pose_flag), 1):
        clear()
        build()
        if RENDER_DIR:
            os.makedirs(RENDER_DIR, exist_ok=True)
            render(os.path.join(RENDER_DIR, f"pose-{k}.png"))
            clear()
            build()
        pts = sample_scene(n, random.Random(SEED + k))
        rank = morton_rank(pts)
        ordered = [None] * n
        for r in range(n):  # brain point at rank r takes this pose's point at rank r
            ordered[brain_rank[r]] = pts[rank[r]]
        shapes.append(ordered)

    with open(os.path.join(ASSETS, "shapes.bin"), "wb") as f:
        f.write(struct.pack("<II", len(shapes), n))
        for pts in shapes:
            for p in pts:
                f.write(struct.pack("<3h", *(round(c * 8000) for c in p)))
    print(f"shapes: wrote {len(shapes)} poses x {n} points to {ASSETS}")


main()
