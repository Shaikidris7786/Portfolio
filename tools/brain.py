"""Model a brain in Blender and export it for the site.

Run headless:
    blender -b --python tools/brain.py -- <out_dir> [--render]

Writes to <out_dir>:
    brain.glb         the mesh (open in any glTF viewer or Blender)
    brain-mesh.bin    a decimated copy for the site's hologram surface:
                      uint32 vertexCount, uint32 indexCount, int16 positions
                      * 8000, int8 normals * 127 (padded to even length),
                      uint16 triangle indices; three.js axes
    brain.blend       the Blender scene
    brain-points.bin  points sampled on the surface for the site: little-endian
                      int16 triples (x, y, z) * 8000, in three.js axes
                      (x front, y up, z left/right), shuffled so any prefix is
                      an even sample. Sulci get fewer points, so folds read as
                      dark grooves between bright gyri.

The look is the brain emoji: two plump hemispheres with a few thick,
rounded folds, and no cerebellum or stem hanging underneath.
    brain-preview.png a render (with --render)

Blender axes inside this script: x front(+)/back(-), y left/right, z up.
"""
import math
import os
import random
import struct
import sys

import bpy
from mathutils import Vector, noise

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0] if ARGS else "assets")
RENDER = "--render" in ARGS
SEED = 7
POINTS = 5000
TUBE = 0.25  # half-width of a fold, in model units
SHARE = {"cerebrum": 1.0}

random.seed(SEED)
noise.seed_set(SEED)
bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def ico(subdivisions):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1)
    return bpy.context.active_object


def field(q):
    warp = noise.noise_vector(q * 0.9) * 0.7
    return noise.noise(q * 1.8 + warp)


def fold(p, seed):
    """Distance from p to the nearest sulcus (a zero line of a meandering field).

    The field divided by its gradient approximates the distance, so every gyrus
    gets the same rounded cross-section, like the emoji's cartoon folds.
    """
    q = p + Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    n = field(q)
    e = 0.01
    grad = Vector((field(q + Vector((e, 0, 0))) - n, field(q + Vector((0, e, 0))) - n, field(q + Vector((0, 0, e))) - n)) / e
    return abs(n) / max(grad.length, 0.3)


def hemisphere(side, seed):
    """One cerebral hemisphere. side=+1 right (+y), -1 left."""
    ob = ico(7)  # ~41k vertices; ico(n) has 20 * 4**(n-1) faces
    groove = []
    for v in ob.data.vertices:
        u = v.co.normalized()
        lateral = max(0.0, u.y)  # 0 on the inner (medial) face, 1 at the outer side
        # Ellipsoid, narrower at the front, flat medial wall facing the other half.
        x = u.x * 2.3
        ly = u.y * (1.4 if u.y > 0 else 0.45) * (1 - 0.08 * max(0.0, u.x))
        y = 0.51 + ly
        z = u.z * 1.6
        if z < 0:
            z *= 0.72  # rounded, slightly flatter underside
        # A soft temporal bulge low at the side, toward the front.
        z -= 0.28 * math.exp(-(((x - 0.5) / 0.9) ** 2)) * lateral * smoothstep(0.35, -0.6, u.z)
        p = Vector((x, y, z))
        dist = fold(p, seed)
        g = 1 - smoothstep(0.0, 0.06, dist)  # 1 inside a sulcus
        r = min(dist / TUBE, 1.0)
        tube = math.sqrt(r * (2 - r))  # quarter circle: groove floor up to the top of the fold
        # Lateral (Sylvian) fissure: a deep groove rising toward the back.
        zl = -0.05 - 0.22 * x
        sylv = math.exp(-(((z - zl) / 0.09) ** 2)) * smoothstep(0.2, 0.6, lateral) * smoothstep(1.6, 0.9, x) * smoothstep(-1.4, -0.8, x)
        g = max(g, sylv)
        out = (p - Vector((0.0, 0.9, 0.15))).normalized()
        # Gyri puff up into rounded tubes, like the emoji's cartoon folds.
        d = 0.19 * tube - 0.16 - 0.08 * sylv
        p += out * d
        v.co = Vector((p.x, side * p.y, p.z))
        groove.append(g)
    if side < 0:  # mirroring flipped the faces inside out
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    ob.name = "Hemisphere.R" if side > 0 else "Hemisphere.L"
    return ob, groove


