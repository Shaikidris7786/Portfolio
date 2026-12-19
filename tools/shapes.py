"""Model the figures the brain morphs into, in Blender: the career poses and
the How I work agent.

Run headless (after tools/brain.py has written brain-points.bin):
    blender -b --python tools/shapes.py -- <assets_dir> [--render <png_dir>]

Writes <assets_dir>/shapes.bin: uint32 shapeCount, uint32 pointCount, then
shapeCount blocks of pointCount int16 triples * 8000, in three.js axes.
Point i of every pose corresponds to point i of brain-points.bin: both sides
are ranked along a Morton (z-order) curve, so neighbours stay neighbours and
the morph flows instead of scrambling.

Poses, newest role first (the page lists the roles that way):
    1 Senior (2025–26): the figure on the finished structure, planting a flag
    2 Consultant (2024–25): a figure building a block wall, hammer raised,
      with a star above it (the CSSC Star award)
    3 Associate (2022–24): a figure climbing a staircase
Then, appended (shape slot 5 on the page, after the snow globe at 4):
    4 How I work: a friendly robot waving at a laptop, and above it the
      little workflow it runs: person -> decision -> agent

Everything is built directly in three.js axes: x right, y up, z toward the viewer.
"""
import math
import os
import random
import struct
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ASSETS = os.path.abspath(ARGS[0] if ARGS else "assets")
RENDER_DIR = ARGS[ARGS.index("--render") + 1] if "--render" in ARGS else None
SEED = 11
FIT_HEIGHT, FIT_WIDTH = 4.6, 4.4  # every pose is scaled to fit this box, centred
EDGE_WIDTH = 0.16  # an edge-sampled prop counts as a strip this wide when sharing points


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


def box(c, size, weight=1.0, rot=None, edges=True):
    """A block. Props are drawn by their edges only, so they read as crisp
    wireframes instead of filled clouds."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    ob = bpy.context.active_object
    ob.scale = size
    if rot is not None:
        ob.rotation_euler = rot
    ob["weight"] = weight
    ob["edges"] = edges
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
    """A glowing person from a dict of joints: slim limbs held clear of the
    body, so the pose reads as a silhouette."""
    segment(j["pelvis"], j["chest"], 0.29)
    segment(j["chest"], j["neck"], 0.09)
    ball(j["head"], 0.25)
    for s in ("L", "R"):
        segment(j["shoulder" + s], j["elbow" + s], 0.1)
        segment(j["elbow" + s], j["hand" + s], 0.085)
        ball(j["hand" + s], 0.1)
        segment(j["hip" + s], j["knee" + s], 0.14)
        segment(j["knee" + s], j["ankle" + s], 0.11)
        segment(j["ankle" + s], j["toe" + s], 0.075)
    segment(j["shoulderL"], j["shoulderR"], 0.1)


def staircase(x0, steps, tread, rise, depth):
    """Wireframe stairs rising toward +x from the floor at x0: the zig-zag
    side profile front and back, and each step's nosing across."""
    prof = [(x0, 0.0)]
    for i in range(steps):
        prof += [(x0 + tread * i, rise * (i + 1)), (x0 + tread * (i + 1), rise * (i + 1))]
    prof.append((x0 + tread * steps, 0.0))
    verts, edges = [], []
    for z in (-depth / 2, depth / 2):
        base = len(verts)
        verts += [(x, y, z) for x, y in prof]
        edges += [(base + k, base + (k + 1) % len(prof)) for k in range(len(prof))]
    edges += [(k, k + len(prof)) for k in range(len(prof))]  # nosings and corners across
    me = bpy.data.meshes.new("Stairs")
    me.from_pydata(verts, edges, [])
    ob = bpy.data.objects.new("Stairs", me)
    bpy.context.collection.objects.link(ob)
    ob["weight"] = 0.8
    ob["edges"] = True


