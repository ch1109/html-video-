#!/usr/bin/env python3
"""只读异地备份预检脚本。

检查内容（纯只读，严禁修改任何 git 配置、索引或工作区文件）：
1. 当前分支、提交数与 git remote -v 远端状态；
2. git count-objects -vH 仓库对象体积；
3. 已跟踪文件中超过阈值（默认 10MB）的大文件清单；
4. 未跟踪（且未被 .gitignore 忽略）文件数量与总体积汇总；
5. 已跟踪索引中的潜在敏感文件排查（高危凭证命名/私钥特征 vs 待人工复核命名）；
6. 私有 remote 绑定与推送命令模板。
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from pathlib import Path
import re
import subprocess
import sys

# 高危敏感文件名模式：直接告警可能存在凭证泄露风险
HIGH_RISK_NAME_PATTERNS = (
    re.compile(r"(^|/)\.env($|\.)", re.IGNORECASE),
    re.compile(r"(^|/)\.netrc$", re.IGNORECASE),
    re.compile(r"(^|/)id_(rsa|dsa|ecdsa|ed25519)($|\.)", re.IGNORECASE),
    re.compile(r"\.(pem|key|p12|pfx|keystore|jks)$", re.IGNORECASE),
    re.compile(r"(^|/)(credentials|client_secret|service[-_]?account)\.json$", re.IGNORECASE),
)

# 宽泛命名模式：可能是代码/测试/文档，单独列为“待人工复核”以免误报
REVIEW_NAME_PATTERN = re.compile(r"(secret|token|credential|private[-_]?key)", re.IGNORECASE)

# 私钥内容特征（仅对非二进制小文本做轻量扫描）
PRIVATE_KEY_HEADER_RE = re.compile(rb"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----")

# 安全跳过明显非密钥的文本后缀（仅针对宽泛命名复核降噪，高危命名仍无条件检查）
DOC_OR_CODE_SUFFIXES = {".py", ".js", ".mjs", ".ts", ".tsx", ".md", ".txt", ".html", ".css", ".svg", ".csv"}

# 单次内容扫描最大字节数（避免拖慢预检）
MAX_SCAN_BYTES = 2 * 1024 * 1024


def _run_git(root: Path, *args: str) -> subprocess.CompletedProcess[bytes]:
    """执行只读 git 命令。"""
    return subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        check=False,
    )


def _format_bytes(size: int) -> str:
    """将字节数格式化为可读单位（二进制单位 MiB/GiB）。"""
    units = ("B", "KiB", "MiB", "GiB", "TiB")
    value = float(size)
    for unit in units:
        if value < 1024.0 or unit == units[-1]:
            if unit == "B":
                return f"{int(value)} {unit}"
            return f"{value:.2f} {unit}"
        value /= 1024.0
    return f"{size} B"


def _group_prefix(rel_path: str) -> str:
    """将相对路径归并为最多两级目录，便于未跟踪体积汇总。"""
    parts = Path(rel_path).parts
    if len(parts) >= 2:
        return f"{parts[0]}/{parts[1]}"
    return parts[0] if parts else rel_path


def _split_nul_utf8(raw: bytes) -> list[str]:
    """解析 git -z 输出的 NUL 分隔路径列表。"""
    if not raw:
        return []
    return [chunk.decode("utf-8", errors="surrogateescape") for chunk in raw.split(b"\0") if chunk]


def _check_repo_basics(root: Path) -> tuple[bool, str, str, str]:
    """返回 (是否有效仓库, 分支名, 提交数, HEAD 摘要)。"""
    inside = _run_git(root, "rev-parse", "--is-inside-work-tree")
    if inside.returncode != 0 or inside.stdout.strip() != b"true":
        return False, "", "0", ""

    branch_proc = _run_git(root, "branch", "--show-current")
    branch = branch_proc.stdout.decode("utf-8", errors="replace").strip() or "(HEAD 游离)"

    count_proc = _run_git(root, "rev-list", "--count", "HEAD")
    commit_count = count_proc.stdout.decode("utf-8", errors="replace").strip() or "0"

    head_proc = _run_git(root, "log", "-1", "--format=%h %ci %s")
    head_summary = head_proc.stdout.decode("utf-8", errors="replace").strip()
    return True, branch, commit_count, head_summary


def _check_remotes(root: Path) -> list[str]:
    """返回 git remote -v 的非空行列表。"""
    proc = _run_git(root, "remote", "-v")
    text = proc.stdout.decode("utf-8", errors="replace").strip()
    return [line for line in text.splitlines() if line.strip()]


def _check_count_objects(root: Path) -> dict[str, str]:
    """返回 git count-objects -vH 的键值字典。"""
    proc = _run_git(root, "count-objects", "-vH")
    info: dict[str, str] = {}
    for line in proc.stdout.decode("utf-8", errors="replace").splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            info[k.strip()] = v.strip()
    return info


def _scan_tracked_files(
    root: Path,
    large_threshold_bytes: int,
) -> tuple[int, list[tuple[int, str]], list[str], list[str], list[str]]:
    """扫描已跟踪文件：总数、大文件清单、高危命名、私钥内容命中、待复核命名。"""
    proc = _run_git(root, "ls-files", "-z")
    files = _split_nul_utf8(proc.stdout)

    large_files: list[tuple[int, str]] = []
    high_risk_names: list[str] = []
    private_key_hits: list[str] = []
    review_names: list[str] = []

    for rel in files:
        # 跳过已删除但仍在索引里的文件
        full = root / rel
        is_high_risk = any(pat.search(rel) for pat in HIGH_RISK_NAME_PATTERNS)
        if is_high_risk:
            high_risk_names.append(rel)
        elif REVIEW_NAME_PATTERN.search(rel):
            # 对所有命中宽泛关键词的已跟踪路径都记录，便于人工复核
            review_names.append(rel)

        if not full.is_file() or full.is_symlink():
            continue

        try:
            size = full.stat().st_size
        except OSError:
            continue

        if size > large_threshold_bytes:
            large_files.append((size, rel))

        # 轻量私钥头扫描：仅扫描 <= 2MB 的文本/疑似凭证文件
        suffix = full.suffix.lower()
        should_scan_content = (
            is_high_risk
            or suffix not in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".mov", ".m4a", ".mp3", ".wav", ".zip", ".gz", ".pdf", ".woff", ".woff2", ".ttf", ".otf"}
        )
        if should_scan_content and size <= MAX_SCAN_BYTES:
            try:
                head_bytes = full.read_bytes()
            except OSError:
                continue
            if PRIVATE_KEY_HEADER_RE.search(head_bytes):
                # 排除本脚本自身的正则字面量说明（通过后缀+明确规则判断）
                if rel != "scripts/backup_preflight.py":
                    private_key_hits.append(rel)

    large_files.sort(key=lambda item: item[0], reverse=True)
    return len(files), large_files, high_risk_names, private_key_hits, review_names


def _scan_untracked_files(root: Path) -> tuple[int, int, list[tuple[int, int, str]]]:
    """扫描未跟踪（未忽略）文件：文件数、总字节数、按前两级目录聚合列表。"""
    proc = _run_git(root, "ls-files", "--others", "--exclude-standard", "-z")
    files = _split_nul_utf8(proc.stdout)

    total_bytes = 0
    grouped_bytes: dict[str, int] = defaultdict(int)
    grouped_counts: dict[str, int] = defaultdict(int)

    for rel in files:
        full = root / rel
        if not full.is_file() or full.is_symlink():
            continue
        try:
            size = full.stat().st_size
        except OSError:
            continue
        total_bytes += size
        key = _group_prefix(rel)
        grouped_bytes[key] += size
        grouped_counts[key] += 1

    grouped = sorted(
        ((sz, grouped_counts[k], k) for k, sz in grouped_bytes.items()),
        key=lambda item: item[0],
        reverse=True,
    )
    return len(files), total_bytes, grouped


def _scan_render_cache_hint(root: Path) -> tuple[int, int]:
    """只读统计 projects/*/.render-cache 的总体积，辅助磁盘治理提示。"""
    projects_dir = root / "projects"
    if not projects_dir.is_dir():
        return 0, 0
    cache_dirs = 0
    total_bytes = 0
    for child in sorted(projects_dir.iterdir()):
        cache = child / ".render-cache"
        if not cache.is_dir():
            continue
        cache_dirs += 1
        for p in cache.rglob("*"):
            if p.is_file() and not p.is_symlink():
                try:
                    total_bytes += p.stat().st_size
                except OSError:
                    continue
    return cache_dirs, total_bytes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="只读异地备份预检脚本（不修改任何 git 配置或文件）")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="待检测的 Git 仓库根目录（默认为脚本所在仓库根目录）",
    )
    parser.add_argument(
        "--large-mb",
        type=float,
        default=10.0,
        help="已跟踪大文件告警阈值，单位 MiB（默认 10）",
    )
    args = parser.parse_args(argv)

    root = args.root.expanduser().resolve()
    if not root.exists():
        print(f"[错误] 指定路径不存在：{root}", file=sys.stderr)
        return 2

    ok, branch, commit_count, head_summary = _check_repo_basics(root)
    if not ok:
        print(f"[错误] 指定路径不是有效 Git 仓库：{root}", file=sys.stderr)
        return 2

    large_threshold_bytes = int(args.large_mb * 1024 * 1024)
    remotes = _check_remotes(root)
    obj_info = _check_count_objects(root)
    tracked_count, large_files, high_risk_names, private_key_hits, review_names = _scan_tracked_files(
        root, large_threshold_bytes
    )
    untracked_count, untracked_bytes, untracked_groups = _scan_untracked_files(root)
    cache_dir_count, cache_bytes = _scan_render_cache_hint(root)

    print("=== 异地备份只读预检报告 ===")
    print(f"仓库根目录：{root}")
    print(f"当前分支：{branch}")
    print(f"提交总数：{commit_count}")
    print(f"最新提交：{head_summary}")
    print(f"已跟踪文件数：{tracked_count}")

    print("\n[1] 远端备份状态 (git remote -v)")
    if remotes:
        for line in remotes:
            print(f"  {line}")
    else:
        print("  ⚠️ 警告：未配置任何 git remote！当前仓库处于【单机本地状态】，无异地备份。")

    print("\n[2] 仓库对象体积 (git count-objects -vH)")
    print(
        f"  松散对象：{obj_info.get('count', '0')}（{obj_info.get('size', '0 bytes')}）"
        f" | 打包数：{obj_info.get('packs', '0')}"
        f" | 打包对象：{obj_info.get('in-pack', '0')}（{obj_info.get('size-pack', '0 bytes')}）"
        f" | 垃圾对象：{obj_info.get('garbage', '0')}（{obj_info.get('size-garbage', '0 bytes')}）"
    )

    print(f"\n[3] 已跟踪大文件清单（> {args.large_mb:g} MiB）")
    if large_files:
        total_large = sum(sz for sz, _ in large_files)
        print(f"  共发现 {len(large_files)} 个大文件，合计 {_format_bytes(total_large)}：")
        for sz, rel in large_files:
            flag = " [超过 100MiB，远端平台可能拒收]" if sz > 100 * 1024 * 1024 else (
                " [超过 50MiB，建议评估 LFS/外置]" if sz > 50 * 1024 * 1024 else ""
            )
            print(f"  - {_format_bytes(sz):>10}  {rel}{flag}")
    else:
        print("  未发现超过阈值的已跟踪大文件。")

    print("\n[4] 未跟踪文件与总体积提示（未被 .gitignore 忽略）")
    if untracked_count:
        print(f"  共 {untracked_count} 个未跟踪文件，总计 {_format_bytes(untracked_bytes)}（不会被 git push 备份）：")
        for sz, cnt, key in untracked_groups[:15]:
            print(f"  - {_format_bytes(sz):>10}  ({cnt:>4} 个文件)  {key}")
        if len(untracked_groups) > 15:
            print(f"  ... 其余 {len(untracked_groups) - 15} 个分组已省略")
    else:
        print("  工作区干净：当前无未跟踪（未忽略）文件。")
    if cache_dir_count:
        print(
            f"  补充提示：检测到 {cache_dir_count} 个 projects/*/.render-cache 目录（已忽略），"
            f"合计约 {_format_bytes(cache_bytes)}，可用 tools/render_cache.py 按需清理。"
        )

    print("\n[5] 敏感文件误入索引排查 (git ls-files)")
    if high_risk_names or private_key_hits:
        print("  🚨 高危告警：检测到疑似真实凭证/私钥已进入 Git 索引，推送前必须立即排查并轮换密钥！")
        for rel in high_risk_names:
            print(f"  - [高危命名] {rel}")
        for rel in private_key_hits:
            print(f"  - [私钥内容] {rel}")
    else:
        print("  ✅ 未发现 .env / 私钥 / 凭证 JSON 等高危文件入库。")

    if review_names:
        non_code = [r for r in review_names if Path(r).suffix.lower() not in DOC_OR_CODE_SUFFIXES]
        print(
            f"  待人工复核命名（含 secret/token/credential 等关键词）：共 {len(review_names)} 个"
            f"（其中非源码/非文档类 {len(non_code)} 个）："
        )
        for rel in (non_code[:10] if non_code else review_names[:10]):
            print(f"  - [复核] {rel}")
        if len(non_code) > 10 or (not non_code and len(review_names) > 10):
            print("  ... 其余同名关键词文件已省略（多为设计令牌 tokens 或测试样例）")

    print("\n[6] 私有远端绑定与推送命令模板（仅供手动审批执行，本脚本未执行）")
    push_branch = branch if branch != "(HEAD 游离)" else "main"
    print("  # 方式 A：首次绑定私有仓库并推送主分支（示例）")
    print("  git remote add origin <PRIVATE_URL> && git push -u origin main")
    if push_branch != "main":
        print(f"  # 当前处于分支 {push_branch}，如仅推当前分支可执行：")
        print(f"  git remote add origin <PRIVATE_URL> && git push -u origin {push_branch}")
    print("  # 方式 B：推送全部分支与标签（含本地归档前快照）")
    print("  git push --all origin && git push --tags origin")

    print("\n说明：以上检查全程只读，未修改任何 git 配置、索引或磁盘文件。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
