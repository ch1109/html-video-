"""S8 样例：黄铜立体字「动效」+ 朱红圆环，镜头缓推、字体半转定格，透明背景 PNG 序列。
参数（"--" 之后）：--out <目录> --font <OFL 字体绝对路径> [--frames 60] [--size 960x540]"""
import math
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
opt = dict(zip(argv[::2], argv[1::2]))
out, frames = opt["--out"], int(opt.get("--frames", 60))
w, h = (int(x) for x in opt.get("--size", "960x540").split("x"))


def lin(hexc):
    return tuple((int(hexc[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)


def material(name, hexc, metallic, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(hexc)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    return m


def ease(t):  # 三次缓出
    return 1 - (1 - t) ** 3


sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

bpy.ops.object.text_add()
txt = bpy.context.object
txt.data.font = bpy.data.fonts.load(opt["--font"])
txt.data.body, txt.data.size = "动效", 1.7
txt.data.extrude, txt.data.bevel_depth, txt.data.bevel_resolution = 0.16, 0.006, 2
txt.data.align_x, txt.data.align_y = "CENTER", "CENTER"
txt.data.materials.append(material("brass", "C8A86B", 1.0, 0.18))
txt.rotation_euler = (math.pi / 2, 0, 0)

bpy.ops.mesh.primitive_torus_add(major_radius=1.3, minor_radius=0.045, location=(0, 0.4, 0),
                                 rotation=(math.pi / 2, 0, 0))
ring = bpy.context.object
ring.data.materials.append(material("vermilion", "DF3628", 0.2, 0.35))

bpy.ops.object.camera_add(rotation=(math.pi / 2, 0, 0))
cam = bpy.context.object
sc.camera = cam
bpy.ops.object.light_add(type="AREA", location=(2.5, -3, 3))
bpy.context.object.data.energy, bpy.context.object.data.size = 700, 3
bpy.ops.object.light_add(type="AREA", location=(-3, -1, -1))
bpy.context.object.data.energy = 220
sc.world = sc.world or bpy.data.worlds.new("w")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs["Color"].default_value = lin("EFE9DC")
sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.4

sc.render.engine = "BLENDER_EEVEE"
sc.eevee.taa_render_samples = 32
sc.render.resolution_x, sc.render.resolution_y = w, h
sc.render.film_transparent = True
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
for i in range(frames):
    t = ease(i / max(1, frames - 1))
    txt.rotation_euler[2] = math.radians(-75) * (1 - t)            # 字从侧面转正
    ring.rotation_euler[0] = math.pi / 2 + math.radians(80) * (1 - t)  # 圆环从平躺立起，套住字
    ring.rotation_euler[2] = math.radians(35) * (1 - t)
    cam.location = (0, -8.4 + 1.0 * t, 0.3 * (1 - t))
    sc.render.filepath = f"{out}/f{i + 1:04d}.png"
    bpy.ops.render.render(write_still=True)