def pose_climb():
    """Associate: striding up the stairs toward +x, seen from the side."""
    staircase(-2.0, 6, 0.7, 0.42, 1.1)
    # Up on the stairs: trailing foot on the second step (top 0.84,
    # x -1.3..-0.6), lead foot on the third (top 1.26, x -0.6..0.1).
    o = V(-0.35, 0.39, 0)
    j = {
        "pelvis": V(-0.45, 2.2, 0), "chest": V(-0.28, 3.05, 0), "neck": V(-0.2, 3.36, 0), "head": V(-0.12, 3.66, 0),
        # Arms swing: far arm forward and up, near arm back.
        "shoulderL": V(-0.3, 3.05, 0.36), "elbowL": V(-0.72, 2.6, 0.4), "handL": V(-0.98, 2.22, 0.4),
        "shoulderR": V(-0.3, 3.05, -0.36), "elbowR": V(0.12, 2.68, -0.4), "handR": V(0.5, 2.9, -0.4),
        "hipL": V(-0.42, 2.15, 0.17), "kneeL": V(0.15, 1.62, 0.18), "ankleL": V(0.02, 0.98, 0.18), "toeL": V(0.3, 0.93, 0.18),
        "hipR": V(-0.5, 2.15, -0.17), "kneeR": V(-0.62, 1.28, -0.18), "ankleR": V(-0.88, 0.58, -0.18), "toeR": V(-0.64, 0.49, -0.18),
    }
    figure({k: v + o for k, v in j.items()})


def pose_build():
    """Consultant: setting a brick on the wall, hammer raised, the CSSC Star above."""
    # A running-bond wall to the right, its top row still going up.
    bw, bh, d = 0.72, 0.42, 0.45
    x0, cols = 0.3, 3
    for row in range(4):  # full rows, running bond: odd rows start with half bricks
        edges = [0, 0.5, 1.5, 2.5, 3] if row % 2 else [0, 1, 2, 3]
        for a, b in zip(edges, edges[1:]):
            box(V(x0 + bw * (a + b) / 2, bh * (row + 0.5), 0), (bw * (b - a) - 0.03, bh - 0.03, d), weight=0.8)
    for k in range(2):  # the top row, still going up from the far end
        box(V(x0 + bw * (cols - 0.5 - k), bh * 4.5, 0), (bw - 0.03, bh - 0.03, d), weight=0.8)
    j = {
        "pelvis": V(-0.55, 1.95, 0), "chest": V(-0.45, 2.85, 0), "neck": V(-0.4, 3.15, 0), "head": V(-0.35, 3.45, 0),
        # Near hand sets a brick on the top row; far arm swings the hammer up.
        "shoulderL": V(-0.45, 2.88, 0.36), "elbowL": V(-0.05, 2.45, 0.4), "handL": V(0.4, 2.0, 0.35),
        "shoulderR": V(-0.45, 2.88, -0.36), "elbowR": V(-0.85, 3.35, -0.4), "handR": V(-0.6, 3.85, -0.4),
        "hipL": V(-0.5, 1.9, 0.17), "kneeL": V(-0.35, 0.95, 0.2), "ankleL": V(-0.42, 0.06, 0.22), "toeL": V(-0.15, 0.0, 0.22),
        "hipR": V(-0.6, 1.9, -0.17), "kneeR": V(-0.78, 0.95, -0.2), "ankleR": V(-0.95, 0.06, -0.22), "toeR": V(-0.68, 0.0, -0.22),
    }
    figure(j)
    box(V(0.62, 1.97, 0.25), (0.5, 0.3, 0.32), weight=1.2)  # the brick in hand, going on the top row
    segment(V(-0.66, 3.7, -0.4), V(-0.45, 4.3, -0.4), 0.05, weight=2.5)  # hammer handle
    box(V(-0.42, 4.36, -0.4), (0.5, 0.2, 0.2), weight=2.0, rot=(0, 0, 0.33), edges=False)  # hammer head
    star(V(1.75, 3.6, 0), 0.55)


