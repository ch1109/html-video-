#!/usr/bin/env python3
"""S12 独立 HTML 作品包：把某个版本做成双击即播、离线、可读可改的单个 HTML 文件。

用法：
    html_package.py export --project projects/<ID> [--version v002] [--full-fonts]   # 构建 + 验证 + 登记
    html_package.py verify --project projects/<ID> --version v002                     # 重新验证已导出的包

- 支持 html-director（output_video.html）与 hyperframes（经 HyperFrames 自带 bundleToSingleHtml 内联运行时与子合成）；
  remotion 报 ENGINE_UNSUPPORTED。
- 版本绑定：工程当前指纹须等于该版本渲染时的 compositionFingerprint，否则 VARIANT_STALE。
- 内嵌方式：外部 CSS / JS 原样内联（可读）；字体按实际用到的字子集化为 WOFF2，以 data URL 写进 @font-face；
  图片以 data URL 就地内嵌；作品 fetch 的 JSON 放进 <head> 的数据块并由只读垫片返回；音频转 AAC 放在文件末尾的播放器里。
- 验证：无头 Chrome 断网打开 file://，拦截一切外部请求；逐幕定位截图，与源工程同一时刻的无损截图比较 SSIM（主判据），
  并与同版本 MP4 对应帧比较（发现版本错配）；
  扫描本机路径；检查播放器能走时。结果写 checks/html-package-<版本>.json，并登记到导出条目的 packages。
"""
from __future__ import annotations

import argparse
import base64
import html as html_lib
import io
import json
import mimetypes
import re
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import alpha as alpha_tool  # noqa: E402
from tools import check_output  # noqa: E402
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._privacy import privacy_env  # noqa: E402
from tools.engines import html_director  # noqa: E402
from tools.engines import registry as engine_registry  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HELPER = ROOT / "tools" / "html_package.mjs"
PLAYER_JS = ROOT / "tools" / "runtime" / "avs_player.js"
PLAYER_CSS = ROOT / "tools" / "runtime" / "avs_player.css"
SUPPORTED = ("html-director", "hyperframes")
SSIM_MIN_SOURCE = 0.99  # 包内截图 vs 源工程同一时刻的无损截图：应逐像素一致（真实任务实测 1.0）
SSIM_MIN_MP4 = 0.90     # 包内截图 vs 同版本 MP4 帧：只用来发现版本错配；颗粒质感的作品因压缩只有 ~0.975（ADR-015）
SIZE_REVIEW = 30 << 20   # 超过 30 MB 待复核
SIZE_FAIL = 100 << 20    # 超过 100 MB 判失败
FONT_EXTS = {".otf", ".ttf", ".woff", ".woff2"}
AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".ogg"}
# 静态扫描只记录、不判失败的网址：XML 命名空间、库许可证注释、运行时内部占位
URL_ALLOW = re.compile(r"^https?://(www\.w3\.org/|gsap\.com|greensock\.com|localhost[:/]|local\.invalid)")

_LINK_CSS = re.compile(r"<link\b[^>]*\brel=[\"']?stylesheet[\"']?[^>]*>", re.I)
_HREF = re.compile(r"\bhref=([\"'])(.*?)\1", re.I)
_SCRIPT_SRC = re.compile(r"<script\b([^>]*?)\bsrc=([\"'])(.*?)\2([^>]*)>\s*</script>", re.I | re.S)
_STYLE_BLOCK = re.compile(r"(<style\b[^>]*>)(.*?)(</style>)", re.I | re.S)
_CSS_URL = re.compile(r"url\(\s*([\"']?)([^\"')]+)\1\s*\)", re.I)
_MEDIA_SRC = re.compile(r"(<(?:img|audio|video|source)\b[^>]*?\bsrc=)([\"'])(.*?)\2", re.I | re.S)
_JSON_LIT = re.compile(r"([\"'`])([A-Za-z0-9_./-]+\.json)\1")
_PATH_LIT = re.compile(r"[\"'`]((?:\./)?(?:[A-Za-z0-9_.-]+/)+[A-Za-z0-9_.-]*)")  # 字面量开头的路径（含模板字符串前缀）
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"}


class PackageError(Exception):
    def __init__(self, code: str, message: str, next_action: str | None = None):
        super().__init__(message)
        self.code, self.message, self.next_action = code, message, next_action


# ---------------------------------------------------------------- 版本与绑定

