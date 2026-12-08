"""Manim 示例素材脚本（tests 与文档用）：中文标题（Pango + 仓库 OFL 字体）+ LaTeX 公式 + ctex 中文公式注释，透明背景。
字体目录由 tools/manim_clip.py 通过环境变量 AVS_FONTS_DIR 提供（仓库 media/fonts）。"""
import os
from pathlib import Path

from manim import DOWN, UP, Create, FadeIn, MathTex, Scene, Tex, TexTemplate, Text, Write, register_font

FONT = Path(os.environ["AVS_FONTS_DIR"]) / "NotoSansSC-Black.otf"
ZH = TexTemplate(tex_compiler="xelatex", output_format=".xdv")
ZH.add_to_preamble(r"\usepackage[UTF8]{ctex}")
ACCENT = "#DF3628"


class Formula(Scene):
    def construct(self):
        with register_font(str(FONT)):
            title = Text("勾股定理", font="Noto Sans SC", weight="HEAVY", font_size=56).to_edge(UP)
        eq = MathTex(r"a^2 + b^2 = c^2", font_size=96, color=ACCENT)
        note = Tex(r"直角三角形三边关系", tex_template=ZH, font_size=40).next_to(eq, DOWN)
        self.play(FadeIn(title), run_time=0.3)
        self.play(Write(eq), run_time=0.6)
        self.play(Create(note), run_time=0.3)
        self.wait(0.2)  # Manim 不渲染动画 alpha=1 的终点帧，结尾停一下才能定格完整画面
