"""几种条目的写法，第二轮起共用。make(pic) 返回 old、new、shot、demo、words。"""

REAL = "真实照片，自然颜色，没有插画感。"


def make(pic):
    def old(target, name, look, a, b, why, check, trap):
        """已有风格补两张真实示例：同一种画法，两个不同主体。a、b 是（主体，画面）。"""
        return {"target": target, "name": name, "say": "两张图用同一种画法，主体和地点完全不同。按各自的画面描述做，不要把一张改成另一张。",
                "why": why, "check": check, "trap": trap,
                "files": [pic(k, "example", s, f"{look}。画面内容：{w}") for k, (s, w) in zip("ab", (a, b))]}

    def new(name, sub, say, look, a, b, why, check, trap):
        """新增画风：两个不同主体。"""
        x = old("", name, look, a, b, why, check, trap)
        x.pop("target")
        return {**x, "sub": sub, "say": say}

    def shot(name, sub, say, names, scene, one, two, first, why, check, trap, roles=("example", "example"), ratios=("16:9", "16:9")):
        """同一场景的两张对照。"""
        return {"name": name, "sub": sub, "say": say, "why": why, "check": check, "first": first, "trap": trap,
                "files": [pic(k, r, n, f"{REAL}场景：{scene}。这一张：{w}", q) for k, r, n, w, q in zip("ab", roles, names, (one, two), ratios)]}

    def demo(name, sub, say, scene, how, why, check, trap):
        return {"name": name, "sub": sub, "say": say, "why": why, "check": check, "how": how, "trap": trap,
                "files": [{"key": "h", "role": "video", "ext": "html", "subject": name, "prompt": scene}]}

    def words(name, sub, say, how, trap):
        return {"name": name, "sub": sub, "say": say, "how": how, "trap": trap, "files": []}

    return old, new, shot, demo, words