def _load(project: Path) -> dict:
    try:
        return json.loads((project / "project.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise PackageError("PROJECT_INVALID", f"读不到有效的 project.json：{exc}") from exc


def pick_export(proj: dict, version: str | None) -> dict:
    exports = [e for e in proj.get("exports") or [] if e.get("version")]
    if not exports:
        raise PackageError("VERSION_NOT_FOUND", "项目还没有导出版本", "先 project.render 渲染出版本")
    if version is None:
        return exports[-1]
    exp = next((e for e in exports if e["version"] == version), None)
    if exp is None:
        raise PackageError("VERSION_NOT_FOUND", f"没有版本 {version}（现有 {[e['version'] for e in exports]}）")
    return exp


def check_binding(project: Path, proj: dict, exp: dict) -> None:
    engine = proj.get("engine", "hyperframes")
    if engine not in SUPPORTED:
        raise PackageError("ENGINE_UNSUPPORTED", f"{engine} 作品不是网页，不能做成 HTML 作品包",
                           "改用 MP4 或透明母版 MOV 交付")
    if not engine_registry.get(engine).matches_fingerprint(project, exp.get("compositionFingerprint")):
        raise PackageError("VARIANT_STALE", f"工程在 {exp['version']} 渲染之后改过，作品包会与该版本成片不一致",
                           "先 project.render 渲染新版本，再对新版本导出作品包")


# ---------------------------------------------------------------- 资源内联

def _data_url(data: bytes, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def _is_local(ref: str) -> bool:
    """相对文件引用才内联；协议、片段（#id 及其编码 %23）、本工具的字体占位都跳过。"""
    return not re.match(r"^(?:[a-z][a-z0-9+.-]*:|//|#|%23|__AVS_FONT_)", ref, re.I)


class Inliner:
    """把相对引用解析为项目内文件并内联；越界或缺失的引用记为错误。"""

    def __init__(self, project: Path, base: Path):
        self.project = project.resolve()
        self.base = base.resolve()
        self.fonts: dict[str, Path] = {}      # 占位符 → 字体文件
        self.audio: list[Path] = []
        self.rewrites: list[str] = []
        self.errors: list[str] = []
        self.external: list[str] = []

    def resolve(self, ref: str, rel_to: Path | None = None) -> Path | None:
        clean = html_lib.unescape(ref.split("#")[0].split("?")[0])
        f = ((rel_to or self.base) / clean).resolve()
        if not f.is_relative_to(self.project) or not f.is_file():
            self.errors.append(f"引用 {ref} 不存在或在项目目录之外")
            return None
        return f

    def _rel(self, f: Path) -> str:
        return f.relative_to(self.project).as_posix()

    def css_urls(self, css: str, rel_to: Path | None = None) -> str:
        def sub(m: re.Match) -> str:
            ref = m.group(2).strip()
            if not _is_local(ref):
                if re.match(r"^(https?:)?//", ref, re.I):
                    self.external.append(ref)
                return m.group(0)
            f = self.resolve(ref, rel_to)
            if f is None:
                return m.group(0)
            if f.suffix.lower() in FONT_EXTS:
                key = f"__AVS_FONT_{len(self.fonts)}__"
                for k, v in self.fonts.items():
                    if v == f:
                        key = k
                        break
                self.fonts[key] = f
                self.rewrites.append(f"字体 {self._rel(f)} → 子集化 WOFF2（data URL）")
                return f"url({key})"
            mime = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
            self.rewrites.append(f"CSS 资源 {self._rel(f)} → data URL")
            return f"url({_data_url(f.read_bytes(), mime)})"
        return _CSS_URL.sub(sub, css)

    def run(self, doc: str) -> str:
        def link(m: re.Match) -> str:
            hm = _HREF.search(m.group(0))
            if not hm or not _is_local(hm.group(2)):
                if hm:
                    self.external.append(hm.group(2))
                return m.group(0)
            f = self.resolve(hm.group(2))
            if f is None:
                return m.group(0)
            self.rewrites.append(f"样式表 {self._rel(f)} → 内联 <style>")
            css = self.css_urls(f.read_text(encoding="utf-8"), f.parent)
            return f'<style data-avs-src="{html_lib.escape(self._rel(f))}">\n{css}\n</style>'
        doc = _LINK_CSS.sub(link, doc)

        def script(m: re.Match) -> str:
            ref = m.group(3)
            if not _is_local(ref):
                self.external.append(ref)
                return m.group(0)
            f = self.resolve(ref)
            if f is None:
                return m.group(0)
            attrs = (m.group(1) + m.group(4)).strip()
            self.rewrites.append(f"脚本 {self._rel(f)} → 内联 <script>")
            js = re.sub(r"</(script)", r"<\\/\1", f.read_text(encoding="utf-8"), flags=re.I)
            return f'<script data-avs-src="{html_lib.escape(self._rel(f))}"{" " + attrs if attrs else ""}>\n{js}\n</script>'
        doc = _SCRIPT_SRC.sub(script, doc)

        doc = _STYLE_BLOCK.sub(lambda m: m.group(1) + self.css_urls(m.group(2)) + m.group(3), doc)
        doc = re.sub(r"(\bstyle=)([\"'])(.*?)\2", lambda m: m.group(1) + m.group(2) + self.css_urls(m.group(3)) + m.group(2),
                     doc, flags=re.S)

        def media(m: re.Match) -> str:
            ref = m.group(3)
            if not _is_local(ref):
                if re.match(r"^(https?:)?//", ref, re.I):
                    self.external.append(ref)
                return m.group(0)
            f = self.resolve(ref)
            if f is None:
                return m.group(0)
            if f.suffix.lower() in AUDIO_EXTS:  # 作品自带的音轨交给播放器统一播放，避免两路声音
                self.audio.append(f)
                self.rewrites.append(f"音频 {self._rel(f)} → 由播放器播放（AAC，文件末尾）")
                return m.group(1) + m.group(2) + m.group(2) + ' data-avs-audio="moved"'
            mime = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
            self.rewrites.append(f"媒体 {self._rel(f)} → data URL")
            return m.group(1) + m.group(2) + _data_url(f.read_bytes(), mime) + m.group(2)
        return _MEDIA_SRC.sub(media, doc)

    def dynamic_images(self, doc: str) -> dict[str, str]:
        """脚本运行时按路径加载的图片（如模板字符串拼出的序列帧 assets/broll-frames/f-${i}.jpg）：
        字面量是已存在的图片文件，或以已存在目录开头时取该目录下全部图片。返回 相对路径 → data URL。"""
        found: dict[str, Path] = {}
        for lit in _PATH_LIT.findall(doc):
            rel = lit[2:] if lit.startswith("./") else lit
            target = (self.base / rel).resolve()
            if not target.is_relative_to(self.project):
                continue
            if target.is_file() and target.suffix.lower() in IMAGE_EXTS:
                found[rel] = target
            elif not target.exists():
                d = (self.base / rel.rsplit("/", 1)[0]).resolve()
                if d.is_dir() and d.is_relative_to(self.project) and d != self.base:
                    for f in sorted(d.iterdir()):
                        if f.is_file() and f.suffix.lower() in IMAGE_EXTS:
                            found[f.relative_to(self.base).as_posix()] = f
        out = {}
        for rel, f in found.items():
            out[rel] = _data_url(f.read_bytes(), mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        if out:
            dirs = sorted({r.rsplit("/", 1)[0] for r in out})
            self.rewrites.append(f"脚本运行时加载的图片 {len(out)} 张（{', '.join(dirs[:4])}）→ <head> 图片表（src 垫片）")
        return out

    def json_data(self, doc: str) -> dict[str, Any]:
        """作品里以字符串字面量出现、且在项目里存在的 .json 路径：内嵌供 fetch 垫片返回。"""
        out: dict[str, Any] = {}
        for _, ref in _JSON_LIT.findall(doc):
            f = (self.base / ref).resolve()
            if ref in out or not f.is_relative_to(self.project) or not f.is_file():
                continue
            try:
                out[ref] = json.loads(f.read_text(encoding="utf-8"))
                self.rewrites.append(f"数据 {self._rel(f)} → <head> 数据块（fetch 只读垫片）")
            except ValueError:
                continue
        return out


# 导演作品按 director-craft §5 自带播放器，?export=1 时隐藏；作品包统一用外壳播放器，所以让作品进入导出模式
EXPORT_MODE = """<script id="avs-export-mode">
/* 作品包：让作品自带的播放控件按 ?export=1 隐藏，统一由作品包播放器控制 */
(function () {
  if (/[?&]export=1(&|$)/.test(location.search)) return;
  try { history.replaceState(null, "", location.pathname + (location.search ? location.search + "&" : "?") + "export=1" + location.hash); }
  catch (e) { /* 个别浏览器不允许改 file:// 地址：作品自带控件会和外壳并存，不影响播放 */ }
})();
</script>
"""

IMG_SHIM = """<script id="avs-img-shim">
/* 作品包：脚本里按路径给图片设 src 时（序列帧等），换成 #avs-files 里内嵌的数据 */
(function () {
  var files = JSON.parse(document.getElementById("avs-files").textContent);
  function map(v) {
    if (typeof v !== "string") return v;
    var k = v.replace(/^\.\//, "").split("?")[0];
    return Object.prototype.hasOwnProperty.call(files, k) ? files[k] : v;
  }
  var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, map(v)); }
  });
  var setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) {
    return setAttr.call(this, n, n === "src" || n === "href" || n === "xlink:href" ? map(v) : v);
  };
})();
</script>"""

FETCH_SHIM = """<script id="avs-fetch-shim">
/* 作品包只读垫片：作品 fetch 的 JSON 已内嵌在 #avs-data，其余请求一律拒绝（作品包离线、不外连） */
(function () {
  var data = JSON.parse(document.getElementById("avs-data").textContent);
  var real = window.fetch;
  window.fetch = function (input) {
    var u = String(input && input.url || input).replace(/^\\.\\//, "").split("?")[0];
    if (Object.prototype.hasOwnProperty.call(data, u)) {
      return Promise.resolve(new Response(JSON.stringify(data[u]), {headers: {"Content-Type": "application/json"}}));
    }
    return Promise.reject(new TypeError("作品包离线：未内嵌的请求 " + u));
  };
  window.fetch.__avsReal = real;
})();
</script>"""


# ---------------------------------------------------------------- 字体与音频

def subset_font(path: Path, text: str, *, full: bool = False) -> bytes:
    from fontTools import subset
    from fontTools.ttLib import TTFont
    font = TTFont(str(path))
    if not full:
        opts = subset.Options()
        opts.layout_features = ["*"]
        opts.name_IDs = ["*"]
        opts.name_languages = ["*"]
        opts.notdef_outline = True
        sub = subset.Subsetter(opts)
        sub.populate(text=text)
        sub.subset(font)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def used_text(doc: str) -> str:
    chars = {c for c in doc if ord(c) >= 0x80} | {chr(i) for i in range(0x20, 0x7F)}
    return "".join(sorted(chars))


def aac_bytes(src: Path) -> bytes:
    with tempfile.TemporaryDirectory(prefix="avs-pkg-") as tmp:
        out = Path(tmp) / "a.m4a"
        cp = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vn", "-c:a", "aac", "-b:a", "128k",
                             "-movflags", "+faststart", str(out)], capture_output=True, text=True)
        if cp.returncode != 0:
            raise PackageError("AUDIO_ENCODE_FAILED", cp.stderr.strip()[-300:])
        return out.read_bytes()


# ---------------------------------------------------------------- 组装

def _source(project: Path, proj: dict, work: Path) -> tuple[str, Path]:
    engine = proj.get("engine", "hyperframes")
    if engine == "html-director":
        return (project / "output_video.html").read_text(encoding="utf-8"), project
    out = work / "hf-bundle.html"
    cp = subprocess.run(["node", str(HELPER), "hf-bundle", "--dir", str((project / "composition").resolve()), "--out", str(out)],
                        cwd=str(ROOT), env=privacy_env(), capture_output=True, text=True, timeout=600)
    if cp.returncode != 0 or not out.is_file():
        code = "HF_BUNDLER_MISSING" if "HF_BUNDLER_MISSING" in cp.stderr else "HF_BUNDLE_FAILED"
        raise PackageError(code, (cp.stderr or cp.stdout).strip()[-400:])
    return out.read_text(encoding="utf-8"), project / "composition"


def _meta(project: Path, proj: dict, exp: dict) -> dict[str, Any]:
    exp_spec = check_output.expect_from_project(project)
    d = proj.get("delivery") or {}
    return {"title": proj.get("title") or proj.get("projectId") or project.name, "version": exp["version"],
            "width": int(exp_spec["width"]), "height": int(exp_spec["height"]), "fps": float(exp_spec["fps"]),
            "duration": round(exp_spec["frames"] / float(exp_spec["fps"]), 3), "engine": proj.get("engine"),
            "background": alpha_tool.preview_bg(proj) if alpha_tool.is_alpha(proj) else "#000000",
            "alpha": alpha_tool.is_alpha(proj), "audio": d.get("audio", "required")}


def _notes(meta: dict, rewrites: list[str], fonts_full: bool) -> str:
    lines = [
        "AI Video Studio 作品包（S12）",
        f"作品：{meta['title']} · 版本 {meta['version']} · {meta['width']}x{meta['height']} @ {meta['fps']:g} fps · {meta['duration']:g} 秒",
        f"引擎：{meta['engine']}；生成时间：{datetime.now().isoformat(timespec='seconds')}",
        "",
        "怎么看：用浏览器（Safari / Chrome）双击打开；空格播放或暂停，左右方向键前后跳 1 秒，可拖动进度条、全屏。",
        "",
        "可以改（用文本编辑器打开本文件）：",
        "  - 画面上的文字、颜色、个别动画参数：在下方作品源码里直接改，保存后刷新即可看到；",
        "  - 作品源码保持原样可读；内嵌的字体（@font-face 里的 data URL）、图片和末尾的音频数据不要手改。",
        "改了可能出问题：",
        "  - 时间与配音绑定：改动画时间点会和声音、字幕对不上；",
        "  - 文字变长可能折行或溢出画面；",
        ("  - 字体是完整字体，改文字不会缺字。" if fonts_full else
         "  - 字体只保留了本作品用到的字（子集化），改成新字可能显示为系统字体或方框；需要随意改字时，请让 Agent 用 fullFonts 重新导出。"),
        "正式修改请回到工程里改，再重新渲染和导出，作品包只是该版本的一份可播放副本。",
        "",
        "内联记录：",
        *[f"  - {r}" for r in dict.fromkeys(rewrites)],
    ]
    return "<!--\n" + "\n".join(x.replace("--", "—") for x in lines) + "\n-->\n"


def build(project: Path, version: str | None = None, *, full_fonts: bool = False) -> tuple[Path, dict, dict]:
    """构建作品包，返回 (包路径, 导出条目, 构建信息)。"""
    project = project.resolve()
    proj = _load(project)
    exp = pick_export(proj, version)
    check_binding(project, proj, exp)
    meta = _meta(project, proj, exp)
    with tempfile.TemporaryDirectory(prefix="avs-pkg-") as tmp:
        src, base = _source(project, proj, Path(tmp))
    inl = Inliner(project, base)
    doc = inl.run(src)
    data = inl.json_data(doc)
    images = inl.dynamic_images(doc)
    if inl.errors:
        raise PackageError("RESOURCE_MISSING", "；".join(dict.fromkeys(inl.errors))[:600], "检查作品引用的文件是否在项目目录里")
    if inl.external:
        raise PackageError("EXTERNAL_RESOURCE", f"作品引用了外部资源：{sorted(set(inl.external))[:5]}",
                           "把外部资源下载进项目并改为相对路径（须有授权）")

    # 音频：导演工程取项目混音；HyperFrames 取作品里的 <audio>
    audio_src: Path | None = None
    if meta["audio"] != "none":
        if proj.get("engine") == "html-director":
            cand = project / html_director.mix_rel(project, proj)
            audio_src = cand if cand.is_file() else None
        elif inl.audio:
            audio_src = inl.audio[0]
        if audio_src is None and meta["audio"] == "required":
            raise PackageError("AUDIO_MISSING", "项目需要音频，但找不到混音文件", "先 project.audio_mix")
    audio_tag = ""
    if audio_src is not None:
        # 不放 <audio> 元素：HyperFrames 运行时会接管文档里所有媒体元素，其元数据事件会触发时间轴重新绑定、
        # 把已定位的画面拉回各幕开头。音频数据放进 JSON，由播放器创建不入文档的 Audio 对象播放
        audio_tag = f'<script type="application/json" id="avs-audio">"{_data_url(aac_bytes(audio_src), "audio/mp4")}"</script>\n'
        inl.rewrites.append(f"播放器音轨 ← {audio_src.relative_to(project).as_posix()}（AAC 128 kbps）")

    head_inject = ""
    if data:
        blob = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        head_inject = f'<script type="application/json" id="avs-data">{blob}</script>\n{FETCH_SHIM}\n'
    if images:
        head_inject += f'<script type="application/json" id="avs-files">{json.dumps(images)}</script>\n{IMG_SHIM}\n'
    head_inject += f'<style id="avs-player-style">\n{PLAYER_CSS.read_text(encoding="utf-8")}</style>\n'
    meta_json = json.dumps(meta, ensure_ascii=False).replace("</", "<\\/")
    tail = (f'<script type="application/json" id="avs-meta">{meta_json}</script>\n{audio_tag}'
            f'<script id="avs-player">\n{PLAYER_JS.read_text(encoding="utf-8")}</script>\n')

    doc = _insert_head(doc, head_inject)
    doc = _insert_tail(doc, tail)
    doc = re.sub(r"<title>.*?</title>", "", doc, flags=re.I | re.S)
    doc = _insert_head(doc, EXPORT_MODE, first=True)
    doc = _insert_head(doc, f"<title>{html_lib.escape(meta['title'])} · {meta['version']}</title>\n", first=True)

    text = used_text(doc)
    font_bytes = 0
    for key, f in inl.fonts.items():
        woff2 = subset_font(f, text, full=full_fonts)
        font_bytes += len(woff2)
        # 原声明可能带 format("opentype")：一并替换，否则出现两个 format 整条 src 失效、字体退回系统字体
        doc = re.sub(re.escape(f"url({key})") + r"(\s*format\([^)]*\))?",
                     lambda _m, d=_data_url(woff2, "font/woff2"): f'url("{d}") format("woff2")', doc)
    doc = re.sub(r"^\s*<!doctype html>\s*", "", doc, flags=re.I)
    doc = "<!DOCTYPE html>\n" + _notes(meta, inl.rewrites, full_fonts) + doc

    out = project / "exports" / f"{exp['version']}.html"
    out.write_text(doc, encoding="utf-8")
    info = {"fonts": len(inl.fonts), "fontBytes": font_bytes, "fullFonts": full_fonts, "glyphText": len(text),
            "jsonInlined": sorted(data), "dynamicImages": len(images), "audio": audio_src is not None, "meta": meta}
    return out, exp, info


def _insert_head(doc: str, snippet: str, first: bool = False) -> str:
    m = re.search(r"<head\b[^>]*>", doc, re.I)
    if first and m:
        return doc[:m.end()] + "\n" + snippet + doc[m.end():]
    i = doc.lower().find("</head>")
    if i >= 0:
        return doc[:i] + snippet + doc[i:]
    if m:
        return doc[:m.end()] + snippet + doc[m.end():]
    return snippet + doc


def _insert_tail(doc: str, snippet: str) -> str:
    i = doc.lower().rfind("</body>")
    return doc[:i] + snippet + doc[i:] if i >= 0 else doc + snippet


# ---------------------------------------------------------------- 验证

def _frame_png(video: Path, frame: int, out: Path) -> None:
    stream = alpha_tool.video_stream(alpha_tool.probe(video))
    cp = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(video), "-vf",
                         f"select=eq(n\\,{frame}),{alpha_tool.decode_rgba(stream)}",
                         "-frames:v", "1", "-fps_mode", "passthrough", str(out)], capture_output=True, text=True)
    if cp.returncode != 0 or not out.is_file():
        raise PackageError("VERIFY_FRAME_FAILED", f"抽取 MP4 第 {frame} 帧失败：{cp.stderr.strip()[-200:]}")


