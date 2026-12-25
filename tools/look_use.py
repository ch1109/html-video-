"""把一条资产真正用起来（S31）：个人变体、原始模板副本、导出、主题适配。只复用已有源码和参数，不重新生成画面。"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import shutil
import threading
from pathlib import Path
from typing import Any

from tools import look_library as lib, look_recommend as rec, look_samples as smp

LookError = lib.LookError
_RENDER = threading.Lock()  # 本机一次只导出一条，避免抢占


def _setup(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    """统一校验一次试演的设置：参数、画幅、时长。返回只含改动过的参数。"""
    aid = lib._check_id(b.get("id"))
    from tools import look_prompts
    shown = look_prompts.subject(root, aid)["shown"]
    m = smp.manifest(root, shown)
    raw = b.get("params") or {}
    clean = smp.clean_params(m, raw)
    aspect = b.get("aspect") or m["aspects"][0]
    if aspect not in m["aspects"]:
        raise LookError("INVALID_PARAM", f"这条没有 {aspect} 的版式")
    dur = b.get("duration")
    if dur is not None and (type(dur) not in (int, float) or not 1 <= dur <= 60):
        raise LookError("INVALID_PARAM", "时长须在 1 到 60 秒之间")
    base = {p["key"]: p.get("default") for p in m.get("params") or []}
    return {"id": aid, "shown": shown, "m": m, "params": {k: v for k, v in clean.items() if v != base[k]}, "aspect": aspect, "duration": None if dur in (None, m["duration"]) else float(dur)}


# ---------------------------------------------------------------- 个人变体

def _vdir(root: Path) -> Path:
    return lib.base(root) / "variants"


def variants(root: Path, aid: str | None = None) -> list[dict[str, Any]]:
    rows = [lib.read_json(f) for f in sorted(_vdir(root).glob("V*.json"), key=lambda p: int(p.stem[1:]))]
    return [r for r in rows if r and (aid is None or r["asset"].split("@")[0] == aid)]


def save_variant(root: Path, b: dict[str, Any]) -> dict[str, Any]:
    s = _setup(root, b)
    name = str(b.get("name") or "").strip()[:40]
    if not name:
        raise LookError("INVALID_FIELD", "给变体起个名字")
    with lib.lock(root):
        vid = b.get("variantId")
        if vid:
            if not re.fullmatch(r"V\d{3,5}", vid) or not (_vdir(root) / f"{vid}.json").is_file():
                raise LookError("VARIANT_NOT_FOUND", "没有找到这个变体", 404)
        else:
            vid = f"V{1 + max([int(p.stem[1:]) for p in _vdir(root).glob('V*.json')], default=0):03}"
        old = lib.read_json(_vdir(root) / f"{vid}.json", {}) or {}
        row = {"id": vid, "name": name, "asset": f"{s['id']}@{lib.get(root, s['id'])['revision']}", "sampleSha": s["m"].get("sha") or lib.sample_sha(root, s["shown"]),
               "params": s["params"], "aspect": s["aspect"], "duration": s["duration"], "at": old.get("at") or lib.now(), "updatedAt": lib.now()}
        lib._cache._atomic_write_json(_vdir(root) / f"{vid}.json", row)
        return row


def drop_variant(root: Path, vid: str) -> dict[str, Any]:
    if not re.fullmatch(r"V\d{3,5}", vid or ""):
        raise LookError("INVALID_ID", "变体编号无效")
    with lib.lock(root):
        (_vdir(root) / f"{vid}.json").unlink(missing_ok=True)
    return {"ok": True}


# ---------------------------------------------------------------- 原始模板副本

def _font(name: str, text: str) -> str:
    """只留用到的字，几十 KB 即可离线显示。"""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    font = TTFont(smp.ROOT / "media/fonts" / name)
    opt = subset.Options()
    opt.layout_features, opt.name_IDs, opt.notdef_outline = ["*"], [1, 2], True
    sub = subset.Subsetter(opt)
    sub.populate(text=text)
    sub.subset(font)
    buf = io.BytesIO()
    font.save(buf)
    return base64.b64encode(buf.getvalue()).decode()


def single_file(root: Path, s: dict[str, Any]) -> str:
    """一个文件就能离线播放和逐帧导出的副本。用的是同一份源码，不经过提示词。"""
    w, h = smp.SIZES[s["aspect"]]
    page = smp.html(root, s["shown"], params=s["params"], width=w, height=h, duration=s["duration"], fonts="FONT:", assets="ASSET:")
    chars = "".join(sorted(set(page) | set(map(chr, range(32, 127))) | set("，。、；：？！“”‘’（）《》—…·0123456789")))
    for f in ("NotoSansSC-Regular.otf", "NotoSansSC-Black.otf"):
        page = page.replace(f"FONT:{f}", f"data:font/otf;base64,{_font(f, chars)}")
    for f in set(re.findall(r"FONT:(open/[\w.-]+)", page)):
        page = page.replace(f"FONT:{f}", f"data:font/ttf;base64,{_font(f, chars)}")
    if "ASSET:" in page:
        folder = lib.base(root) / "samples" / s["shown"] / "assets"
        kinds = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
        files = {f.name: f"data:{kinds[f.suffix]};base64,{base64.b64encode(f.read_bytes()).decode()}" for f in folder.glob("*") if f.suffix in kinds} if folder.is_dir() else {}
        # 素材在运行时按文件名取：换成内嵌数据表
        page = page.replace("(p) => cfg.assetBase + p", f"(p) => ({json.dumps(files)})[p] || p") if files else page
    dur = s["duration"] or s["m"]["duration"]
    play = f"""<script>/* 直接打开时循环播放；网址带 ?export=1 时只听 window.seekTo(秒) */