def sample(ob, groove, count, rng):
    """Area-weighted points on the surface, sparser in sulci."""
    me = ob.data
    me.calc_loop_triangles()
    vs = [ob.matrix_world @ v.co for v in me.vertices]
    tris, weights = [], []
    for t in me.loop_triangles:
        a, b, c = (vs[i] for i in t.vertices)
        area = (b - a).cross(c - a).length / 2
        g = sum(groove[i] for i in t.vertices) / 3
        tris.append((a, b, c))
        weights.append(area * (0.03 + 0.97 * (1 - g) ** 3))
    picks = rng.choices(range(len(tris)), weights=weights, k=count)
    pts = []
    for k in picks:
        a, b, c = tris[k]
        r1, r2 = rng.random(), rng.random()
        if r1 + r2 > 1:
            r1, r2 = 1 - r1, 1 - r2
        pts.append(a + (b - a) * r1 + (c - a) * r2)
    return pts


DECIMATE = {"Hemisphere.R": 0.2, "Hemisphere.L": 0.2}


def web_mesh(ob):
    """Decimated triangles of one object, in three.js axes."""
    mod = ob.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = DECIMATE[ob.name]
    deps = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(deps)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    pos = [(v.co.x, v.co.z, v.co.y) for v in me.vertices]
    nrm = [(v.normal.x, v.normal.z, v.normal.y) for v in me.vertices]
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    ev.to_mesh_clear()
    ob.modifiers.remove(mod)
    return pos, nrm, tris


def write_web_mesh(path, parts):
    pos, nrm, idx = [], [], []
    for p, n, t in parts:
        base = len(pos)
        pos += p
        nrm += n
        # Swapping y/z mirrors the mesh, so flip the winding to keep faces outward.
        idx += [(base + a, base + c, base + b) for a, b, c in t]
    assert len(pos) < 65536, len(pos)
    with open(path, "wb") as f:
        f.write(struct.pack("<II", len(pos), len(idx) * 3))
        for p in pos:
            f.write(struct.pack("<3h", *(round(c * 8000) for c in p)))
        nb = b"".join(struct.pack("<3b", *(max(-127, min(127, round(c * 127))) for c in n)) for n in nrm)
        f.write(nb + (b"\0" if len(nb) % 2 else b""))
        for t in idx:
            f.write(struct.pack("<3H", *t))


def material():
    m = bpy.data.materials.new("Brain")
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.82, 0.55, 0.6, 1)
    bsdf.inputs["Roughness"].default_value = 0.55
    return m


def main():
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(SEED)
    parts = {
        "cerebrum": [hemisphere(+1, 1), hemisphere(-1, 2)],
    }
    mat = material()
    points, meshes = [], []
    for name, obs in parts.items():
        total = round(POINTS * SHARE[name])
        for i, (ob, groove) in enumerate(obs):
            n = total // len(obs) + (total % len(obs) if i == 0 else 0)
            points += sample(ob, groove, n, rng)
            meshes.append(web_mesh(ob))
            ob.data.materials.append(mat)
            for poly in ob.data.polygons:
                poly.use_smooth = True
    rng.shuffle(points)

    with open(os.path.join(OUT, "brain-points.bin"), "wb") as f:
        for p in points:  # three.js axes: x front, y up, z left/right
            f.write(struct.pack("<3h", *(max(-32767, min(32767, round(c * 8000))) for c in (p.x, p.z, p.y))))

    write_web_mesh(os.path.join(OUT, "brain-mesh.bin"), meshes)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "brain.glb"), export_format="GLB", export_apply=False, use_selection=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "brain.blend"))

    if RENDER:
        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = 48
        scene.cycles.use_denoising = False  # Ubuntu's Blender ships without the denoiser
        scene.render.resolution_x, scene.render.resolution_y = 1200, 750
        world = bpy.data.worlds.new("World")
        world.use_nodes = True
        world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.025, 0.04, 1)
        scene.world = world
        bpy.ops.object.light_add(type="SUN", location=(4, -3, 6))
        bpy.context.active_object.data.energy = 3.5
        bpy.context.active_object.rotation_euler = (0.6, 0.3, 0.9)
        bpy.ops.object.light_add(type="AREA", location=(-5, 4, 2))
        bpy.context.active_object.data.energy = 600
        bpy.ops.object.camera_add(location=(4.5, -8.5, 3.2))
        cam = bpy.context.active_object
        direction = Vector((0, 0, -0.2)) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.camera = cam
        scene.render.filepath = os.path.join(OUT, "brain-preview.png")
        bpy.ops.render.render(write_still=True)

    print(f"brain: wrote {len(points)} points to {OUT}")


main()