def _flatten(png: Path, bg: str, out: Path) -> None:
    cp = subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(png), "-filter_complex",
                         f"color=c=0x{bg[1:]}:s=16x16[c];[c][0:v]scale2ref[c2][img];[c2][img]overlay=format=auto,format=rgb24",
                         "-frames:v", "1", str(out)], capture_output=True, text=True)
    if cp.returncode != 0:
        raise PackageError("VERIFY_FRAME_FAILED", f"源截图铺底失败：{cp.stderr.strip()[-200:]}")


def ssim(a: Path, b: Path) -> float:
    cp = subprocess.run(["ffmpeg", "-v", "info", "-i", str(a), "-i", str(b), "-lavfi",
                         "[0:v]format=yuv420p[x];[1:v]format=yuv420p[y];[x][y]ssim", "-f", "null", "-"],
                        capture_output=True, text=True)
    m = re.search(r"All:([0-9.]+)", cp.stderr)
    if not m:
        raise PackageError("VERIFY_SSIM_FAILED", cp.stderr.strip()[-200:])
    return float(m.group(1))


def privacy_scan(doc: str) -> dict[str, Any]:
    home = str(Path.home())
    leaks = sorted({w for w in ("/Users/", home) if w and w in doc})
    leaks += sorted(set(re.findall(r"file:///[^\s\"'<>)`]+", doc)))[:5]  # 带具体路径的绝对文件网址（运行时报错文案里的 file:// 不算）
    urls = sorted({u for u in re.findall(r"https?://[^\s\"'<>`)\\]+", doc) if not URL_ALLOW.match(u)})
    return {"leaks": leaks, "staticUrls": urls[:30]}


