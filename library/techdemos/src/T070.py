"""T070 Blender：五条示例，由本机 Blender 的 Cycles 渲染。用法见 tools/look_tech.py，不直接运行。

每个 d* 搭好场景，返回 (step, warm)：step(t) 在每帧渲染前调用，warm 是正片开始前先空跑的模拟帧数。
"""
import json
import math
import random
import sys
import tempfile

import bpy
from mathutils import Vector

FPS, SECONDS = 24, 5
S = bpy.context.scene


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(t, a, b):
    k = clamp((t - a) / (b - a))
    return k * k * (3 - 2 * k)


def lerp(a, b, k):
    return a + (b - a) * k


def rgb(h):
    """十六进制 sRGB 转线性"""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], 1)


def node(m, kind):
    return next(n for n in m.node_tree.nodes if n.type == kind)


def mat(color="#ffffff", rough=0.5, metal=0.0, **more):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    p = node(m, "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = rgb(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    for k, v in more.items():
        p.inputs[k.replace("_", " ")].default_value = v
    return m


def glow(color, power):
    return mat("#000000", Emission_Color=rgb(color), Emission_Strength=power)


def mesh(verts, faces, m, smooth=False, loc=(0, 0, 0)):
    d = bpy.data.meshes.new("d")
    d.from_pydata(verts, [], faces)
    d.update()
    if smooth:
        d.shade_smooth()
    o = bpy.data.objects.new("o", d)
    o.location = loc
    d.materials.append(m)
    S.collection.objects.link(o)
    return o


def box(loc, size, m, bevel=0.0, seg=3):
    x, y, z = (v / 2 for v in size)
    v = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    o = mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, bevel > 0, loc)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, seg
    return o


