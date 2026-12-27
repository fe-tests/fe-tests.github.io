"""Blender 程序化垂柳生成器:headless 运行,导出 GLB。
用法: blender --background --python make_willow.py -- <out.glb>
"""
import bpy, bmesh, math, random, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "willow.glb"
random.seed(42)

# ---------- 清场 ----------
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
for m in list(bpy.data.meshes):
    if m.users == 0: bpy.data.meshes.remove(m)
for mat in list(bpy.data.materials):
    if mat.users == 0: bpy.data.materials.remove(mat)

# ---------- 材质 ----------
def make_mat(name, color, rough=0.9, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if double: bsdf.inputs["Alpha"].default_value = 1.0
    m.use_backface_culling = False
    return m

mat_bark  = make_mat("Bark", (0.23, 0.17, 0.11), 0.95)
mat_leafA = make_mat("LeafDeep", (0.16, 0.34, 0.12), 0.8)
mat_leafB = make_mat("LeafMid", (0.30, 0.48, 0.16), 0.8)
mat_leafC = make_mat("LeafYoung", (0.52, 0.62, 0.22), 0.8)
MATS = [mat_bark, mat_leafA, mat_leafB, mat_leafC]

# ---------- 网格构建 ----------
bm = bmesh.new()

def add_tube(path_fn, radius_fn, sides, segs, mat_idx, cap0=True, cap1=True):
    """沿 path_fn(t)->Vector 生成圆管,半径 radius_fn(t)。"""
    rings = []
    for i in range(segs + 1):
        t = i / segs
        c = path_fn(t)
        r = radius_fn(t)
        # 用切向构造环
        if t < 1.0:
            tang = (path_fn(min(1.0, t + 0.01)) - c).normalized()
        else:
            tang = (c - path_fn(t - 0.01)).normalized()
        up = Vector((0, 0, 1))
        if abs(tang.dot(up)) > 0.95: up = Vector((1, 0, 0))
        bx = tang.cross(up).normalized()
        by = tang.cross(bx).normalized()
        ring = []
        for k in range(sides):
            a = k / sides * math.tau
            v = bm.verts.new(c + bx * math.cos(a) * r + by * math.sin(a) * r)
            ring.append(v)
        rings.append(ring)
    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(sides):
            k2 = (k + 1) % sides
            f = bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
            f.material_index = mat_idx
            f.smooth = True
    if cap0:
        f = bm.faces.new(list(reversed(rings[0]))); f.material_index = mat_idx
    if cap1:
        f = bm.faces.new(rings[-1]); f.material_index = mat_idx

def cubic(p0, p1, p2, p3, t):
    u = 1 - t
    return p0 * u**3 + p1 * 3*u*u*t + p2 * 3*u*t*t + p3 * t**3

# ---------- 树干 ----------
T_TOP = 3.4
tp0 = Vector((0, 0, -0.15))
tp1 = Vector((0.18, 0.10, 1.2))
tp2 = Vector((-0.12, 0.16, 2.4))
tp3 = Vector((0.10, -0.06, T_TOP))
add_tube(
    lambda t: cubic(tp0, tp1, tp2, tp3, t),
    lambda t: 0.30 * (1 - t) ** 1.1 + 0.05,
    8, 14, 0, cap1=False,
)
# 板根
for i in range(5):
    a = i / 5 * math.tau + 0.4
    d = Vector((math.cos(a), math.sin(a), 0))
    b0 = d * 0.55 + Vector((0, 0, -0.15))
    b1 = d * 0.16 + Vector((0, 0, 0.75))
    add_tube(
        lambda t, b0=b0, b1=b1: b0.lerp(b1, t) + Vector((0, 0, math.sin(t * math.pi) * 0.12)),
        lambda t: 0.16 * (1 - t) + 0.05,
        6, 6, 0,
    )

# ---------- 垂枝 + 柳叶 ----------
LEAF_TOTAL = 0
for bi in range(150):
    az = random.uniform(0, math.tau)
    rr = random.uniform(0.08, 0.42)
    z0 = random.uniform(2.25, 3.45)
    start = Vector((math.cos(az) * rr, math.sin(az) * rr, z0))
    L = random.uniform(1.5, 2.7)
    dirv = Vector((math.cos(az), math.sin(az), 0))
    side = Vector((-dirv.y, dirv.x, 0))
    wig = random.uniform(-0.5, 0.5)
    p0 = start
    p1 = start + dirv * (L * 0.30) + Vector((0, 0, 0.30 + random.uniform(0, 0.2))) + side * wig * 0.2
    p2 = start + dirv * (L * 0.62) + Vector((0, 0, -0.20 * L)) + side * wig * 0.5
    p3 = start + dirv * (L * 0.72) + Vector((0, 0, -random.uniform(0.62, 0.95) * L)) + side * wig * 0.3
    r0 = random.uniform(0.028, 0.045)
    add_tube(
        lambda t, p0=p0, p1=p1, p2=p2, p3=p3: cubic(p0, p1, p2, p3, t),
        lambda t, r0=r0: r0 * (1 - t) + 0.006,
        5, 12, 0, cap1=False,
    )
    # 柳叶:沿枝采样,细长叶片
    n = random.randint(18, 26)
    for li in range(n):
        t = 0.22 + 0.78 * (li / max(1, n - 1)) + random.uniform(-0.02, 0.02)
        c = cubic(p0, p1, p2, p3, min(1.0, t))
        tang = (cubic(p0, p1, p2, p3, min(1.0, t + 0.02)) - c).normalized()
        yaw = random.uniform(0, math.tau)
        axis = (tang * 0.3 + Vector((math.cos(yaw), math.sin(yaw), -1.2))).normalized()
        lat = axis.cross(Vector((0, 0, 1))).normalized()
        ln = random.uniform(0.13, 0.20)   # 叶长
        wd = random.uniform(0.020, 0.032) # 叶宽
        mid = c + axis * (ln * 0.45) + Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))) * 0.015
        v1 = bm.verts.new(c)
        v2 = bm.verts.new(mid + lat * wd)
        v3 = bm.verts.new(c + axis * ln)
        v4 = bm.verts.new(mid - lat * wd)
        f = bm.faces.new((v1, v2, v3, v4))
        f.material_index = random.choices([1, 2, 3], [4, 5, 2])[0]
        f.smooth = True
        LEAF_TOTAL += 1

# ---------- 合并导出 ----------
me = bpy.data.meshes.new("Willow")
bm.to_mesh(me)
bm.free()
obj = bpy.data.objects.new("Willow", me)
bpy.context.collection.objects.link(obj)
for m in MATS: me.materials.append(m)

bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True)
print(f"WILLOW_DONE leaves={LEAF_TOTAL} verts={len(me.vertices)} -> {OUT}")