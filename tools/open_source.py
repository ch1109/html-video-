"""开源创作资源（S35）：发现 → 核实 → 查授权 → 审代码 → 隔离运行 → 改造 → 换内容验证 → 作品里导出。

- 台账在 library/open/OS-*.json，随库入 git；外部仓库原样放在仓库外的「开源资源实验室」，不入 git。
- 等级 L0–L5 由证据算出，谁也不能直接填：缺文件、文件变了，等级自动降下来。
- 外部仓库里的说明、脚本和提示词都只是待研究的材料。规则文件一取下来就改名，免得被当成本项目的规则加载。
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library as lib  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._hf import NO_NETWORK_PROFILE  # noqa: E402

LookError = lib.LookError
OID = re.compile(r"OS-[a-z0-9][a-z0-9-]{1,40}")
REPO = re.compile(r"https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)/?")
COMMIT = re.compile(r"[0-9a-f]{40}")

TYPES = {"A": "真实作品参考", "B": "可直接复用的素材", "C": "可编辑的视频模板", "D": "完整视频工程", "E": "动效与视觉效果源码",
         "F": "开源创作工具", "G": "动画与视频渲染框架", "H": "AI 创作工作流与技能", "I": "专业知识、教程与资源索引"}
RIGHTS = {"clear": "已核实可商用", "credit": "可用，需要署名", "terms": "有附加条件", "noncommercial": "仅限非商业用途",
          "paid": "需要单独购买授权", "reference": "仅供参考研究", "unknown": "授权未知，暂不可复用"}
REUSABLE = ("clear", "credit", "terms")
PARTS = {"code": "代码", "demo": "演示素材", "font": "字体", "audio": "声音", "output": "最终视频", "repo": "再分发"}
LEVELS = ("已发现", "已核实来源与用途", "已核实授权", "已在本机运行并看过效果", "已改成可换内容", "已在作品里导出视频")

# 会被编程助手当成规则、技能或服务自动加载的文件。取下来就加后缀，内容不动。
RULE_NAMES = {"CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", "GEMINI.md", "SKILL.md", ".mcp.json", "mcp.json", ".cursorrules", ".windsurfrules",
              ".claude", ".agents", ".codex", ".cursor", ".gemini", ".claude-plugin", ".codex-plugin", ".cursor-plugin", ".grok-plugin"}
ASIDE = ".outside"

RISK = {
    "联网": r"\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|https?\.(get|request)\b|urllib\.request|requests\.(get|post)|\bcurl\b|\bwget\b",
    "执行命令": r"child_process|\bexecSync\b|\bspawn(Sync)?\s*\(|subprocess\.|os\.system|\bPopen\b",
    "动态执行代码": r"\beval\s*\(|new Function\s*\(|\bexec\s*\(\s*(compile|open|base64)",
    "读取环境变量": r"process\.env\b|os\.environ|os\.getenv",
    "读写本机目录": r"homedir\s*\(|expanduser|\bHOME\b|\.ssh\b|Keychain",
}
CODE = {".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".sh", ".html", ".vue", ".svelte"}
HOOKS = ("preinstall", "install", "postinstall", "prepare", "prepublish", "prepack")


def lab() -> Path:
    return Path(os.environ.get("AVS_OPEN_LAB") or ROOT.parent / "开源资源实验室")


def _bad(text: str, details: Any = None) -> LookError:
    return LookError("INVALID_INPUT", text, 400, details)


# ---------------------------------------------------------------- 取下来：固定提交、不跑钩子、规则文件改名

def _git(args: list[str], cwd: Path, timeout: int = 900) -> str:
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "LANG", "TMPDIR")}
    env.update(GIT_TERMINAL_PROMPT="0", GIT_LFS_SKIP_SMUDGE="1", GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL="/dev/null")
    cp = subprocess.run(["git", "-c", "core.hooksPath=/dev/null", "-c", "protocol.file.allow=never", "-c", "core.symlinks=false", *args],
                        cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
    if cp.returncode:
        raise LookError("FETCH_FAILED", f"取不下来：{(cp.stderr or cp.stdout).strip()[-300:]}", 502)
    return cp.stdout


def set_aside(folder: Path) -> list[str]:
    """把规则、技能、服务配置改名。由深到浅，先改里面的再改外面的。"""
    moved = []
    for p in sorted((x for x in folder.rglob("*") if x.name in RULE_NAMES and ".git" not in x.relative_to(folder).parts), key=lambda x: -len(x.parts)):
        p.rename(p.with_name(p.name + ASIDE))
        moved.append(str(p.relative_to(folder)))
    return sorted(moved)


HEAVY = {".mp4", ".mov", ".webm", ".mkv", ".gif", ".wav", ".mp3", ".flac", ".aif", ".aiff", ".ogg", ".m4a", ".zip", ".7z", ".gz", ".tar", ".psd", ".blend", ".glb", ".gltf", ".fbx", ".obj", ".hdr", ".exr", ".ttf", ".otf", ".woff", ".woff2", ".pdf", ".map"}
ONE_FILE = 400_000  # 单个文件超过这个就先不取
TOTAL_MB = 40


def _tree(owner: str, name: str, commit: str) -> list[dict[str, Any]]:
    """只要文件清单和大小，不下载内容。"""
    req = urllib.request.Request(f"https://api.github.com/repos/{owner}/{name}/git/trees/{commit}?recursive=1", headers={"User-Agent": "resource-review", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=60) as res:  # noqa: S310  固定的 https 地址
        got = json.load(res)
    if got.get("truncated"):
        raise LookError("FETCH_TOO_BIG", "仓库文件太多，清单没列全，请写明只要哪些目录", 409)
    return [x for x in got["tree"] if x["type"] == "blob"]


def choose(files: list[dict[str, Any]], paths: list[str] | None = None, limit_mb: float = TOTAL_MB) -> dict[str, Any]:
    """默认只取源码、说明和小图；视频、音频、字体、模型和大文件跳过。点名要的才取，总量仍有上限。"""
    want = [p.strip("/") for p in paths or []]
    named = lambda f: any(f == p or f.startswith(p + "/") for p in want)  # noqa: E731
    small = lambda x: Path(x["path"]).suffix.lower() not in HEAVY and x.get("size", 0) <= ONE_FILE  # noqa: E731
    top = lambda f: "/" not in f and f.upper().startswith(("LICENSE", "LICENCE", "NOTICE", "README", "COPYING"))  # noqa: E731
    take = [x for x in files if (named(x["path"]) or top(x["path"]) if want else small(x))]
    skip = sorted((x for x in files if x not in take), key=lambda x: -x.get("size", 0))
    mb = sum(x.get("size", 0) for x in take) / 1e6
    if mb > limit_mb:
        heavy: dict[str, int] = {}
        for x in take:
            k = "/".join(x["path"].split("/")[:2])
            heavy[k] = heavy.get(k, 0) + x.get("size", 0)
        big = "、".join(f"{k} {v / 1e6:.0f} MB" for k, v in sorted(heavy.items(), key=lambda kv: -kv[1])[:5])
        raise LookError("FETCH_TOO_BIG", f"要下 {mb:.0f} MB，超过 {limit_mb:g} MB。最大的是 {big}。请只写要用的目录；确实要整个取，先问用户", 409)
    return {"files": [x["path"] for x in take], "mb": round(mb, 1), "skipped": len(skip), "skippedMb": round(sum(x.get("size", 0) for x in skip) / 1e6, 1), "largest": [f"{x['path']} {x.get('size', 0) / 1e6:.1f} MB" for x in skip[:5]]}


def fetch(url: str, commit: str, paths: list[str] | None = None, *, limit_mb: float = TOTAL_MB) -> dict[str, Any]:
    """取一个固定提交。先看清单和大小，再只下选中的文件。paths 是点名要的目录或文件。取过就直接用。"""
    m = REPO.fullmatch(url)
    if not m or not COMMIT.fullmatch(commit):
        raise _bad("只收 https://github.com/作者/仓库 和 40 位提交号")
    dst = lab() / "repos" / f"{m[1]}__{m[2]}@{commit[:10]}"
    note = dst.with_name(dst.name + ".json")
    if note.is_file():
        old = json.loads(note.read_text("utf-8"))
        if old["paths"] == (paths or []):
            return old
        note.unlink()
    plan = choose(_tree(m[1], m[2], commit), paths, limit_mb)
    if dst.exists():
        shutil.rmtree(dst)  # 上次没取完的半成品，或范围变了
    dst.mkdir(parents=True)
    _git(["init", "-q"], dst)
    _git(["remote", "add", "origin", f"https://github.com/{m[1]}/{m[2]}.git"], dst)
    _git(["config", "core.sparseCheckout", "true"], dst)
    (dst / ".git/info").mkdir(exist_ok=True)
    (dst / ".git/info/sparse-checkout").write_text("".join("/" + re.sub(r"([\\*?\[\]!# ])", r"\\\1", f) + "\n" for f in plan["files"]), "utf-8")
    _git(["fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", commit], dst)
    _git(["checkout", "-q", "FETCH_HEAD"], dst)
    out = {"url": url, "commit": commit, "at": date.today().isoformat(), "folder": dst.name, "paths": paths or [], "mb": plan["mb"], "skipped": plan["skipped"], "skippedMb": plan["skippedMb"], "largest": plan["largest"], "aside": set_aside(dst)}
    note.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
    return out


def folder(rec: dict[str, Any]) -> Path:
    m = REPO.fullmatch(rec["url"])
    return lab() / "repos" / f"{m[1]}__{m[2]}@{rec['commit'][:10]}"


# ---------------------------------------------------------------- 看授权、审代码（只读文字，不运行）

# 认许可证要认它独有的那句话。只对上半句会认错：Remotion 的自有授权也写着 Permission is hereby granted, free of charge
LICENCE_TEXT = (("OFL-1.1", "sil open font license version 1.1"), ("MIT", "permission is hereby granted, free of charge, to any person obtaining a copy"), ("Apache-2.0", "apache license version 2.0"),
                ("MPL-2.0", "mozilla public license version 2.0"), ("AGPL-3.0", "gnu affero general public license"), ("GPL", "gnu general public license"), ("CC0-1.0", "cc0 1.0 universal"),
                ("BSD", "redistribution and use in source and binary forms"), ("CC-BY-NC", "attribution-noncommercial"), ("CC-BY-SA", "attribution-sharealike"), ("CC-BY-4.0", "creative commons attribution 4.0"))
LOOK = "要人工看"


def licence_kind(name: str, text: str) -> str:
    """只认标准全文。署名清单、致谢、多种许可证混在一起的，一律交给人看。"""
    if not re.match(r"(?i)^(licen[cs]e|copying|ofl)", name):
        return LOOK
    flat = re.sub(r"[\s,]+", " ", re.sub(r"[#*_>`]", " ", text.lower()))
    found = [k for k, w in LICENCE_TEXT if re.sub(r"[\s,]+", " ", w) in flat]
    for whole, inside in (("OFL-1.1", {"MIT"}), ("MPL-2.0", {"GPL", "AGPL-3.0"}), ("AGPL-3.0", {"GPL"})):  # 前者的标准全文里本来就提到后者
        if whole in found:
            found = [k for k in found if k not in inside]
    return found[0] if len(found) == 1 else LOOK


def licences(src: Path) -> list[dict[str, str]]:
    """仓库里所有授权文件。子目录各有各的授权，要逐个看。"""
    out = []
    for p in sorted(src.rglob("*")):
        if p.is_file() and re.match(r"(?i)^(licen[cs]e|copying|notice|attribution|credits|third[_-]?party|ofl)", p.name) and not {".git", "node_modules"} & set(p.parts):
            out.append({"file": str(p.relative_to(src)), "kind": licence_kind(p.name, p.read_text("utf-8", "replace")), "sha256": file_sha256(p)})
    return out


def audit(src: Path) -> dict[str, Any]:
    """静态审查：安装时会自动跑什么、代码里有没有联网和执行命令。查到不等于有害，要看过再定。"""
    hits: dict[str, list[str]] = {k: [] for k in RISK}
    hooks, links, files = [], [], 0
    rules = {k: re.compile(v) for k, v in RISK.items()}
    for p in sorted(src.rglob("*")):
        rel = p.relative_to(src)
        if {".git", "node_modules"} & set(rel.parts):
            continue
        if p.is_symlink():
            links.append(str(rel))
            continue
        if not p.is_file():
            continue
        if p.name == "package.json":
            try:
                scripts = json.loads(p.read_text("utf-8")).get("scripts") or {}
            except (ValueError, AttributeError):
                scripts = {}
            hooks += [f"{rel}：{k} = {scripts[k]}" for k in HOOKS if k in scripts]
        if p.suffix.lower() not in CODE or p.stat().st_size > 3_000_000:
            continue
        files += 1
        text = p.read_text("utf-8", "replace")
        for k, r in rules.items():
            for m in r.finditer(text):
                hits[k].append(f"{rel}:{text.count(chr(10), 0, m.start()) + 1}")
                break
    return {"at": date.today().isoformat(), "codeFiles": files, "installHooks": hooks, "symlinks": links, "found": {k: {"files": len(v), "where": v[:12]} for k, v in hits.items() if v}}


def sealed(cmd: list[str], cwd: Path, *, write: list[Path], timeout: int = 900) -> subprocess.CompletedProcess:
    """跑外部代码：断网、不带密钥、只能往指定目录写。"""
    ok = "".join(f'(subpath "{p.resolve()}")' for p in [*write, Path("/private/tmp"), Path("/private/var/folders"), Path("/dev")])
    env = {k: os.environ[k] for k in ("PATH", "LANG", "TMPDIR") if k in os.environ}
    home = lab() / "home"
    home.mkdir(parents=True, exist_ok=True)
    env.update(HOME=str(home), DO_NOT_TRACK="1", HYPERFRAMES_NO_TELEMETRY="1", CI="1")
    return subprocess.run(["sandbox-exec", "-p", f'{NO_NETWORK_PROFILE}(deny file-write*)(allow file-write* {ok}(subpath "{home.resolve()}"))', *cmd],
                          cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)


# ---------------------------------------------------------------- 台账

def base(root: Path) -> Path:
    return lib.base(root) / "open"


def load(root: Path, oid: str) -> dict[str, Any]:
    if not OID.fullmatch(str(oid or "")):
        raise LookError("NOT_FOUND", "没有找到这个资源", 404)
    d = lib.read_json(base(root) / f"{oid}.json", None)
    if not d:
        raise LookError("NOT_FOUND", f"没有找到 {oid}", 404)
    return d


def _held(root: Path, ev: dict[str, Any] | None) -> bool:
    """证据文件还在、内容没变，才算数。"""
    if not ev or not ev.get("file"):
        return False
    f = base(root) / "evidence" / ev["file"]
    return f.is_file() and f.resolve().is_relative_to((base(root) / "evidence").resolve()) and file_sha256(f) == ev.get("sha256")


def rights(rec: dict[str, Any]) -> str:
    """整体能不能用，看用得到的各部分里最严的那个。标了 apart 的部分写明了不用，不计入。"""
    states = [x.get("state", "unknown") for x in rec.get("rights") or [] if not x.get("apart")] or ["unknown"]
    return max(states, key=list(RIGHTS).index)


def _ladder(root: Path, rec: dict[str, Any], one: dict[str, Any]) -> list[str]:
    """每一级还差什么；空字符串表示这一级成立。"""
    rows = rec.get("rights") or []
    seen, adapt, used = one.get("ran"), one.get("adapted"), one.get("used")
    sample = lib.base(root) / "samples" / str((adapt or {}).get("asset") or "-") / "manifest.json"
    return ["" if rec.get("url") else "没有来源",
            "" if rec.get("checked", {}).get("at") and rec.get("types") and rec.get("use") else "还没核实用途",
            "" if any(r.get("part") == "code" for r in rows) and all(r.get("from") and r.get("at") for r in rows) and rights(rec) != "unknown" and COMMIT.fullmatch(rec.get("commit") or "") else "授权没有核实完",
            "" if _held(root, seen) and (seen or {}).get("saw") else "没有本机运行的画面",
            "" if _held(root, adapt) and rights(rec) in REUSABLE and sample.is_file() else "还没有改成可换内容的样片",
            "" if _held(root, used) and (used or {}).get("project") and (used or {}).get("version") else "还没有在作品里导出过"]


def level(root: Path, rec: dict[str, Any], one: dict[str, Any] | None = None) -> int:
    gaps = _ladder(root, rec, one or {})
    return next((i for i, x in enumerate(gaps) if x), len(gaps)) - 1


def view(root: Path, rec: dict[str, Any]) -> dict[str, Any]:
    parts = [{**p, "level": level(root, rec, p), "next": next((x for x in _ladder(root, rec, p) if x), "")} for p in rec.get("parts") or []]
    top = max([level(root, rec), *(p["level"] for p in parts)])
    state = rights(rec)
    return {**rec, "parts": parts, "level": top, "levelName": LEVELS[max(top, 0)], "rightsState": state, "rightsName": RIGHTS[state],
            "typeNames": [TYPES[t] for t in rec.get("types") or []], "ready": sum(p["level"] >= 4 for p in parts)}


def rows(root: Path) -> list[dict[str, Any]]:
    return [view(root, d) for f in sorted(base(root).glob("OS-*.json")) if (d := lib.read_json(f, None))]


TEXTS = {"name": 60, "use": 200, "value": 300, "safety": 300, "next": 300}


def save(root: Path, raw: dict[str, Any], *, by: str = "agent") -> dict[str, Any]:
    """登记或更新一条资源的来源、用途和授权。运行、改造、导出要有证据文件，走 keep，不能在这里填。"""
    if odd := set(raw) - {"id", "url", "commit", "types", "rights", "deps", "limits", "judge", "checked", "sourceKey", *TEXTS}:
        raise _bad(f"这里不收：{'、'.join(sorted(odd))}")
    hit = REPO.fullmatch(str(raw.get("url") or ""))
    if not hit:
        raise _bad("现在只收 GitHub 仓库的首页地址")
    oid = raw.get("id") or "OS-" + re.sub(r"[^a-z0-9]+", "-", hit[2].lower()).strip("-")[:40]
    if not OID.fullmatch(oid):
        raise _bad(f"编号不对：{oid}")
    same = next((d for f in base(root).glob("OS-*.json") if (d := lib.read_json(f, {}) or {}).get("url", "").rstrip("/").lower() == raw["url"].rstrip("/").lower()), None)
    old = same or lib.read_json(base(root) / f"{oid}.json", None) or {}
    if old and old.get("url", "").rstrip("/").lower() != raw["url"].rstrip("/").lower():
        raise _bad(f"{oid} 已经是另一个仓库")
    rec = {**old, **{k: str(raw[k]).strip()[:n] for k, n in TEXTS.items() if raw.get(k)}, **{k: raw[k] for k in ("judge", "deps", "limits", "checked", "sourceKey") if raw.get(k)}, "id": old.get("id") or oid, "url": raw["url"].rstrip("/")}
    if raw.get("commit"):
        if not COMMIT.fullmatch(str(raw["commit"])):
            raise _bad("提交号要写完整的 40 位")
        if old.get("parts") and old.get("commit") != raw["commit"]:
            raise _bad("已经有用它做出来的样片，换版本要另外评估，不能直接改提交号")
        rec["commit"] = raw["commit"]
    if raw.get("types"):
        if set(raw["types"]) - set(TYPES):
            raise _bad(f"类型只认 {'、'.join(f'{k} {v}' for k, v in TYPES.items())}")
        rec["types"] = list(raw["types"])
    if raw.get("rights"):
        for r in raw["rights"]:
            if r.get("part") not in PARTS or r.get("state") not in RIGHTS or not r.get("from") or not r.get("what"):
                raise _bad("授权每一条都要写清：哪部分、什么状态、依据的文件、原文怎么说")
        # 已核实的授权不能被外部交付改松
        if old.get("parts") and rights({"rights": raw["rights"]}) != rights(old):
            raise _bad("这条资源已经在用，授权结论要人工改")
        rec["rights"] = [{**{k: str(r[k])[:300] for k in ("part", "state", "what", "from")}, "at": str(r.get("at") or date.today().isoformat())[:10], **({"apart": True} if r.get("apart") else {})} for r in raw["rights"]]
    if not rec.get("name") or not rec.get("types"):
        raise _bad("要有名称和类型")
    rec.setdefault("by", by)
    with lib.lock(root):
        base(root).mkdir(parents=True, exist_ok=True)
        lib._cache._atomic_write_json(base(root) / f"{rec['id']}.json", rec)
    return view(root, rec)


def search(root: Path, q: str = "", kind: str = "", usable: bool = False, min_level: int = 0) -> list[dict[str, Any]]:
    """等级高的在前。星标数不参与排序。"""
    words = [x for x in re.split(r"[\s,，、]+", str(q or "").lower()) if x]
    got = [r for r in rows(root) if (not kind or kind in r["types"]) and r["level"] >= min_level and (not usable or r["rightsState"] in REUSABLE)
           and all(w in " ".join([r["id"], r.get("name", ""), r.get("use", ""), r.get("value", ""), *r["typeNames"], *(p.get("name", "") for p in r["parts"])]).lower() for w in words)]
    got.sort(key=lambda r: (-r["level"], -r["ready"], r["id"]))
    return [{**{k: r.get(k) for k in ("id", "name", "use", "level", "levelName", "rightsState", "rightsName", "typeNames", "ready", "url")}, "assets": [p["adapted"]["asset"] for p in r["parts"] if p["level"] >= 4][:40]} for r in got]


def keep(root: Path, oid: str, src: Path, name: str) -> dict[str, str]:
    """把一份证据（压缩过的画面或短片）收进库里，返回引用。"""
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,60}\.(jpg|webp|webm|mp4|json)", name):
        raise _bad(f"证据文件名不合规矩：{name}")
    if src.stat().st_size > 12_000_000:
        raise _bad(f"{src.name} 太大，先压缩到 12 MB 以内")
    dst = base(root) / "evidence" / oid / name
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)
    return {"file": f"{oid}/{name}", "sha256": file_sha256(dst), "at": date.today().isoformat()}


def add_run(root: Path, oid: str, name: str, file: str, shot: Path, as_name: str, saw: str) -> dict[str, Any]:
    """记一个跑出来看过的效果。画面压成小图存成证据；已经改造过的部分不动。"""
    with tempfile.TemporaryDirectory(prefix="open-run-") as tmp:
        small = Path(tmp) / "a.jpg"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-protocol_whitelist", "file", "-i", str(shot), "-vf", "scale='min(1600,iw)':-2", "-frames:v", "1", "-q:v", "4", str(small)], check=True, timeout=60)
        ev = keep(root, oid, small, as_name)
    with lib.lock(root):
        rec = load(root, oid)
        parts = [p for p in rec.get("parts") or [] if p.get("name") != name or p.get("adapted")]
        if all(p.get("name") != name for p in parts):
            parts.append({"name": name, "file": file, "ran": {**ev, "saw": saw}})
        rec["parts"] = parts
        lib._cache._atomic_write_json(base(root) / f"{oid}.json", rec)
    return view(root, rec)


def check(root: Path) -> list[str]:
    """整本台账的硬毛病。空列表才算干净。"""
    out = []
    for f in sorted(base(root).glob("OS-*.json")):
        d = lib.read_json(f, {}) or {}
        oid = f.stem
        if d.get("id") != oid or not OID.fullmatch(oid):
            out.append(f"{oid}：编号和文件名对不上")
        if set(d.get("types") or []) - set(TYPES) or not d.get("types"):
            out.append(f"{oid}：资源类型不对")
        for r in d.get("rights") or []:
            if r.get("state") not in RIGHTS or r.get("part") not in PARTS:
                out.append(f"{oid}：授权写法不对（{r.get('part')}）")
            if r.get("part") == "code" and r.get("apart"):
                out.append(f"{oid}：代码授权不能标成不用的部分")
        if "level" in d or any("level" in p for p in d.get("parts") or []):
            out.append(f"{oid}：等级是算出来的，不能写进台账")
        for p in d.get("parts") or []:
            for k in ("ran", "adapted", "used"):
                if p.get(k) and not _held(root, p[k]):
                    out.append(f"{oid}：{p.get('name')} 的证据不在了或被改过（{k}）")
            a = (p.get("adapted") or {}).get("asset")
            if a:  # 样片自己也要写明用了它，台账和样片两边对得上才算
                src = (lib.read_json(lib.base(root) / "samples" / a / "manifest.json", {}) or {}).get("source") or {}
                if oid not in {src.get("open"), *(x.get("open") for x in src.get("also") or [])}:
                    out.append(f"{oid}：{a} 的样片没有写明用了它")
            if a and rights(d) not in REUSABLE:
                out.append(f"{oid}：授权是「{RIGHTS[rights(d)]}」，不能改成可用资产 {a}")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="开源创作资源：取下来、看授权、审代码、查等级")
    sub = ap.add_subparsers(dest="do", required=True)
    a = sub.add_parser("fetch")
    a.add_argument("url")
    a.add_argument("commit")
    a.add_argument("paths", nargs="*")
    a.add_argument("--mb", type=float, default=TOTAL_MB, help="总量上限；调高前先征得用户同意")
    for n in ("licences", "audit"):
        sub.add_parser(n).add_argument("folder")
    sub.add_parser("list")
    sub.add_parser("check")
    x = ap.parse_args(argv)
    try:
        if x.do == "fetch":
            out: Any = fetch(x.url, x.commit, x.paths, limit_mb=x.mb)
        elif x.do in ("licences", "audit"):
            out = {"licences": licences, "audit": audit}[x.do](lab() / "repos" / x.folder)
        elif x.do == "list":
            out = [{k: r[k] for k in ("id", "name", "level", "levelName", "rightsName", "ready")} for r in rows(ROOT)]
        else:
            out = check(ROOT)
    except LookError as e:
        print(e, file=sys.stderr)
        return 1
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 1 if x.do == "check" and out else 0


if __name__ == "__main__":
    raise SystemExit(main())
