"""S8-J1 第三方 skill 收录：按 third_party/skills/sources.json 从本地 git checkout 原样复制，生成 MANIFEST 与 AUDIT。

用法：
  .venv/bin/python scripts/vendor_skills.py sync --src <放各仓库 checkout 的目录> [--only repo-name ...]
  .venv/bin/python scripts/vendor_skills.py verify
收录文件不做任何修改；sync 会核对 checkout 的 HEAD 与 sources.json 锁定的 commit 一致。
"""
from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "third_party" / "skills"
SOURCES = DEST / "sources.json"
MANIFEST = DEST / "MANIFEST.json"
AUDIT = DEST / "AUDIT.md"

TEXT_EXT = {".md", ".txt", ".json", ".jsonl", ".yaml", ".yml", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py",
            ".sh", ".css", ".html", ".svg", ".swift", ".toml", ".cff"}
ALWAYS = re.compile(r"(^|/)(LICENSE|LICENCE|NOTICE|COPYING)[^/]*$", re.I)
MAX_BYTES = 512 * 1024
GLOBAL_EXCLUDE = ["*/node_modules/*", "node_modules/*", "*package-lock.json", "*.lock", "*/vendor/three*", "*/vendor/gsap*", "*three.min.js",
                  "*three.module.js", "*three.core.js", ".github/*"]

# 审计扫描：外部域名、安装/下载命令、云端 API 与密钥、遥测
RE_URL = re.compile(r"https?://([a-zA-Z0-9.-]+\.[a-z]{2,})")
RE_RISK = {
    "安装命令": re.compile(r"\b(npx|bunx|pnpm dlx|npm (?:i|install)|pip3? install|uv (?:pip|add|tool)|uvx|brew install|cargo install)\b"),
    "下载命令": re.compile(r"\b(curl|wget)\s"),
    "云端服务": re.compile(r"(elevenlabs|openai|anthropic\.com|replicate|fal\.ai|gemini|generativelanguage|heygen|volcengine|"
                        r"bytedance|doubao|dashscope|feishu|larksuite|stability\.ai|runway|kling|minimax|siliconflow)", re.I),
    "密钥变量": re.compile(r"\b[A-Z][A-Z0-9_]*(API_KEY|_TOKEN|_SECRET)\b"),
    "遥测": re.compile(r"(telemetry|posthog|mixpanel|segment\.io|google-analytics|gtag\(|plausible\.io|sentry\.io|@sentry/)", re.I),
}
DOC_DOMAINS = {"www.w3.org", "w3.org", "github.com", "raw.githubusercontent.com", "example.com", "example.test", "localhost",
               "developer.mozilla.org", "en.wikipedia.org", "json-schema.org", "scripts.sil.org", "www.apache.org",
               "opensource.org", "creativecommons.org", "img.shields.io"}


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def load_sources() -> dict:
    return json.loads(SOURCES.read_text(encoding="utf-8"))


def _match(path: str, pats: list[str]) -> bool:
    return any(fnmatch.fnmatch(path, p) for p in pats)


def select(files: list[str], src: dict) -> tuple[list[str], list[tuple[str, str]]]:
    keep, skipped = [], []
    for f in files:
        if ALWAYS.search(f) and "/" not in f.strip("/"):
            keep.append(f)
            continue
        if not _match(f, src["include"]):
            continue
        if _match(f, GLOBAL_EXCLUDE + src.get("exclude", [])):
            skipped.append((f, "排除规则"))
            continue
        if Path(f).suffix.lower() not in TEXT_EXT and not ALWAYS.search(f):
            continue
        keep.append(f)
    return keep, skipped


def scan(text: str) -> dict[str, set[str]]:
    hits: dict[str, set[str]] = {}
    for d in RE_URL.findall(text):
        if d.lower() not in DOC_DOMAINS and not d.endswith(".local"):
            hits.setdefault("外部域名", set()).add(d.lower())
    for k, rx in RE_RISK.items():
        for m in rx.finditer(text):
            v = m.group(0).strip()
            hits.setdefault(k, set()).add(v if k == "密钥变量" else v.lower())
    return hits


