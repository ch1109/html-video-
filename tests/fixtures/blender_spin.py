"""Blender 示例素材脚本（tests 与文档用）：立体字绕 Z 轴转半圈，透明背景 PNG 序列。
参数（"--" 之后）：--out <目录> [--frames 12] [--text AVS] [--color DF3628] [--size 540]"""
import math
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
opt = dict(zip(argv[::2], argv[1::2]))
out, frames = opt["--out"], int(opt.get("--frames", 12))
size, hexc = int(opt.get("--size", 540)), opt.get("--color", "DF3628")
rgb = [int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4)]

sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.object.text_add()
t = bpy.context.object
t.data.body, t.data.extrude, t.data.align_x, t.data.align_y = opt.get("--text", "AVS"), 0.12, "CENTER", "CENTER"
m = bpy.data.materials.new("m")
m.use_nodes = True
m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*[c ** 2.2 for c in rgb], 1)  # sRGB→线性
t.data.materials.append(m)
t.rotation_euler = (math.pi / 2, 0, 0)
bpy.ops.object.camera_add(location=(0, -5, 0), rotation=(math.pi / 2, 0, 0))
sc.camera = bpy.context.object
bpy.ops.object.light_add(type="AREA", location=(2, -3, 3))
bpy.context.object.data.energy = 500
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x = sc.render.resolution_y = size
sc.render.film_transparent = True
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
for i in range(frames):
    t.rotation_euler[2] = math.pi * i / max(1, frames - 1) - math.pi / 2 * 0.5
    sc.render.filepath = f"{out}/f{i + 1:04d}.png"
    bpy.ops.render.render(write_still=True)