def pose_flag():
    """Senior: standing tall on the finished structure, planting a flag."""
    c = 0.7
    for r, n in enumerate((4, 3, 2)):
        for k in range(n):
            box(V((k - (n - 1) / 2) * c, c * (r + 0.5), 0), (c - 0.03, c - 0.03, c - 0.03), weight=0.8)
    g = 3 * c  # top of the pile
    j = {
        "pelvis": V(0, g + 1.9, 0), "chest": V(0, g + 2.8, 0), "neck": V(0, g + 3.1, 0), "head": V(0, g + 3.4, 0),
        # One hand grips the flagpole up high, the other fist on the hip.
        "shoulderR": V(-0.4, g + 2.95, 0), "elbowR": V(-0.72, g + 3.4, 0.05), "handR": V(-0.62, g + 3.95, 0.05),
        "shoulderL": V(0.4, g + 2.95, 0), "elbowL": V(0.82, g + 2.45, 0.05), "handL": V(0.42, g + 2.05, 0.1),
        # Feet apart: a steady stance.
        "hipL": V(0.17, g + 1.85, 0), "kneeL": V(0.3, g + 0.95, 0.05), "ankleL": V(0.36, g + 0.08, 0), "toeL": V(0.36, g + 0.02, 0.28),
        "hipR": V(-0.17, g + 1.85, 0), "kneeR": V(-0.3, g + 0.95, 0.05), "ankleR": V(-0.36, g + 0.08, 0), "toeR": V(-0.36, g + 0.02, 0.28),
    }
    figure(j)
    segment(V(-0.62, g, 0.05), V(-0.62, g + 4.9, 0.05), 0.045, weight=2.5)  # pole, planted in the top
    box(V(-1.27, g + 4.45, 0.05), (1.25, 0.8, 0.04), weight=1.0, edges=False)  # the flag, flying out
    box(V(-1.27, g + 4.45, 0.05), (1.25, 0.8, 0.04), weight=1.6)  # its outline


def diamond(c, r, depth=0.14, weight=1.6):
    """A decision node: a flat rhombus, drawn by its edges."""
    verts = []
    for z in (-depth / 2, depth / 2):
        verts += [(c.x + dx, c.y + dy, c.z + z) for dx, dy in ((r, 0), (0, r), (-r, 0), (0, -r))]
    edges = [(k, (k + 1) % 4) for k in range(4)] + [(4 + k, 4 + (k + 1) % 4) for k in range(4)] + [(k, k + 4) for k in range(4)]
    me = bpy.data.meshes.new("Diamond")
    me.from_pydata(verts, edges, [])
    ob = bpy.data.objects.new("Diamond", me)
    bpy.context.collection.objects.link(ob)
    ob["weight"] = weight
    ob["edges"] = True
    return ob


def polyline(pts, weight=1.4, closed=False):
    """Edges through pts: arrows, a smile, lines of code."""
    n = len(pts)
    edges = [(k, k + 1) for k in range(n - 1)] + ([(n - 1, 0)] if closed else [])
    me = bpy.data.meshes.new("Line")
    me.from_pydata([tuple(p) for p in pts], edges, [])
    ob = bpy.data.objects.new("Line", me)
    bpy.context.collection.objects.link(ob)
    ob["weight"] = weight
    ob["edges"] = True
    return ob


def arrow(p, q, weight=1.6, head=0.17):
    """The hand-off from one step to the next."""
    d = (q - p).normalized()
    side = V(-d.y, d.x, 0) * head * 0.75
    polyline([p, q], weight)
    polyline([q - d * head + side, q, q - d * head - side], weight)