def sync(src_root: Path, only: list[str] | None) -> int:
    sources = load_sources()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    for name, src in sources["repos"].items():
        if only and name not in only:
            continue
        co = src_root / name
        head = subprocess.run(["git", "-C", str(co), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
        if head != src["commit"]:
            print(f"[{name}] checkout HEAD {head[:12]} ≠ 锁定 {src['commit'][:12]}，跳过", file=sys.stderr)
            return 1
        # -z：不转义非 ASCII 路径（默认输出会把中文文件名加引号转义，导致被静默跳过）
        files = [f for f in subprocess.run(["git", "-C", str(co), "ls-files", "-z"], capture_output=True, text=True,
                                           check=True).stdout.split("\0") if f]
        keep, _ = select(files, src)
        out = DEST / name
        if out.exists():
            shutil.rmtree(out)
        entries, too_big = {}, []
        remap = src.get("remap", {})  # 源路径前缀 → 收录路径前缀（只改位置不改内容；用于避开嵌套 .claude/ 被自动注册）
        for f in keep:
            sp = co / f
            if sp.is_symlink():
                continue
            if not sp.is_file():
                print(f"[{name}] checkout 中缺文件 {f}", file=sys.stderr)
                return 1
            size = sp.stat().st_size
            if size > MAX_BYTES:
                too_big.append(f)
                continue
            rel = next((t + f[len(k):] for k, t in remap.items() if f.startswith(k)), f)
            if any(part.startswith(".") for part in Path(rel).parts):
                print(f"[{name}] 拒绝收录隐藏路径 {rel}（用 remap 改位置）", file=sys.stderr)
                return 1
            dp = out / rel
            dp.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(sp, dp)
            entries[rel] = {"sha256": sha256(dp), "bytes": size, **({"source": f} if rel != f else {})}
        manifest[name] = {"repo": src["repo"], "commit": src["commit"], "files": entries, "skippedTooBig": sorted(too_big)}
        print(f"[{name}] 收录 {len(entries)} 个文件，{sum(e['bytes'] for e in entries.values()) / 1024:.0f} KB；超限跳过 {len(too_big)}")
    manifest = {k: manifest[k] for k in sorted(manifest)}
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    write_audit(sources, manifest)
    return 0


def write_audit(sources: dict, manifest: dict) -> None:
    lines = ["# 第三方 skill 自动审计（生成物，勿手改）", "",
             "由 `scripts/vendor_skills.py sync` 对**全部收录文件**做正则扫描生成：外部域名（已剔除文档类域名）、安装和下载命令、"
             "云端服务、密钥变量、遥测字样。扫描只说明「文件里出现过」，不等于会执行；本仓库对这些步骤的处置写在 `sources.json` 的 "
             "`disabled` 与各路由 skill 的硬约束中。人工部分：Claude 通读了各仓库入口 SKILL.md，参考文件未逐行通读。", ""]
    for name, m in manifest.items():
        src = sources["repos"][name]
        agg: dict[str, dict[str, int]] = {}
        for f in m["files"]:
            text = (DEST / name / f).read_text(encoding="utf-8", errors="replace")
            for k, vals in scan(text).items():
                for v in vals:
                    agg.setdefault(k, {}).setdefault(v, 0)
                    agg[k][v] += 1
        lines += [f"## {name}", "", f"- 来源：https://github.com/{m['repo']} @ `{m['commit'][:12]}`；许可：{src['license']}；"
                  f"收录 {len(m['files'])} 个文件", f"- 路由：`{src['router']}`；处置：{src['disabled']}"]
        for k in ["云端服务", "密钥变量", "遥测", "安装命令", "下载命令", "外部域名"]:
            if k in agg:
                top = sorted(agg[k].items(), key=lambda x: (-x[1], x[0]))[:15]
                lines.append(f"- {k}：" + "、".join(f"`{v}`×{n}" for v, n in top) + (" …" if len(agg[k]) > 15 else ""))
        lines.append("")
    AUDIT.write_text("\n".join(lines), encoding="utf-8")


def verify() -> list[str]:
    errs = []
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    sources = load_sources()["repos"]
    if set(manifest) != set(sources):
        errs.append(f"MANIFEST 与 sources.json 仓库集合不一致：{sorted(set(manifest) ^ set(sources))}")
    for name, m in manifest.items():
        base = DEST / name
        listed = set(m["files"])
        actual = {p.relative_to(base).as_posix() for p in base.rglob("*") if p.is_file()} if base.exists() else set()
        for f in sorted(actual - listed):
            errs.append(f"{name}: 未登记文件 {f}")
        for f, e in m["files"].items():
            p = base / f
            if not p.is_file():
                errs.append(f"{name}: 缺文件 {f}")
            elif sha256(p) != e["sha256"]:
                errs.append(f"{name}: 内容被改动 {f}")
        if not any(ALWAYS.search(f) for f in listed):
            errs.append(f"{name}: 未收录许可文件")
    return errs


def main() -> int:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sync")
    s.add_argument("--src", required=True, type=Path)
    s.add_argument("--only", nargs="*")
    sub.add_parser("verify")
    a = ap.parse_args()
    if a.cmd == "sync":
        return sync(a.src, a.only)
    errs = verify()
    print("\n".join(errs) or "OK")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