addEventListener("load", () => {{ if (new URLSearchParams(location.search).has("export")) return; const t0 = performance.now(), W = {w}, H = {h}, fit = () => {{ const k = Math.min(innerWidth / W, innerHeight / H); Object.assign(document.getElementById("stage").style, {{ transform: `translate(${{(innerWidth - W * k) / 2}}px, ${{(innerHeight - H * k) / 2}}px) scale(${{k}})`, transformOrigin: "0 0" }}); }}; fit(); addEventListener("resize", fit);
  const go = (n) => {{ if (window.__ready) window.seekTo(((n - t0) / 1000) % {dur}); requestAnimationFrame(go); }}; requestAnimationFrame(go); }});</script>"""
    return page.replace("</body>", play + "</body>")


def clone(root: Path, project: Path | None, b: dict[str, Any], *, by: str = "user") -> dict[str, Any]:
    s = _setup(root, b)
    a = lib.get(root, s["id"])
    text = single_file(root, s)
    conf = {"from": f"{s['id']}@{a['revision']}", "name": a["name"], "shown": s["shown"], "params": {k: v for k, v in s["params"].items() if not str(v).startswith("data:")},
            "aspect": s["aspect"], "duration": s["duration"] or s["m"]["duration"], "sampleSha": s["m"].get("sha") or lib.sample_sha(root, s["shown"]), "by": by, "at": lib.now()}
    if project is None:
        return {"filename": f"{a['name']}-{s['id']}.html", "html": text, **conf}
    from tools import look_resolve
    look_resolve._writable(project)
    out = Path(project) / "assets" / "look"
    n = 1 + max([int(p.name.rsplit("-", 1)[1]) for p in out.glob(f"{s['id']}-*") if p.name.rsplit("-", 1)[1].isdigit()], default=0)
    folder = out / f"{s['id']}-{n}"
    folder.mkdir(parents=True)
    (folder / "index.html").write_text(text, encoding="utf-8")
    lib._cache._atomic_write_json(folder / "look.json", conf)
    src = lib.base(root) / "samples" / s["shown"]
    if src.is_dir():
        for f in ("sample.js", "effect.js", "manifest.json"):
            if (src / f).is_file():
                shutil.copyfile(src / f, folder / f)
    else:
        from tools import look_sketch
        (folder / "sample.js").write_text(look_sketch.blocks(root)[s["shown"]]["code"] + "\n", encoding="utf-8")
    rel, sound = folder.relative_to(root).as_posix(), ""
    if (name := s["m"].get("audio")) and s["duration"] in (None, s["m"]["duration"]):  # 改过时长，原来的配乐就对不上了，不带
        shutil.copyfile(src / "assets" / name, folder / name)
        conf["audio"], sound = name, f" --audio {rel}/{name}"
        lib._cache._atomic_write_json(folder / "look.json", conf)
    return {"path": rel, "url": f"/files/{rel}/index.html", "usage": f"逐帧导出：node tools/export_html_video.mjs --html {rel}/index.html --out 输出.mp4 --duration {conf['duration']}{sound}", **conf}


def export(root: Path, project: Path | None, b: dict[str, Any]) -> dict[str, Any]:
    """按当前设置导出视频，与预览同一份代码。放进作品时只写 previews，不算作品版本。"""
    s = _setup(root, b)
    w, h = smp.SIZES[s["aspect"]]
    key = hashlib.sha256(json.dumps([s["shown"], s["params"], s["aspect"], s["duration"], s["m"].get("sha") or lib.sample_sha(root, s["shown"])], sort_keys=True).encode()).hexdigest()[:12]
    folder = Path(project) / "previews/look" if project else Path(root) / "previews/look"
    out = folder / f"{s['id']}-{key}.mp4"
    if not out.is_file():
        if not _RENDER.acquire(timeout=1):
            raise LookError("BUSY", "正在导出另一条，请稍后再试", 409)
        try:
            folder.mkdir(parents=True, exist_ok=True)
            tmp = out.with_name(out.stem + ".part.mp4")
            smp.render(root, s["shown"], tmp, params=s["params"], width=w, height=h, duration=s["duration"])
            tmp.replace(out)
        finally:
            _RENDER.release()
    return {"url": f"/files/{out.relative_to(root).as_posix()}", "path": out.relative_to(root).as_posix(), "width": w, "height": h, "duration": s["duration"] or s["m"]["duration"], "bytes": out.stat().st_size}


# ---------------------------------------------------------------- 主题适配

def suit(root: Path, aid: str, text: str) -> dict[str, Any]:
    """这段内容适不适合用它、放在哪一段。本机规则：标签、日常说法、信息量，不是大模型判断。"""
    text = str(text or "").strip()[:4000]
    if len(text) < 4:
        raise LookError("INVALID_FIELD", "写一句主题，或贴上脚本")
    every = lib.load_all(root)
    a, spec, f = every[lib._check_id(aid)] if aid in every else lib.get(root, aid), {}, rec.facets(root).get(aid) or {}
    spec = a.get("spec") or {}
    if a["kind"] == "effect" and not f:
        f = rec.facets(root).get(a.get("exampleStyle") or "") or {}
    it = rec.parse(text)
    ok, warn, score = [], [], 0
    if c := set(it["contents"]) & set(f.get("contents") or []):
        ok.append(f"内容对得上：{'、'.join(sorted(c))}")
        score += 2
    elif it["contents"] and f.get("contents"):
        warn.append(f"它常用于{'、'.join(f['contents'])}，你的内容更像{'、'.join(it['contents'][:3])}")
        score -= 1
    if m := set(it["moods"]) & set(f.get("moods") or []):
        ok.append(f"感觉对得上：{'、'.join(sorted(m))}")
        score += 1
    hit = next((r for r in rec.meaning(root, text, every, kinds=aid[0]) if r["id"] == aid), None)
    if hit:
        ok += [w for w in hit["why"] if not w.startswith("说明里")][:1]
        score += 1
    if clash := rec.asset_concepts(a) & set(it["avoid"]):
        warn.append(f"你说不要{'、'.join(sorted(clash))}，它正好用到了")
        score -= 4
    lines = [x.strip() for x in re.split(r"[。！？!?\n；;]+", text) if x.strip()]
    long = [x for x in lines if len(x) > 24]
    if f.get("density") == 1 and len(long) >= 2:
        warn.append("它一次只适合放一句短话，长句要先提炼，或拆成几镜")
        score -= 1
    if re.search(r"\d", text) and "数据" in (f.get("contents") or []):
        ok.append("内容里有数字，可以直接用作画面主体")
        score += 1
    # 位置：把每句与这条资产的说明比对，再看它自己适合的叙事阶段
    own = rec._index(root, every)["docs"][aid]
    stage = str((spec.get("fit") or {}).get("stage") or "")
    rows = []
    for k, x in enumerate(lines[:60]):
        g = rec._bigrams(rec.FILLER.sub(" ", x))
        v = sum(own.get(q, 0) for q in g) / (len(g) ** 0.5 or 1)
        v += 0.8 * (k == 0 and bool(re.search("开场|开头|片头", stage))) + 0.8 * (k == len(lines) - 1 and bool(re.search("结尾|收尾|片尾", stage))) + 0.5 * (0 < k < len(lines) - 1 and bool(re.search("中段|主体|论证|展开", stage))) + 0.5 * bool(re.search(r"\d", x) and "数据" in (f.get("contents") or []))
        rows.append((v, k, x))
    rows.sort(reverse=True)
    spots = [{"n": k + 1, "text": x[:60], "strong": v > 1.5} for v, k, x in rows[:2] if v > 0.4]
    verdict = "fit" if score >= 2 and not any("不要" in w for w in warn) else "poor" if score <= -1 else "maybe"
    ask = (f"请判断「{a['name']}」适不适合下面的内容，并给出改编方案：用在哪一句、画面里放什么、动作怎么对应内容、停留多久、哪些部分不要用它。不适合就直说，并推荐替代。\n\n"
           f"这个效果：{spec.get('oneLine') or a.get('visual') or a.get('action')}\n不能丢：{'；'.join((spec.get('core') or [])[:4])}\n不适合：{'；'.join((spec.get('unfit') or [])[:3])}\n\n我的内容：\n{text}")
    from tools import look_resolve
    ask = look_resolve.filled(root, {**a, "spec": {"strategy": ask}})["spec"]["strategy"]
    return {"verdict": verdict, "ok": ok, "warn": warn, "spots": spots, "seconds": (spec.get("fit") or {}).get("seconds") or "", "ask": ask, "basis": "本机规则匹配，不是大模型判断"}
