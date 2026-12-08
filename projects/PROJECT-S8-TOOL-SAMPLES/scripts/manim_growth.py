"""S8 样例：坐标轴 + 指数增长曲线 + 追踪点 + 中文标注与公式，透明背景。
字体目录由 tools/manim_clip.py 通过环境变量 AVS_FONTS_DIR 提供（仓库 media/fonts）。"""
import os
from pathlib import Path

from manim import (DOWN, LEFT, RIGHT, UP, Axes, Create, Dot, FadeIn, MathTex, MoveAlongPath, Scene, Text,
                   Write, register_font, rate_functions)

FONTS = Path(os.environ["AVS_FONTS_DIR"])
INK, PAPER, VERMILION, BRASS = "#0A0D12", "#EFE9DC", "#DF3628", "#C8A86B"


class Growth(Scene):
    def construct(self):
        ax = Axes(x_range=[0, 5, 1], y_range=[0, 32, 8], x_length=8, y_length=4.2,
                  axis_config={"color": PAPER, "stroke_width": 4, "include_tip": False, "stroke_opacity": 0.9}).shift(DOWN * 0.4)
        curve = ax.plot(lambda x: 2 ** x, x_range=[0, 5], color=VERMILION, stroke_width=7)
        with register_font(str(FONTS / "NotoSansSC-Black.otf")):
            title = Text("复利增长", font="Noto Sans SC", weight="HEAVY", font_size=52, color=PAPER).to_corner(UP + LEFT)
        with register_font(str(FONTS / "NotoSansSC-Regular.otf")):
            xl = Text("年份", font="Noto Sans SC", font_size=26, color=PAPER).next_to(ax.x_axis, DOWN, buff=0.25)
            yl = Text("本金倍数", font="Noto Sans SC", font_size=26, color=PAPER).next_to(ax.y_axis, UP, buff=0.2)
        eq = MathTex(r"y = 2^{x}", font_size=84, color=PAPER).move_to(ax.c2p(1.6, 24))
        dot = Dot(ax.c2p(0, 1), radius=0.11, color=BRASS)
        self.play(FadeIn(title, shift=UP * 0.2), Create(ax), run_time=0.8)
        self.play(FadeIn(xl), FadeIn(yl), run_time=0.3)
        self.play(Create(curve), MoveAlongPath(dot, curve), run_time=1.6, rate_func=rate_functions.ease_in_out_cubic)
        self.play(Write(eq), run_time=0.6)
        self.wait(0.4)  # Manim 不渲染动画终点帧，结尾停一下才能定格完整画面
