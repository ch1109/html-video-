"""双城同刻的两段三维画面：左城关车门、右城开车门。地平线高度、机位和门的转向完全一致，
所以两段可以在动作最快的一帧接上。用法：blender -b -P doors.py -- --out 目录 --side a|b --frames 36"""
import argparse
import math
import random
import sys

import bpy
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--side", choices=("a", "b"), required=True)
ap.add_argument("--frames", type=int, default=36)
ap.add_argument("--only", type=int, default=-1)
a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
DAY = a.side == "b"
random.seed(4 if DAY else 9)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        S.render.engine = e
        break
    except TypeError:
        pass
S.render.resolution_x, S.render.resolution_y = 1080, 1080
S.render.image_settings.file_format = "PNG"
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - High Contrast"
S.eevee.taa_render_samples = 48
if hasattr(S.eevee, "use_raytracing"):
    S.eevee.use_raytracing = True


def mat(name, color, rough=0.5, metal=0.0, emit=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def box(name, loc, dim, m, parent=None, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name, o.scale = name, dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        k = o.modifiers.new("b", "BEVEL")
        k.width, k.segments = bevel, 5
        for p in o.data.polygons:
            p.use_smooth = True
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def tube(p, q, r, m, parent=None):
    p, q = Vector(p), Vector(q)
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(q - p).length, location=(p + q) / 2, vertices=40)
    o = bpy.context.object
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (q - p).to_track_quat("Z", "Y")
    k = o.modifiers.new("b", "BEVEL")
    k.width, k.segments = r * 0.5, 5
    for f in o.data.polygons:
        f.use_smooth = True
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


# 天空与光：左城傍晚，右城清晨
W = bpy.data.worlds.new("w")
S.world = W
W.use_nodes = True
nt = W.node_tree
bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
tc, sep, ramp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
nt.links.new(tc.outputs["Generated"], sep.inputs[0])
nt.links.new(sep.outputs["Z"], ramp.inputs[0])
nt.links.new(ramp.outputs[0], bg.inputs[0])
stops = [(0.0, (0.95, 0.75, 0.52)), (0.12, (0.72, 0.83, 0.88)), (0.5, (0.2, 0.45, 0.68))] if DAY else [(0.0, (1.0, 0.32, 0.12)), (0.12, (0.42, 0.14, 0.24)), (0.5, (0.03, 0.05, 0.16))]
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = stops[0][0], (*stops[0][1], 1)
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = stops[2][0], (*stops[2][1], 1)
ramp.color_ramp.elements.new(stops[1][0]).color = (*stops[1][1], 1)
bg.inputs[1].default_value = 1.0 if DAY else 0.8
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
S.collection.objects.link(sun)
sun.data.energy, sun.data.angle = (4.2, 0.03) if DAY else (3.0, 0.05)
sun.data.color = (1, 0.88, 0.72) if DAY else (1, 0.5, 0.26)
sun.rotation_euler = (math.radians(58), 0, math.radians(-38 if DAY else -52))

ground = mat("ground", (0.42, 0.40, 0.37) if DAY else (0.05, 0.05, 0.07), 0.7 if DAY else 0.32)
box("ground", (0, 40, -0.05), (400, 200, 0.1), ground)
box("kerb", (0, 7.4, 0.06), (400, 0.5, 0.16), mat("kerb", (0.75, 0.72, 0.66) if DAY else (0.2, 0.18, 0.2), 0.8))

# 远处的城市轮廓：左城是竖直高楼，右城是低矮坡顶，轮廓本身就能分出两地
wall = [mat(f"w{i}", c, 0.8) for i, c in enumerate([(0.86, 0.72, 0.56), (0.78, 0.50, 0.36), (0.90, 0.84, 0.74)] if DAY else [(0.05, 0.06, 0.12), (0.07, 0.06, 0.13), (0.10, 0.07, 0.12)])]
roof, lit = mat("roof", (0.48, 0.16, 0.10), 0.8), mat("lit", (1.0, 0.62, 0.26), emit=5)
x = -48.0
while x < 48:
    w = random.uniform(3.4, 6.0) if DAY else random.uniform(2.6, 4.6)
    h = random.uniform(3.2, 6.2) if DAY else random.uniform(7, 24)
    y = random.uniform(34, 46)
    box("b", (x + w / 2, y, h / 2), (w * 0.96, 4, h), random.choice(wall))
    if DAY:
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=w * 0.74, depth=1.7, location=(x + w / 2, y, h + 0.85), rotation=(0, 0, math.pi / 4))
        bpy.context.object.data.materials.append(roof)
    else:
        for r in range(int(h / 1.2)):
            for c in range(int(w / 0.8)):
                if random.random() < 0.34:
                    box("l", (x + 0.5 + c * 0.8, y - 2.02, 0.9 + r * 1.2), (0.36, 0.05, 0.55), lit)
    x += w + (0.5 if DAY else 0.2)
if DAY:
    box("tower", (9, 37, 6.5), (2.2, 2.2, 13), wall[2])
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1.9, depth=4.4, location=(9, 37, 15.2), rotation=(0, 0, math.pi / 4))
    bpy.context.object.data.materials.append(roof)