def ball(loc, r, m, scale=(1, 1, 1), seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    o.data.shade_smooth()
    o.data.materials.append(m)
    return o


def lathe(profile, m, seg=96, loc=(0, 0, 0), flute=lambda i, a: 1):
    """绕 z 轴旋转出一个封闭的回转体，首尾两点在轴上；flute(第几圈, 角度) 给出半径倍数"""
    v = [(0, 0, profile[0][1])] + [(r * flute(i, k / seg * math.tau) * math.cos(k / seg * math.tau), r * flute(i, k / seg * math.tau) * math.sin(k / seg * math.tau), z) for i, (r, z) in enumerate(profile[1:-1]) for k in range(seg)] + [(0, 0, profile[-1][1])]
    n, f = len(profile) - 2, []
    for k in range(seg):
        j = (k + 1) % seg
        f.append((0, 1 + j, 1 + k))
        f += [(1 + i * seg + k, 1 + i * seg + j, 1 + (i + 1) * seg + j, 1 + (i + 1) * seg + k) for i in range(n - 1)]
        f.append((len(v) - 1, 1 + (n - 1) * seg + k, 1 + (n - 1) * seg + j))
    return mesh(v, f, m, True, loc)


def light(kind, loc, power, color="#ffffff", target=None, **more):
    d = bpy.data.lights.new("l", kind)
    d.energy, d.color = power, rgb(color)[:3]
    for k, v in more.items():
        setattr(d, k, v)
    o = bpy.data.objects.new("l", d)
    S.collection.objects.link(o)
    aim(o, loc, target or (0, 0, 0))
    return o


def aim(o, loc, target):
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def camera(lens, focus=None, fstop=2.8):
    d = bpy.data.cameras.new("c")
    d.lens = lens
    if focus is not None:
        d.dof.use_dof, d.dof.focus_distance, d.dof.aperture_fstop = True, focus, fstop
    o = bpy.data.objects.new("c", d)
    S.collection.objects.link(o)
    S.camera = o
    return o


def world(color, power=1.0):
    w = S.world or bpy.data.worlds.new("w")
    S.world = w
    w.use_nodes = True
    b = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    b.inputs[0].default_value, b.inputs[1].default_value = rgb(color), power


def volume(o, density, color="#ffffff", grid=False, g=0.35):
    """给物体换成体积散射材质；grid 为真时密度取自烟雾模拟"""
    m = bpy.data.materials.new("v")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, sc = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeVolumeScatter")
    sc.inputs["Color"].default_value, sc.inputs["Density"].default_value, sc.inputs["Anisotropy"].default_value = rgb(color), density, g
    if grid:
        a, k = t.nodes.new("ShaderNodeAttribute"), t.nodes.new("ShaderNodeMath")
        a.attribute_name, k.operation, k.inputs[1].default_value = "density", "MULTIPLY", density
        t.links.new(a.outputs["Fac"], k.inputs[0])
        t.links.new(k.outputs[0], sc.inputs["Density"])
    t.links.new(sc.outputs[0], out.inputs["Volume"])
    o.data.materials.clear()
    o.data.materials.append(m)


def main():
    a = json.loads(sys.argv[sys.argv.index("--") + 1])
    global OUT
    OUT = a["out"]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    S.render.engine = "CYCLES"
    c = S.cycles
    c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.use_denoising = "GPU", a.get("samples", 128), True, 0.02, True
    c.sample_clamp_indirect, c.seed, c.max_bounces, c.transmission_bounces = 6, 3, 10, 10
    r = S.render
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps, r.use_persistent_data = 640, 360, 100, FPS, True
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGB"
    step, warm = globals()[a["fn"]]()
    total = FPS * SECONDS
    S.frame_start, S.frame_end = 1, warm + total
    want = {min(total - 1, round(t * FPS)): i for i, t in enumerate(a["times"])} if a.get("times") else {i: i for i in range(total)}
    for f in range(1, warm + max(want) + 2):
        S.frame_set(f)
        i = f - warm - 1
        if i in want:
            step(i / FPS)
            r.filepath = f"{OUT}/f{want[i]:04}.png"
            bpy.ops.render.render(write_still=True)


# 真实玻璃焦散
def d1():
    world("#2a3350", 0.25)
    table = box((0, 0, -0.1), (14, 14, 0.2), mat("#e9d3b8", 0.6))
    glass = mat("#ffffff", 0.0, Transmission_Weight=1.0, IOR=1.47)
    # 外壁压出十二道棱，折射后在桌面散成花瓣状亮纹
    outer = [(0.5, 0), (0.55, 0.02), (0.58, 0.07)] + [(0.6 + 0.012 * k, 0.12 + 0.1 * k) for k in range(11)] + [(0.725, 1.22), (0.728, 1.3), (0.715, 1.33)]
    inner = [(0.69, 1.33), (0.678, 1.3)] + [(0.672 - 0.0125 * k, 1.2 - 0.1 * k) for k in range(9)] + [(0.52, 0.32), (0.42, 0.27), (0.22, 0.25)]
    rib = lambda i, a: 1 + (0.03 * math.cos(12 * a) * clamp((i - 1) / 4) * clamp((13 - i) / 4) if i < len(outer) else 0)
    cup = lathe([(0, 0), *outer, *inner, (0, 0.245)], glass, 288, flute=rib)
    s = cup.modifiers.new("s", "SUBSURF")
    s.levels = s.render_levels = 1
    gem = ball((1.55, -0.55, 0.36), 0.36, mat("#ff9a4d", 0.0, Transmission_Weight=1.0, IOR=1.5), seg=96)
    lamp = light("SPOT", (0, 3, 2), 1100, "#fff1da", spot_size=1.9, spot_blend=0.8, shadow_soft_size=0.05)
    for o in (cup, gem):
        o.cycles.is_caustics_caster = True
    table.cycles.is_caustics_receiver = True
    lamp.data.cycles.is_caustics_light = True
    cam = camera(44, 6.6, 5.6)
    aim(cam, (0.45, -5.7, 3.5), (0.45, -0.4, 0.45))

    def step(t):
        a = lerp(2.45, 0.75, ease(t, 0, 5))
        aim(lamp, (0.4 + 3.4 * math.cos(a), 3.2 * math.sin(a), 2.15), (0.5, -0.1, 0.4))
    return step, 0


# 布料落座
def d2():
    world("#f4e6d6", 0.55)
    wall = mat("#e7c9ad", 0.9)
    box((0, 0, -0.05), (12, 12, 0.1), mat("#c98f68", 0.55))
    box((0, 1.6, 2), (12, 0.1, 4.2), wall)
    velvet = mat("#1f6f6b", 0.75, Sheen_Weight=0.6)
    parts = [box((0, 0.05, 0.3), (2.5, 1.0, 0.3), velvet, 0.06), box((0, 0.5, 0.68), (2.5, 0.28, 0.75), velvet, 0.12, 5)]
    parts += [box((x, 0.02, 0.45), (0.28, 1.06, 0.62), velvet, 0.12, 5) for x in (-1.24, 1.24)]
    parts += [box((x, -0.05, 0.52), (1.08, 0.88, 0.2), velvet, 0.08, 5) for x in (-0.55, 0.55)]
    for x in (-1.1, 1.1):
        for y in (-0.35, 0.45):
            box((x, y, 0.08), (0.07, 0.07, 0.16), mat("#5a3420", 0.4))
    for o in [*parts, bpy.data.objects[0]]:
        c = o.modifiers.new("c", "COLLISION")
        o.collision.thickness_outer, o.collision.cloth_friction, o.collision.damping = 0.01, 60, 0.9
        assert c
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=84, y_subdivisions=64, size=1, location=(0.62, 0.02, 1.5), rotation=(0.04, 0.05, 0.16))
    q = bpy.context.object
    q.scale = (1.75, 1.3, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    q.data.shade_smooth()
    m = mat("#f2b632", 0.95, Sheen_Weight=0.5)
    t = m.node_tree
    uv, ck, mx = t.nodes.new("ShaderNodeTexCoord"), [], None
    for scale, c1, c2 in ((8, "#f4b83a", "#f7e7c4"), (32, "#f4b83a", "#d9502e")):
        n = t.nodes.new("ShaderNodeTexChecker")
        n.inputs["Scale"].default_value, n.inputs["Color1"].default_value, n.inputs["Color2"].default_value = scale, rgb(c1), rgb(c2)
        t.links.new(uv.outputs["UV"], n.inputs["Vector"])
        ck.append(n)
    t.links.new(ck[0].outputs["Color"], node(m, "BSDF_PRINCIPLED").inputs["Base Color"])
    q.data.materials.append(m)
    c = q.modifiers.new("cloth", "CLOTH")
    s, k = c.settings, c.collision_settings
    s.quality, s.mass, s.air_damping, s.time_scale = 12, 0.4, 2.5, 0.62
    s.tension_stiffness = s.compression_stiffness = 18
    s.shear_stiffness, s.bending_stiffness = 6, 0.12
    s.tension_damping = s.compression_damping = s.shear_damping = 12
    k.collision_quality, k.distance_min, k.use_self_collision, k.self_distance_min = 4, 0.008, True, 0.006
    k.friction, k.self_friction = 40, 8
    c.point_cache.frame_start, c.point_cache.frame_end = 1, 200
    q.modifiers.new("thick", "SOLIDIFY").thickness = 0.016
    f = q.modifiers.new("sub", "SUBSURF")
    f.levels = f.render_levels = 1
    light("AREA", (-3.2, -2.6, 3.6), 260, "#ffe2bd", (0.2, 0, 0.5), size=1.3)
    light("AREA", (3.4, -2.4, 2.2), 50, "#bcd8ff", (0.2, 0, 0.5), size=2.5)
    cam = camera(46)

    def step(t):
        aim(cam, (lerp(1.5, 0.75, ease(t, 0, 5)), -4.6, 2.05), (0.18, 0, 0.62))
    return step, 0


# 烟雾体积光
def d3():
    world("#31466e", 0.5)
    light("AREA", (1.5, -3.2, 2.9), 40, "#7f9fd8", (0.3, 0.6, 0.8), size=2)
    wall, dark = mat("#7c6a5c", 0.9), mat("#2c2019", 0.6)
    box((0, 0, -0.05), (7, 5, 0.1), mat("#6b4a33", 0.45))
    box((0, 2.05, 1.6), (7, 0.1, 3.4), wall)
    # 左墙留出一扇窗
    for loc, size in (((-2.6, 0, 0.45), (0.1, 5, 1.1)), ((-2.6, 0, 2.95), (0.1, 5, 0.7)), ((-2.6, -1.6, 1.8), (0.1, 1.9, 1.7)), ((-2.6, 1.5, 1.8), (0.1, 1.3, 1.7))):
        box(loc, size, wall)
    box((0, 0, 3.25), (7, 5, 0.1), wall)
    for y in (0.1,):
        box((-2.58, y, 1.8), (0.09, 0.07, 1.7), dark)
    box((-2.58, 0.1, 1.8), (0.09, 1.5, 0.07), dark)
    box((0.55, 0.45, 0.62), (1.5, 0.9, 0.07), dark, 0.02)
    for x in (-0.1, 1.2):
        for y in (0.1, 0.8):
            box((x, y, 0.3), (0.07, 0.07, 0.6), dark)
    lathe([(0, 0), (0.12, 0), (0.17, 0.05), (0.19, 0.15), (0.17, 0.15), (0.14, 0.06), (0, 0.04)], mat("#b9763a", 0.3, 1.0), loc=(0.3, 0.42, 0.656))
    light("SUN", (-6, 0.25, 3), 95, "#ffd9a0", (0, 0.35, 1.38), angle=0.012)
    haze = box((0.2, 0, 1.6), (5.5, 4, 3.15), wall)
    volume(haze, 0.05, "#ffffff")
    dom = box((0.1, 0.42, 1.92), (3.3, 1.7, 2.4), wall)
    src = ball((0.3, 0.42, 0.87), 0.09, wall, seg=16)
    src.hide_render = True
    f = src.modifiers.new("f", "FLUID")
    f.fluid_type = "FLOW"
    f.flow_settings.flow_type, f.flow_settings.flow_behavior = "SMOKE", "INFLOW"
    f.flow_settings.density, f.flow_settings.temperature = 1.0, 0.9
    d = dom.modifiers.new("d", "FLUID")
    d.fluid_type = "DOMAIN"
    e = d.domain_settings
    e.domain_type, e.resolution_max, e.cache_type = "GAS", 112, "REPLAY"
    e.cache_directory = tempfile.mkdtemp(prefix="smoke-", dir=OUT)
    e.cache_frame_start, e.cache_frame_end = 1, 260
    e.vorticity, e.use_adaptive_domain, e.time_scale = 0.35, False, 0.8
    volume(dom, 14, "#ffffff", True)
    wind = bpy.data.objects.new("w", None)
    S.collection.objects.link(wind)
    wind.location = (0.3, 0.4, 1.6)
    with bpy.context.temp_override(object=wind, active_object=wind, selected_objects=[wind]):
        bpy.ops.object.forcefield_toggle()
    wind.field.type, wind.field.strength, wind.field.size, wind.field.flow = "TURBULENCE", 1.6, 0.7, 0.4
    S.cycles.volume_bounces = 1
    cam = camera(30)

    def step(t):
        aim(cam, (lerp(0.75, 0.45, t / 5), -3.7, 1.55), (0.02, 0.4, 1.45))
    return step, 90


# 毛发特写
def d4():
    world("#241236", 0.35)
    box((0, 3.4, 1), (16, 0.1, 12), mat("#3b1d5c", 0.9))
    skin = mat("#f3925a", 0.8)
    hair = bpy.data.materials.new("hair")
    hair.use_nodes = True
    t = hair.node_tree
    t.nodes.clear()
    h, out = t.nodes.new("ShaderNodeBsdfHairPrincipled"), t.nodes.new("ShaderNodeOutputMaterial")
    h.parametrization = "COLOR"
    h.inputs["Color"].default_value, h.inputs["Roughness"].default_value = rgb("#ee5a1e"), 0.35
    t.links.new(h.outputs[0], out.inputs["Surface"])
    head = ball((0, 0, 0), 1, skin, (1.06, 0.98, 0.94), 64)
    ears = [ball((x, 0.05, 0.86), 0.3, skin, (1, 0.6, 1.1), 32) for x in (-0.66, 0.66)]
    eyes = [ball((x, -0.98, 0.14), 0.17, mat("#0b0710", 0.04), seg=48) for x in (-0.36, 0.36)]
    nose = ball((0, -1.13, -0.13), 0.09, mat("#3a1420", 0.2), (1.3, 0.8, 0.9), 32)
    for i, (o, n) in enumerate(((head, 2600), (ears[0], 450), (ears[1], 450))):
        g = o.vertex_groups.new(name="len")
        for v in o.data.vertices:
            p = o.matrix_basis @ v.co if o is not head else Vector((v.co.x * 1.06, v.co.y * 0.98, v.co.z * 0.94))
            near = min((p - Vector(q)).length for q in ((-0.36, -0.95, 0.14), (0.36, -0.95, 0.14), (0, -1, -0.13)))
            g.add([v.index], lerp(0.3, 1, ease(near, 0.1, 0.5)) if o is head else 0.75, "REPLACE")
        o.data.materials.append(hair)
        m = o.modifiers.new("fur", "PARTICLE_SYSTEM")
        ps, a = m.particle_system, m.particle_system.settings
        ps.seed, ps.vertex_group_length = 7 + i, "len"
        a.type, a.count, a.hair_length, a.hair_step = "HAIR", n, 0.42, 5
        a.child_type, a.rendered_child_count, a.child_percent = "INTERPOLATED", 45, 1
        a.clump_factor, a.roughness_1, a.roughness_endpoint, a.roughness_2 = 0.35, 0.03, 0.07, 0.03
        a.root_radius, a.tip_radius, a.radius_scale, a.material = 0.35, 0.02, 0.012, 2
        a.use_hair_bspline, a.render_step = True, 4
        ps.use_hair_dynamics = True
        c = ps.cloth.settings
        c.quality, c.mass, c.bending_stiffness, c.air_damping, c.bending_damping = 6, 0.12, 0.9, 1.6, 0.6
        ps.point_cache.frame_start, ps.point_cache.frame_end = 1, 220
    rig = bpy.data.objects.new("rig", None)
    S.collection.objects.link(rig)
    for o in (head, *ears, *eyes, nose):
        o.parent = rig
    for sec, yaw, roll in ((0, -0.62, 0.05), (0.7, -0.62, 0.05), (1.9, 0.5, -0.09), (2.9, 0.5, -0.09), (3.9, -0.08, 0.1), (5, -0.08, 0.1)):
        rig.rotation_euler = (0.04, roll, yaw)
        rig.keyframe_insert("rotation_euler", frame=int(sec * FPS) + 41)
    light("AREA", (-2.6, 2.6, 2.4), 420, "#ffd0e8", size=1.2)
    light("AREA", (2.9, 2.3, 1.2), 380, "#7fd4ff", size=1.2)
    light("AREA", (-1.6, -3.6, 2.4), 85, "#fff0dc", size=1.8)
    cam = camera(70, 7.9, 1.6)

    def step(t):
        aim(cam, (0, lerp(-9.4, -8.5, ease(t, 0, 5)), 0.6), (0, 0, 0.24))
    return step, 40


# 微缩城市长镜头
def d5():
    world("#2b3f7a", 0.32)
    r = random.Random(11)
    box((0, 6, -0.05), (30, 40, 0.1), mat("#15181f", 0.13, Specular_IOR_Level=0.8))
    kerb = mat("#6f6a66", 0.8)
    tones = [mat(c, 0.75) for c in ("#c9705a", "#d9b48a", "#8fa6b8", "#b85c4a", "#e2d6c3", "#6d8a86")]
    roof, frame = mat("#3b3a42", 0.7), mat("#efe6d8", 0.6)
    lit, dim, metal = glow("#ffb45c", 3.2), mat("#1a2436", 0.08, 0.2), mat("#23262d", 0.35, 0.8)
    leaf, trunk = mat("#3f7a4a", 0.9), mat("#4a3324", 0.9)

    def panes(v, m):
        if v:
            mesh([p for q in v for p in q], [tuple(range(k * 4, k * 4 + 4)) for k in range(len(v))], m)
    on, off, trims = [], [], []
    for side in (-1, 1):
        for row in range(2):
            y = -3.4
            while y < 17:
                w, dep, floors = r.uniform(0.9, 1.4), 1.1, r.randint(3, 6) + row * 2
                hgt, x0 = floors * 0.32 + 0.24, side * (1.3 + row * 1.9)
                cx, cy = x0 + side * dep / 2, y + w / 2
                box((cx, cy, hgt / 2), (dep, w - 0.05, hgt), r.choice(tones), 0.012, 2)
                box((cx, cy, hgt + 0.02), (dep + 0.07, w, 0.05), roof, 0.008, 2)
                if r.random() < 0.55:
                    tx = cx + side * r.uniform(-0.2, 0.2)
                    lathe([(0, 0), (0.13, 0), (0.13, 0.26), (0.14, 0.27), (0, 0.38)], trunk, 24, (tx, cy, hgt + 0.04))
                n = max(2, int(w / 0.27))
                for fl in range(floors):
                    z = 0.2 + fl * 0.32
                    for k in range(n):
                        c = y + (k + 0.5) * w / n
                        a, b = 0.062, 0.2
                        X = x0 - side * 0.004
                        q = [(X, c - a, z), (X, c + a, z), (X, c + a, z + b), (X, c - a, z + b)]
                        (on if r.random() < 0.42 else off).append(q)
                        trims.append((X - side * 0.008, c, z - 0.012))
                    # 朝镜头的侧墙也开窗
                    for k in range(3):
                        c = x0 + side * (k + 0.6) * dep / 3.2
                        Y = y + 0.021
                        q = [(c - 0.062, Y, z), (c + 0.062, Y, z), (c + 0.062, Y, z + 0.2), (c - 0.062, Y, z + 0.2)]
                        (on if r.random() < 0.4 else off).append(q)
                y += w + (0.05 if r.random() < 0.7 else 0.45)
        box((side * 1.02, 6, 0.03), (0.56, 26, 0.06), kerb, 0.012, 2)
    panes(on, lit)
    panes(off, dim)
    sill = box((0, 0, -5), (0.03, 0.16, 0.018), frame)
    for p in trims:
        o = bpy.data.objects.new("s", sill.data)
        o.location = p
        S.collection.objects.link(o)
    lamps = []
    for k in range(13):
        for side in (-1, 1):
            y, x = -2.6 + k * 1.3 + (0.65 if side > 0 else 0), side * 0.82
            lathe([(0, 0), (0.03, 0), (0.012, 0.05), (0.01, 0.62), (0, 0.63)], metal, 12, (x, y, 0.06))
            box((x - side * 0.07, y, 0.685), (0.17, 0.018, 0.014), metal)
            bulb = glow("#ffcf87", 0)
            ball((x - side * 0.14, y, 0.655), 0.03, bulb, seg=16)
            l = light("POINT", (x - side * 0.14, y, 0.61), 0, "#ffc070", shadow_soft_size=0.03)
            lamps.append((y, node(bulb, "BSDF_PRINCIPLED").inputs["Emission Strength"], l.data))
            if k % 2 == 0:
                ty = y + 0.45
                lathe([(0, 0), (0.02, 0), (0.014, 0.22), (0, 0.23)], trunk, 10, (side * 1.0, ty, 0.06))
                for j in range(5):
                    ball((side * 1.0 + r.uniform(-0.06, 0.06), ty + r.uniform(-0.06, 0.06), 0.34 + r.uniform(-0.05, 0.1)), r.uniform(0.07, 0.11), leaf, seg=12)
    head, tail = glow("#fff3d6", 9), glow("#ff2a1f", 7)
    cars = []
    for k, c in enumerate(("#f2c230", "#d8392f", "#e9e9ea", "#2f8fbf", "#f2c230", "#4fa36b")):
        way = -1 if k % 2 else 1
        rig = bpy.data.objects.new("car", None)
        S.collection.objects.link(rig)
        paint = mat(c, 0.22, Coat_Weight=1.0)
        kids = [box((0, 0, 0.075), (0.2, 0.44, 0.085), paint, 0.03), box((0, -0.02, 0.145), (0.17, 0.24, 0.08), dim, 0.03), box((0, -0.02, 0.187), (0.15, 0.2, 0.012), paint, 0.005)]
        kids += [box((x, 0.221, 0.08), (0.04, 0.008, 0.022), head) for x in (-0.065, 0.065)] + [box((x, -0.221, 0.08), (0.04, 0.008, 0.02), tail) for x in (-0.065, 0.065)]
        for x in (-0.09, 0.09):
            for y in (-0.13, 0.13):
                wheel = ball((x, y, 0.04), 0.04, roof, (0.4, 1, 1), 16)
                kids.append(wheel)
        for o in kids:
            o.parent = rig
        rig.rotation_euler.z = 0 if way > 0 else math.pi
        cars.append((rig, way, -1.2 + k * 2.3))
    stripe = mat("#d9d4c8", 0.6)
    for k in range(28):
        box((0, -4 + k * 0.7, 0.001), (0.03, 0.32, 0.004), stripe)
    cam = camera(42, 2.6, 0.45)

    def step(t):
        k = t / 5
        y = lerp(-5.3, -2.7, ease(t, -1, 6))
        aim(cam, (lerp(-0.42, 0.3, k), y, lerp(1.35, 0.62, ease(t, 0, 5))), (0.05, y + 4.2, 0.42))
        cam.data.dof.focus_distance = 2.75
        for ly, bulb, l in lamps:
            on_at = 0.5 + (ly + 2.6) * 0.21
            p = clamp((t - on_at) / 0.16)
            bulb.default_value, l.energy = 28 * p, 2.6 * p
        for rig, way, y0 in cars:
            rig.location = (0.24 * way, y0 + way * t * 0.42, 0)
    return step, 0


main()