def pose_agent():
    """How I work: a friendly robot at a laptop, waving, and above it the
    little workflow it runs: a person, a decision, an agent, linked by arrows."""
    rx = -1.15  # the robot's centre line; it faces the viewer (+z)
    box(V(rx, 2.2, 0), (1.0, 1.05, 0.6), weight=1.6)  # body, drawn by its edges
    ball(V(rx, 2.35, 0.3), 0.13, weight=6)  # a light on its chest
    segment(V(rx, 2.72, 0), V(rx, 2.92, 0), 0.1)  # neck
    box(V(rx, 3.3, 0), (1.0, 0.76, 0.6), weight=1.6)  # head
    for x in (-0.22, 0.22):
        ball(V(rx + x, 3.37, 0.3), 0.1, weight=7)  # eyes
    polyline([V(rx + 0.2 * math.cos(a), 3.17 + 0.1 * math.sin(a), 0.3) for a in (math.pi * (1.15 + 0.7 * k / 8) for k in range(9))], weight=3)  # smile
    segment(V(rx, 3.68, 0), V(rx, 3.98, 0), 0.03, weight=3)  # antenna
    ball(V(rx, 4.05, 0), 0.1, weight=6)
    for x in (-0.25, 0.25):
        segment(V(rx + x, 1.62, 0), V(rx + x, 0.2, 0), 0.12)  # legs
        box(V(rx + x * 1.2, 0.1, 0.08), (0.36, 0.2, 0.45), weight=1.2)  # feet
    # One arm waves hello; the other works the laptop.
    segment(V(rx - 0.55, 2.6, 0), V(rx - 0.95, 2.95, 0.05), 0.09)
    segment(V(rx - 0.95, 2.95, 0.05), V(rx - 0.88, 3.55, 0.1), 0.08)
    ball(V(rx - 0.88, 3.62, 0.1), 0.13)
    segment(V(rx + 0.55, 2.6, 0), V(rx + 0.85, 2.15, 0.15), 0.09)
    segment(V(rx + 0.85, 2.15, 0.15), V(rx + 1.35, 1.97, 0.25), 0.08)
    ball(V(rx + 1.38, 1.97, 0.25), 0.1)
    # The desk, and the open laptop on it, its screen toward the viewer.
    box(V(0.95, 1.85, 0), (2.0, 0.06, 1.0), weight=0.8)
    for x in (0.05, 1.85):
        polyline([V(x, 1.82, 0), V(x, 0.0, 0)], weight=1.2)
    box(V(0.95, 1.92, 0.12), (1.2, 0.05, 0.6), weight=1.2)  # laptop base
    box(V(0.95, 2.4, -0.2), (1.2, 0.85, 0.05), weight=1.4, rot=(-0.15, 0, 0))  # its screen
    for k, w in enumerate((0.7, 0.45, 0.6)):  # lines of code on it
        polyline([V(0.55, 2.62 - k * 0.2, -0.13), V(0.55 + w, 2.62 - k * 0.2, -0.13)], weight=2)
    # The workflow overhead: person -> decision -> agent.
    y = 4.45
    ball(V(-0.25, y + 0.2, 0), 0.16, weight=4)  # person: head
    polyline([V(-0.25 + 0.3 * math.cos(a), y - 0.32 + 0.32 * math.sin(a), 0) for a in (math.pi * k / 10 for k in range(11))], weight=3, closed=True)  # and shoulders
    diamond(V(0.9, y, 0), 0.36, weight=2)
    box(V(2.05, y - 0.02, 0), (0.6, 0.48, 0.12), weight=2)  # agent: a little robot head
    for x in (-0.13, 0.13):
        ball(V(2.05 + x, y + 0.02, 0.06), 0.055, weight=8)
    polyline([V(2.05, y + 0.22, 0), V(2.05, y + 0.42, 0)], weight=3)
    ball(V(2.05, y + 0.45, 0), 0.05, weight=6)
    arrow(V(0.12, y, 0), V(0.47, y, 0))
    arrow(V(1.33, y, 0), V(1.68, y, 0))
    arrow(V(2.05, y - 0.32, 0), V(1.55, 3.0, 0))  # the agent takes the work to the laptop


# Newest role first, each with a turn of the side-on poses toward the viewer.
POSES = None  # filled in below, once the pose functions exist


def turn(yaw):
    """Rotate the whole scene about the vertical axis."""
    for ob in bpy.context.scene.objects:
        ob.location = Matrix.Rotation(yaw, 4, "Y") @ ob.location
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = Quaternion((0, 1, 0), yaw) @ ob.rotation_quaternion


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
        if ob.get("edges"):
            for e in me.edges:
                a, b = vs[e.vertices[0]], vs[e.vertices[1]]
                tris.append((a, b, None))
                weights.append((b - a).length * EDGE_WIDTH * w)
            continue
        for t in me.loop_triangles:
            a, b, c = (vs[i] for i in t.vertices)
            tris.append((a, b, c))
            weights.append((b - a).cross(c - a).length / 2 * w)
    pts = []
    for k in rng.choices(range(len(tris)), weights=weights, k=count):
        a, b, c = tris[k]
        if c is None:  # an edge: a point along it, a hair off the line
            t = rng.random()
            pts.append(a + (b - a) * t + V(*(rng.gauss(0, 0.012) for _ in range(3))))
            continue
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
    for k, (build, yaw) in enumerate(POSES, 1):
        clear()
        build()
        turn(yaw)
        if RENDER_DIR:
            os.makedirs(RENDER_DIR, exist_ok=True)
            render(os.path.join(RENDER_DIR, f"pose-{k}.png"))
            clear()
            build()
            turn(yaw)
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


# Appended after the career poses: the How I work figure (shape slot 5 on the
# page; slot 4 is the snow globe, built there from the brain's own points).
POSES = [(pose_flag, 0.0), (pose_build, -0.2), (pose_climb, -0.25), (pose_agent, -0.2)]
main()