# 车身（只取门附近的一段）与可转动的门；铰链在画面右侧
paint = mat("paint", (0.93, 0.62, 0.05) if DAY else (0.03, 0.10, 0.19), 0.28, 0.0, coat=1.0)
dark, glass, metal = mat("dark", (0.015, 0.016, 0.02), 0.6), mat("glass", (0.05, 0.08, 0.10), 0.05, 0.0, coat=1.0), mat("metal", (0.75, 0.75, 0.76), 0.22, 1.0)
seat = mat("seat", (0.46, 0.20, 0.10) if DAY else (0.52, 0.42, 0.33), 0.6)
box("front", (2.95, 1.2, 0.86), (2.6, 1.7, 0.95), paint, bevel=0.16)
box("rear", (-2.55, 1.2, 0.86), (2.3, 1.7, 0.95), paint, bevel=0.16)
box("sill", (0.2, 1.2, 0.42), (3.6, 1.66, 0.2), paint, bevel=0.05)
box("inner", (0.2, 1.75, 0.95), (3.3, 0.6, 1.1), dark)
box("roof", (-0.2, 1.25, 2.02), (3.5, 1.5, 0.12), paint, bevel=0.06)
box("pillarA", (1.62, 0.55, 1.65), (0.11, 0.1, 0.86), paint, rot=(0, math.radians(-24), 0))
box("pillarB", (-1.45, 0.5, 1.65), (0.16, 0.1, 0.8), paint)
box("seat", (-0.35, 1.25, 0.82), (0.95, 0.8, 0.28), seat, bevel=0.09)
box("back", (-0.82, 1.25, 1.3), (0.26, 0.76, 0.86), seat, bevel=0.1, rot=(0, math.radians(-12), 0))
for wx in (3.0, -2.7):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.47, depth=0.3, location=(wx, 0.42, 0.46), rotation=(math.pi / 2, 0, 0), vertices=64)
    bpy.context.object.data.materials.append(dark)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.27, depth=0.32, location=(wx, 0.41, 0.46), rotation=(math.pi / 2, 0, 0), vertices=48)
    bpy.context.object.data.materials.append(metal)

hinge = bpy.data.objects.new("hinge", None)
S.collection.objects.link(hinge)
hinge.location = (1.6, 0.36, 0)
D = -2.98  # 门宽
door = [box("panel", (D / 2, 0, 0.88), (-D, 0.12, 0.86), paint, hinge, 0.05), box("trim", (D / 2, 0.08, 0.88), (-D * 0.9, 0.05, 0.7), seat, hinge, 0.02),
        box("glass", (D / 2 + 0.1, 0, 1.6), (-D * 0.8, 0.03, 0.62), glass, hinge), box("frameT", (D / 2 + 0.05, 0, 1.94), (-D * 0.86, 0.07, 0.07), paint, hinge, 0.02),
        box("frameL", (D + 0.13, 0, 1.6), (0.09, 0.07, 0.72), paint, hinge, 0.02), box("handle", (D + 0.42, -0.1, 1.08), (0.36, 0.05, 0.06), metal, hinge, 0.02),
        box("line", (D / 2, -0.066, 0.76), (-D * 0.94, 0.012, 0.02), dark, hinge)]

# 手和前臂跟着门把走：两座城同一只手，袖口颜色不同
skin, sleeve, cuff = mat("skin", (0.72, 0.44, 0.31), 0.55), mat("sleeve", (0.80, 0.80, 0.77) if DAY else (0.10, 0.12, 0.15), 0.9), mat("cuff", (0.95, 0.94, 0.9), 0.8)
G = Vector((D + 0.42, -0.17, 1.08))
box("palm", G + Vector((-0.02, -0.03, 0.0)), (0.25, 0.09, 0.19), skin, hinge, 0.04)
for i in range(4):
    tube(G + Vector((-0.11 + i * 0.066, -0.06, 0.09)), G + Vector((-0.11 + i * 0.066, 0.045, 0.045)), 0.031, skin, hinge)
tube(G + Vector((0.13, -0.05, 0.01)), G + Vector((0.18, 0.01, 0.1)), 0.034, skin, hinge)
wrist, elbow = G + Vector((-0.10, -0.08, -0.03)), G + Vector((-0.95, -0.62, -0.42))
way = (elbow - wrist).normalized()
tube(wrist, wrist + way * 0.24, 0.062, skin, hinge)
tube(wrist + way * 0.19, wrist + way * 0.29, 0.092, cuff, hinge)
tube(wrist + way * 0.26, elbow + way * 5, 0.125, sleeve, hinge)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
S.collection.objects.link(cam)
S.camera = cam
cam.data.lens = 39
cam.location = (-1.0, -6.1, 1.55)
cam.rotation_euler = (math.radians(90), 0, math.radians(-3))
cam.data.shift_y = 0.03
key = bpy.data.objects.new("key", bpy.data.lights.new("key", "AREA"))
S.collection.objects.link(key)
key.location, key.data.energy, key.data.size = (-5, -5, 5), (260 if DAY else 420), 4
key.data.color = (1, 0.95, 0.88) if DAY else (0.55, 0.68, 1.0)
key.rotation_euler = (Vector((0, 0.5, 1)) - key.location).to_track_quat("-Z", "Y").to_euler()

# 开合角：左城加速关上，最快的一帧切走；右城以同样的角速度接着打开再减速。
# 合成时右城左右镜像，两段的手在画面里朝同一方向运动
S.render.use_motion_blur = True
S.render.motion_blur_shutter = 0.5
N = a.frames


def angle(f):
    k = f / (N - 1)
    if a.side == "a":
        return 64 - 60 * k ** 2.6
    return 4 + 60 * (1 - (1 - k) ** 2.6)


for f in range(-1, N + 1):
    # 铰链在右：正角度让门的自由端朝镜头打开
    hinge.rotation_euler = (0, 0, math.radians(angle(min(N - 1, max(0, f)))))
    hinge.keyframe_insert("rotation_euler", frame=f + 1)
S.frame_start, S.frame_end = 1, N
for f in range(N) if a.only < 0 else [a.only]:
    S.frame_set(f + 1)
    S.render.filepath = f"{a.out}/f{f:03}.png"
    bpy.ops.render.render(write_still=True)