def verify(project: Path, version: str) -> dict[str, Any]:
    project = project.resolve()
    proj = _load(project)
    exp = pick_export(proj, version)
    pkg = project / "exports" / f"{version}.html"
    video = project / exp["path"]
    if not pkg.is_file():
        raise PackageError("PACKAGE_MISSING", f"没有 {pkg.name}", "先 html_package.py export")
    exp_spec = check_output.expect_from_project(project)
    fps = float(exp_spec["fps"])
    frames = sorted({min(exp_spec["frames"] - 1, round(t * fps)) for t in html_director.snapshot_times(project, proj)})
    times = [f / fps for f in frames]
    rep: dict[str, Any] = {"tool": "html_package.verify", "version": version, "package": f"exports/{pkg.name}",
                           "bytes": pkg.stat().st_size, "sha256": file_sha256(pkg),
                           "thresholds": {"ssimSource": SSIM_MIN_SOURCE, "ssimMp4": SSIM_MIN_MP4}}
    bg = alpha_tool.preview_bg(proj) if alpha_tool.is_alpha(proj) else "#000000"
    with tempfile.TemporaryDirectory(prefix="avs-pkgv-") as tmp:
        tmp_p = Path(tmp)
        cp = subprocess.run(["node", str(HELPER), "verify", "--file", str(pkg), "--times", ",".join(f"{t:.6f}" for t in times),
                             "--out-dir", str(tmp_p), "--width", str(exp_spec["width"]), "--height", str(exp_spec["height"])],
                            cwd=str(ROOT), env=privacy_env(), capture_output=True, text=True, timeout=600)
        if cp.returncode != 0:
            raise PackageError("PACKAGE_VERIFY_FAILED", f"浏览器打开作品包失败：{(cp.stderr or cp.stdout).strip()[-400:]}")
        out = json.loads(cp.stdout.strip().splitlines()[-1])
        is_alpha = alpha_tool.is_alpha(proj)
        try:  # 源工程同一时刻的无损截图，取法与该版本成片一致：透明项目去背景后铺预览底色，普通项目按渲染时的截图方式
            src_pngs = alpha_tool._probe_pngs(project, proj, tmp_p / "src", times, keep_alpha=is_alpha)
        except (RuntimeError, subprocess.TimeoutExpired) as exc:
            raise PackageError("PACKAGE_VERIFY_FAILED", f"源工程截图失败：{exc}") from exc
        shots = []
        for f, shot, src in zip(frames, out["shots"], src_pngs):
            ref = tmp_p / f"mp4-{f:05d}.png"
            _frame_png(video, f, ref)
            flat = tmp_p / f"src-{f:05d}.png"
            _flatten(src, bg, flat)
            shots.append({"frame": f, "time": round(f / fps, 3), "ssimSource": round(ssim(Path(shot["file"]), flat), 4),
                          "ssimMp4": round(ssim(Path(shot["file"]), ref), 4)})
    rep["shots"] = shots
    rep["externalRequests"] = out["external"]
    rep["pageErrors"] = out["errors"]
    rep["playAdvancedSec"] = round(out["playAdvancedSec"], 3)
    rep["privacy"] = privacy_scan(pkg.read_text(encoding="utf-8"))
    low = [s for s in shots if s["ssimSource"] < SSIM_MIN_SOURCE]
    stale = [s for s in shots if s["ssimMp4"] < SSIM_MIN_MP4]
    problems = []
    if out["external"]:
        problems.append(f"打开时发出了外部请求：{out['external'][:3]}")
    if out["errors"]:
        problems.append(f"页面脚本错误：{out['errors'][:2]}")
    if len(shots) != len(frames):
        problems.append(f"截图数量 {len(shots)} 与取样 {len(frames)} 不符")
    if low:
        problems.append("与源工程画面不一致：" + "，".join(f"第 {s['frame']} 帧 SSIM {s['ssimSource']}" for s in low))
    if stale:
        problems.append("与该版本 MP4 明显不同（版本错配？）：" + "，".join(f"第 {s['frame']} 帧 SSIM {s['ssimMp4']}" for s in stale))
    if rep["privacy"]["leaks"]:
        problems.append(f"包内含本机路径痕迹：{rep['privacy']['leaks']}")
    if rep["playAdvancedSec"] < 0.3:
        problems.append("播放器开始播放后时间没有前进")
    if rep["bytes"] > SIZE_FAIL:
        problems.append(f"体积 {rep['bytes'] / 1048576:.1f} MB 超过 100 MB")
    status = "fail" if problems else ("needs-review" if rep["bytes"] > SIZE_REVIEW else "pass")
    rep["status"], rep["problems"] = status, problems
    (project / "checks").mkdir(exist_ok=True)
    (project / "checks" / f"html-package-{version}.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return rep


# ---------------------------------------------------------------- 登记与入口

def register(project: Path, version: str, rep: dict[str, Any], info: dict[str, Any] | None) -> None:
    from tools import workbench_feedback
    with workbench_feedback.project_lock(project):
        proj = _load(project)
        exp = pick_export(proj, version)
        pkgs = [x for x in exp.get("packages") or [] if x.get("kind") != "html"]
        entry = {"kind": "html", "path": rep["package"], "sha256": rep["sha256"], "bytes": rep["bytes"],
                 "builtAt": datetime.now().isoformat(timespec="seconds"),
                 "fingerprint": exp.get("compositionFingerprint"),
                 "verify": {"status": rep["status"],
                            "ssimSourceMin": min((s["ssimSource"] for s in rep["shots"]), default=None),
                            "ssimMp4Min": min((s["ssimMp4"] for s in rep["shots"]), default=None),
                            "externalRequests": len(rep["externalRequests"]), "report": f"checks/html-package-{version}.json"}}
        if info:
            entry["fonts"] = {"count": info["fonts"], "bytes": info["fontBytes"], "full": info["fullFonts"]}
        pkgs.append(entry)
        exp["packages"] = pkgs
        (project / "project.json").write_text(json.dumps(proj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def export(project: str | Path, version: str | None = None, *, full_fonts: bool = False) -> Result:
    p = Path(project).resolve()
    res = Result(tool="html_package")
    try:
        out, exp, info = build(p, version, full_fonts=full_fonts)
        rep = verify(p, exp["version"])
        register(p, exp["version"], rep, info)
    except PackageError as e:
        res.add_issue(e.code, e.message, location=str(p))
        res.nextAction = e.next_action
        return res
    res.artifacts += [f"exports/{out.name}", f"checks/html-package-{exp['version']}.json"]
    res.metrics.update(version=exp["version"], bytes=rep["bytes"], fontBytes=info["fontBytes"],
                       ssimSource=[s["ssimSource"] for s in rep["shots"]], ssimMp4=[s["ssimMp4"] for s in rep["shots"]],
                       externalRequests=len(rep["externalRequests"]))
    state = {"pass": "pass", "needs-review": "needs-review"}.get(rep["status"], "fail")
    res.add_check(Check("html-package", state, rep["problems"] or None,
                        "离线打开零外部请求、逐幕与源工程画面一致（并与 MP4 无版本错配）、无本机路径、播放器能走时"))
    if state == "fail":
        res.add_issue("PACKAGE_VERIFY_FAILED", "；".join(rep["problems"]), location=f"checks/html-package-{exp['version']}.json")
    res.nextAction = "把 exports/ 下的作品包发给用户，或随 project.deliver 一起交付" if state != "fail" else "按报告修正后重新导出"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("export")
    e.add_argument("--project", required=True)
    e.add_argument("--version")
    e.add_argument("--full-fonts", action="store_true")
    v = sub.add_parser("verify")
    v.add_argument("--project", required=True)
    v.add_argument("--version", required=True)
    a = ap.parse_args(argv)
    p = Path(a.project).resolve()
    if a.cmd == "export":
        return export(p, a.version, full_fonts=a.full_fonts).emit(p)
    res = Result(tool="html_package.verify")
    try:
        rep = verify(p, a.version)
        register(p, a.version, rep, None)
        res.add_check(Check("html-package", {"pass": "pass", "needs-review": "needs-review"}.get(rep["status"], "fail"),
                            rep["problems"] or None))
    except PackageError as err:
        res.add_issue(err.code, err.message, location=str(p))
    return res.emit(p)


if __name__ == "__main__":
    sys.exit(main())
