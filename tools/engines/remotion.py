"""Remotion 引擎（S7）：projects/<PID>/remotion/ 下的 React/TSX 工程，经 tools/_remotion.py 调用 CLI（断网、本机浏览器）。

目录约定：
  remotion/package.json            仅 {"private": true}：把 remotionRoot 定在项目内（publicDir、webpack 缓存都落在这里）
  remotion/tsconfig.json
  remotion/src/index.ts            registerRoot（骨架，导演可改）
  remotion/src/Root.tsx            <Composition id="Main">，尺寸/帧率/时长取自 generated/project.ts
  remotion/src/Video.tsx           按 TIMING.scenes 排 <Sequence>，叠字幕与音轨
  remotion/src/components/Captions.tsx
  remotion/src/scenes/SCxx.tsx     每幕一个组件（default export）；导演 / Agent 编写
  remotion/src/generated/*.ts      工具生成，禁止手改：timing.ts（plan）、tokens.ts / fonts.ts / project.ts / scenes.ts（assemble）
  remotion/public/                 assemble 复制的字体与音轨（不入库）
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any

from tools import _cache, _remotion
from tools._contract import Check, Result
from tools._fingerprint import REMOTION_SKIP_DIRS, remotion_fingerprint
from tools._privacy import node_offline_env
from tools._project import tokens_path
from tools.compile_tokens import TokenError, build_remotion, lint_remotion, load_tokens
from tools.engines._common import need, read_json
from tools.engines.base import EngineSpec

ROOT = Path(__file__).resolve().parent.parent.parent
TSC_BIN = ROOT / "node_modules" / ".bin" / "tsc"
COMPOSITION_ID = "Main"
GEN_HEADER = "/* 自动生成：tools/engines/remotion.py（studio.py assemble）。禁止手改。 */\n"
_SCENE_ID = re.compile(r"^SC\d{2,}$")


def version() -> str:
    pkg = ROOT / "node_modules" / "remotion" / "package.json"
    return "remotion@" + (json.loads(pkg.read_text())["version"] if pkg.is_file() else "unknown")


def rdir(p: Path) -> Path:
    return Path(p).resolve() / "remotion"


def _outside_repo(p: Path, res: Result, severity: str = "blocking") -> bool:
    """依赖（remotion、react、@remotion/fonts）由仓库根 node_modules 提供，webpack/tsc 只会从项目目录逐级向上查找。"""
    if Path(p).resolve().is_relative_to(ROOT):
        return False
    res.add_issue("REMOTION_PROJECT_OUTSIDE_REPO", f"Remotion 工程必须位于仓库目录内（{ROOT}），否则找不到锁定版本的依赖",
                  severity=severity, location=str(p))
    return True


def _cli_error(cp: subprocess.CompletedProcess, limit: int = 900) -> str:
    """CLI 失败原因：先给出含 Error 的行（webpack/tsc 报错在前），再附输出末尾。"""
    text = (cp.stderr or "") + "\n" + (cp.stdout or "")
    errs = [ln.strip() for ln in text.splitlines() if "Error" in ln or "error" in ln][:6]
    tail = text.strip()[-300:]
    return ("\n".join(errs) + ("\n…\n" if errs else "") + tail)[:limit]


# ---------------------------------------------------------------- 骨架模板

PACKAGE_JSON = {"private": True,
                "description": "Remotion 工程（依赖由仓库根 package.json 锁定；本文件只用于把 remotionRoot 定在项目内）"}
TSCONFIG = {
    "compilerOptions": {
        "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler", "jsx": "react-jsx",
        "strict": True, "noEmit": True, "skipLibCheck": True, "esModuleInterop": True,
        "resolveJsonModule": True, "types": [],
    },
    "include": ["src"],
}
INDEX_TS = '''import { registerRoot } from "remotion";
import { Root } from "./Root";

registerRoot(Root);
'''
ROOT_TSX = '''import React from "react";
import { Composition } from "remotion";
import { PROJECT } from "./generated/project";
import { Video } from "./Video";

// 尺寸、帧率、总帧数全部来自 generated/project.ts（由 project.json 与分镜生成），不要在这里写死
export const Root: React.FC = () => (
  <Composition
    id="Main"
    component={Video}
    durationInFrames={PROJECT.durationInFrames}
    fps={PROJECT.fps}
    width={PROJECT.width}
    height={PROJECT.height}
  />
);
'''
VIDEO_TSX = '''import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import "./generated/fonts";
import { PROJECT } from "./generated/project";
import { SCENES } from "./generated/scenes";
import { TIMING } from "./generated/timing";
import { ROLE } from "./generated/tokens";
import { Captions } from "./components/Captions";

// 每幕的帧区间来自分镜（generated/timing.ts）；幕内画面写在 scenes/SCxx.tsx
const SCENE_RANGES: Record<string, readonly [number, number]> = TIMING.scenes;

export const Video: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: ROLE.background }}>
    {Object.entries(SCENE_RANGES).map(([id, [from, end]]) => {
      const Scene = SCENES[id];
      return Scene ? (
        <Sequence key={id} name={id} from={from} durationInFrames={end - from}>
          <Scene />
        </Sequence>
      ) : null;
    })}
    <Captions />
    {PROJECT.audio ? <Audio src={staticFile(PROJECT.audio)} /> : null}
  </AbsoluteFill>
);
'''
CAPTIONS_TSX = '''import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { TIMING } from "../generated/timing";
import { ROLE, TOKENS } from "../generated/tokens";

type Caption = { text: string; startFrame: number; endFrameExclusive: number };
type Band = { top: number; bottom: number; left?: number; right?: number };
type Safe = { top: number; bottom: number; left: number; right: number; captionBand?: Band };

const CAPTIONS: ReadonlyArray<Caption> = TIMING.captions;
const SAFE: Safe = TOKENS.safeArea;
const SCALE: Record<string, number> = TOKENS.scale;

// 口播字幕：逐句按帧切换，位置取 tokens 的字幕带（captionBand），没有则贴底部安全区；
// 托底为背景色的电影式渐变（不用粗描边），常驻不随句子开关（避免句间画面明暗跳变）
export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const cap = CAPTIONS.find((c) => frame >= c.startFrame && frame < c.endFrameExclusive);
  const band = SAFE.captionBand;
  const top = band ? band.top : TOKENS.canvas.height - SAFE.bottom - (SCALE.caption ?? TOKENS.minSize) * 2;
  const bottom = band ? band.bottom : TOKENS.canvas.height - SAFE.bottom;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: top - (bottom - top) * 0.5,
          bottom: 0,
          background: `linear-gradient(to bottom, ${ROLE.background}00, ${ROLE.background}eb 45%, ${ROLE.background}f5)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          top,
          height: bottom - top,
          left: band?.left ?? SAFE.left,
          right: band?.right ?? SAFE.right,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          fontFamily: ROLE.font,
          fontSize: SCALE.caption ?? TOKENS.minSize,
          lineHeight: 1.4,
          color: ROLE.text,
        }}
      >
        {cap ? cap.text : null}
      </div>
    </AbsoluteFill>
  );
};
'''


def _scene_stub(scene_id: str, title: str, font_key: str, big_key: str) -> str:
    return f'''import React from "react";
import {{ AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig }} from "remotion";
import {{ FONT, ROLE, TOKENS }} from "../generated/tokens";

// 占位画面（studio.py assemble 生成）：请由导演 / Agent 按 director-craft 重写为正式画面。
// 约束：动效只由 useCurrentFrame() 驱动；颜色、字体、字号取自 generated/tokens（禁止写死色值与 Math.random / Date / CSS 动画）。
const TITLE = {json.dumps(title, ensure_ascii=False)};

export default function {scene_id}() {{
  const frame = useCurrentFrame();
  const {{ fps }} = useVideoConfig();
  const enter = spring({{ frame, fps, config: {{ damping: 200 }} }});
  return (
    <AbsoluteFill style={{{{ justifyContent: "center", alignItems: "center", padding: TOKENS.safeArea.left }}}}>
      <div
        style={{{{
          fontFamily: FONT.{font_key},
          fontWeight: 900,
          fontSize: TOKENS.scale.{big_key},
          lineHeight: 1.2,
          textAlign: "center",
          color: ROLE.text,
          opacity: enter,
          transform: `translateY(${{interpolate(enter, [0, 1], [40, 0])}}px)`,
        }}}}
      >
        {{TITLE}}
      </div>
    </AbsoluteFill>
  );
}}
'''


def _write_if_absent(path: Path, text: str, res: Result) -> None:
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    res.artifacts.append(str(path))


def scaffold(p: Path, proj: dict, root: Path) -> Result:
    """init 时生成骨架；已存在的文件一律不覆盖（导演写过的代码不会被冲掉）。"""
    res = Result(tool="remotion.scaffold")
    r = rdir(p)
    _write_if_absent(r / "package.json", json.dumps(PACKAGE_JSON, ensure_ascii=False, indent=2) + "\n", res)
    _write_if_absent(r / "tsconfig.json", json.dumps(TSCONFIG, indent=2) + "\n", res)
    _write_if_absent(r / "src" / "index.ts", INDEX_TS, res)
    _write_if_absent(r / "src" / "Root.tsx", ROOT_TSX, res)
    _write_if_absent(r / "src" / "Video.tsx", VIDEO_TSX, res)
    _write_if_absent(r / "src" / "components" / "Captions.tsx", CAPTIONS_TSX, res)
    (r / "src" / "scenes").mkdir(parents=True, exist_ok=True)
    res.nextAction = "写好 plan/storyboard.json 后执行 studio.py plan 与 assemble"
    return res


# ---------------------------------------------------------------- 装配（生成物）

def _storyboard(p: Path) -> dict | None:
    return read_json(p / "plan" / "storyboard.json")


def total_frames(sb: dict) -> int:
    return max(sh["endFrameExclusive"] for sc in sb["scenes"] for sh in sc["shots"])


# 固定种子伪随机（与 tools/runtime/seeded.js 同一算法）：替代 Math.random，保证逐帧渲染两次结果一致
SEEDED_TS = """export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 第 i 个确定值（与调用顺序无关，适合「第 i 个粒子」） */
export const rngAt = (seed: number, i: number): number => mulberry32((seed >>> 0) ^ Math.imul((i + 1) >>> 0, 0x9e3779b1))();
"""


def assemble(p: Path, root: Path) -> Result:
    """生成 tokens.ts / fonts.ts / project.ts / scenes.ts，复制字体与音轨到 public/，为新幕补占位组件。"""
    res = Result(tool="remotion.assemble")
    _outside_repo(p, res, severity="warning")  # 装配只生成文件；打包/检查/渲染时才真正需要依赖
    proj = read_json(p / "project.json") or {}
    r = rdir(p)
    if not (r / "src" / "index.ts").is_file():
        res.issues.extend(scaffold(p, proj, root).issues)
    sb = _storyboard(p)
    if not sb or not sb.get("scenes"):
        res.add_issue("STORYBOARD_MISSING", "缺少 plan/storyboard.json 或没有任何幕", location=str(p / "plan"))
        return res
    if not (r / "src" / "generated" / "timing.ts").is_file():
        res.add_issue("TIMING_TS_MISSING", "缺少 remotion/src/generated/timing.ts，请先执行 studio.py plan", location=str(r))
        return res

    # 1. tokens.ts / fonts.ts + public/fonts
    try:
        tp = tokens_path(p, root)
        t = load_tokens(tp)
    except (ValueError, TokenError, OSError) as exc:
        res.add_issue("TOKENS_INVALID", f"无法读取项目 tokens：{exc}", location=str(p / "project.json"))
        return res
    br = build_remotion(tp, r)
    res.issues.extend(br.issues)
    if any(i["severity"] == "blocking" for i in res.issues):
        return res

    # 2. 音轨 → public/audio/
    from tools.assemble import project_audio_candidates  # 延迟导入：assemble 体量大，且只有装配时需要
    audio_rel = None
    delivery = proj.get("delivery") or {}
    if delivery.get("audio", "required") != "none":
        for cand in project_audio_candidates(p, proj):
            if cand.is_file():
                dst = r / "public" / "audio" / cand.name
                dst.parent.mkdir(parents=True, exist_ok=True)
                if not dst.exists() or dst.stat().st_size != cand.stat().st_size or dst.stat().st_mtime < cand.stat().st_mtime:
                    shutil.copy2(cand, dst)
                audio_rel = f"audio/{cand.name}"
                break
        if audio_rel is None and delivery.get("audio", "required") == "required":
            res.add_issue("AUDIO_MISSING", "delivery.audio=required 但没有找到配音或混音文件", severity="warning",
                          location=str(p / "inputs"))

    # 3. 每幕组件：缺的补占位；generated/scenes.ts 汇总
    fams = sorted(t["typography"]["families"])
    scale = t["typography"]["scale"]
    big_key = max(scale, key=lambda k: scale[k])
    scene_ids = [sc["sceneId"] for sc in sb["scenes"]]
    for sc in sb["scenes"]:
        sid = sc["sceneId"]
        if not _SCENE_ID.match(sid):
            res.add_issue("SCENE_ID_INVALID", f"幕 ID {sid} 不是 SCxx 形式，无法生成组件", location="plan/storyboard.json")
            continue
        _write_if_absent(r / "src" / "scenes" / f"{sid}.tsx",
                         _scene_stub(sid, str(sc.get("title") or sid), fams[0], big_key), res)
    orphans = sorted(x.stem for x in (r / "src" / "scenes").glob("SC*.tsx") if x.stem not in scene_ids)
    if orphans:
        res.add_issue("SCENE_ORPHAN", f"scenes/ 下有分镜里不存在的幕组件：{', '.join(orphans)}（未接入成片）",
                      severity="warning", location=str(r / "src" / "scenes"))
    ok_ids = [s for s in scene_ids if _SCENE_ID.match(s)]
    gen = r / "src" / "generated"
    (gen / "scenes.ts").write_text(
        GEN_HEADER + 'import type React from "react";\n'
        + "".join(f'import {s} from "../scenes/{s}";\n' for s in ok_ids)
        + "\nexport const SCENES: Record<string, React.FC> = {\n" + "".join(f"  {s},\n" for s in ok_ids) + "};\n",
        encoding="utf-8")

    # 4. project.ts
    project_ts = {"projectId": proj.get("projectId", p.name), "width": int(delivery.get("width", 1080)),
                  "height": int(delivery.get("height", 1920)), "fps": int(delivery.get("fps", 30)),
                  "durationInFrames": total_frames(sb), "audio": audio_rel}
    (gen / "project.ts").write_text(GEN_HEADER + "export const PROJECT = "
                                    + json.dumps(project_ts, ensure_ascii=False, indent=2) + " as const;\n", encoding="utf-8")
    (gen / "seeded.ts").write_text(GEN_HEADER + SEEDED_TS, encoding="utf-8")
    res.artifacts += [str(gen / "scenes.ts"), str(gen / "project.ts"), str(gen / "seeded.ts")]
    res.metrics.update(scenes=len(ok_ids), audio=audio_rel, durationInFrames=project_ts["durationInFrames"])
    res.nextAction = "编写 scenes/SCxx.tsx 后执行 studio.py preview / check"
    return res


# ---------------------------------------------------------------- 门禁

def fingerprint(p: Path) -> str:
    return remotion_fingerprint(p)


def gate_implemented(p: Path, proj: dict) -> list[str]:
    return need(p, "remotion/src/index.ts", "remotion/src/Root.tsx", "remotion/src/generated/tokens.ts",
                "remotion/src/generated/timing.ts", "remotion/src/generated/project.ts")


def gate_checked(p: Path, proj: dict) -> list[str]:
    miss = need(p, "checks/remotion-check.json", "checks/tokens-lint.json")
    if miss:
        return miss
    rc, tl = read_json(p / "checks/remotion-check.json") or {}, read_json(p / "checks/tokens-lint.json") or {}
    out = []
    if rc.get("status") not in ("pass", "needs-review"):
        out.append("GATE_NOT_PASSED:remotion check 未通过")
    if tl.get("status") not in ("pass", "needs-review"):
        out.append("GATE_NOT_PASSED:tokens lint 未通过")
    cur = remotion_fingerprint(p)
    for name, rep in (("remotion check", rc), ("tokens lint", tl)):
        if (rep.get("metrics") or {}).get("fingerprint") != cur:
            out.append(f"STALE_CHECK:{name} 报告与当前 Remotion 工程不一致（检查后工程被改动），须重跑")
    return out


# ---------------------------------------------------------------- 打包 / 检查 / 预览 / 渲染

def _bundle(p: Path, res: Result) -> Path | None:
    out = rdir(p) / "out" / "bundle"
    cp = _remotion.run(["bundle", "src/index.ts", f"--out-dir={out}"], cwd=rdir(p), timeout=600)
    if cp.returncode != 0 or not (out / "index.html").is_file():
        res.add_issue("REMOTION_BUNDLE_FAILED", _cli_error(cp), location=str(rdir(p)))
        return None
    return out


_COMP_LINE = re.compile(r"^(\S+)\s+(\d+(?:\.\d+)?)\s+(\d+)x(\d+)\s+(\d+)\b", re.M)


def list_compositions(p: Path, bundle: Path, res: Result) -> dict[str, dict[str, int | float]] | None:
    cp = _remotion.run(["compositions", str(bundle)], cwd=rdir(p), timeout=300)
    if cp.returncode != 0:
        res.add_issue("REMOTION_COMPOSITIONS_FAILED", _cli_error(cp), location=str(rdir(p)))
        return None
    return {m.group(1): {"fps": float(m.group(2)), "width": int(m.group(3)), "height": int(m.group(4)),
                         "durationInFrames": int(m.group(5))} for m in _COMP_LINE.finditer(cp.stdout)}


def typecheck(p: Path) -> subprocess.CompletedProcess:
    return subprocess.run([str(TSC_BIN), "-p", str(rdir(p) / "tsconfig.json")], cwd=ROOT, env=node_offline_env(),
                          capture_output=True, text=True, timeout=300)


def check(p: Path, proj: dict, root: Path, res: Result) -> bool:
    if _outside_repo(p, res):
        return False
    r = rdir(p)
    fp = remotion_fingerprint(p)
    # 1. tokens lint（颜色/字体/字号/确定性）
    try:
        t = load_tokens(tokens_path(p))
    except (ValueError, TokenError, OSError) as exc:
        res.add_issue("TOKENS_INVALID", f"无法读取项目 tokens：{exc}", location=str(p / "project.json"))
        return False
    tl = lint_remotion(t, r / "src")
    tl.metrics["fingerprint"] = fp
    tl_path = p / "checks" / "tokens-lint.json"
    tl_path.parent.mkdir(parents=True, exist_ok=True)
    tl_path.write_text(json.dumps(tl.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.issues.extend(tl.issues)
    if tl.final_status() not in ("pass", "needs-review"):
        return False

    rc = Result(tool="remotion_check")
    # 2. TypeScript 类型检查
    tc = typecheck(p)
    if tc.returncode != 0:
        rc.add_check(Check("typecheck", "fail", None, (tc.stdout or tc.stderr)[-800:]))
        rc.add_issue("REMOTION_TYPECHECK_FAILED", (tc.stdout or tc.stderr)[-800:], location=str(r / "src"))
    else:
        rc.add_check(Check("typecheck", "pass", None, "tsc --noEmit 无错误"))
    # 3. composition 与分镜 / 交付规格一致
    if not rc.issues:
        bundle = _bundle(p, rc)
        comps = list_compositions(p, bundle, rc) if bundle else None
        if comps is not None:
            main = comps.get(COMPOSITION_ID)
            delivery = proj.get("delivery") or {}
            sb = _storyboard(p) or {}
            want = {"fps": float(delivery.get("fps", 30)), "width": int(delivery.get("width", 1080)),
                    "height": int(delivery.get("height", 1920)),
                    "durationInFrames": total_frames(sb) if sb.get("scenes") else None}
            if not main:
                rc.add_issue("REMOTION_COMPOSITION_MISSING", f"bundle 中没有 id={COMPOSITION_ID} 的 Composition（现有：{list(comps)}）",
                             location=str(r / "src" / "Root.tsx"))
            else:
                diff = {k: (main[k], v) for k, v in want.items() if v is not None and main[k] != v}
                rc.add_check(Check("composition", "fail" if diff else "pass", main,
                                   "与 project.json delivery 及分镜总帧数一致" if not diff else f"不一致（实际, 期望）：{diff}"))
                if diff:
                    rc.add_issue("REMOTION_COMPOSITION_MISMATCH", f"Main 的规格与交付/分镜不一致：{diff}", location=str(r / "src"))
    rc.metrics["fingerprint"] = fp
    rc.metrics["engine"] = version()
    out_p = p / "checks" / "remotion-check.json"
    out_p.write_text(json.dumps(rc.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.issues.extend(rc.issues)
    res.artifacts += ["checks/tokens-lint.json", "checks/remotion-check.json"]
    if rc.final_status() not in ("pass", "needs-review"):
        return False
    _cache.record_step(p, "check", fp, [tl_path, out_p])
    return True


def snapshot_frames(sb: dict) -> list[tuple[str, int]]:
    """每幕取中点帧（与 hyperframes snapshot 的「每幕一张」对应）。"""
    out = []
    for sc in sb.get("scenes", []):
        a, b = sc["shots"][0]["startFrame"], sc["shots"][-1]["endFrameExclusive"]
        out.append((sc["sceneId"], (a + b - 1) // 2))
    return out


def make_snapshots(p: Path, snap_dir: Path, res: Result) -> bool | None:
    if not (rdir(p) / "src" / "index.ts").is_file():
        return None
    if _outside_repo(p, res):
        return False
    sb = _storyboard(p)
    if not sb or not sb.get("scenes"):
        res.add_issue("STORYBOARD_MISSING", "缺少分镜，无法确定预览帧", location=str(p / "plan"))
        return False
    for old in snap_dir.iterdir():
        if old.is_dir():
            shutil.rmtree(old, ignore_errors=True)
    bundle = _bundle(p, res)
    if not bundle:
        return False
    for sid, frame in snapshot_frames(sb):
        out = (Path(snap_dir).resolve() / f"{sid}-f{frame:05d}.png")
        cp = _remotion.run(["still", str(bundle), COMPOSITION_ID, str(out), f"--frame={frame}"], cwd=rdir(p), timeout=300)
        if cp.returncode != 0 or not out.is_file():
            res.add_issue("PREVIEW_SNAPSHOT_FAILED", f"{sid} 第 {frame} 帧：{_cli_error(cp)}", location=str(snap_dir))
            return False
    return True


def render(p: Path, proj: dict, out_rel: str, quality: str, log: Path, res: Result,
           t0: float) -> tuple[str, dict[str, Any], float] | None:
    if _outside_repo(p, res):
        return None
    if out_rel.endswith(".mov"):  # S12：透明母版（官方要求 PNG 帧 + yuva444p10le）
        # 不指定时母版没有颜色标记，Apple 解码会偏色（S12-T5）；bt709 让矩阵与标记一致
        codec = ["--codec=prores", "--prores-profile=4444", "--image-format=png", "--pixel-format=yuva444p10le",
                 "--color-space=bt709"]
        extra: list[str] = []
    else:
        codec = ["--codec=h264"]
        extra = ["--crf=28"] if quality == "draft" else []
    args = ["render", "src/index.ts", COMPOSITION_ID, str((p / out_rel).resolve()), *codec, *extra]
    cp = _remotion.run(args, cwd=rdir(p), timeout=3600)
    wall = round(time.monotonic() - t0, 2)
    log.write_text((cp.stdout or "") + "\n--- stderr ---\n" + (cp.stderr or ""), encoding="utf-8")
    if cp.returncode != 0 or not (p / out_rel).exists():
        res.add_issue("RENDER_FAILED", f"Remotion 渲染失败（退出码 {cp.returncode}），见日志", location=str(log), retryable=True)
        return None
    meta = {
        "command": " ".join(["remotion render src/index.ts", COMPOSITION_ID, out_rel, *codec, *extra]),
        "engine": version(),
        "reportedRenderSec": None,
        "wallSec": wall,
        "log": str(log.relative_to(p)),
    }
    return remotion_fingerprint(p), meta, wall


def studio(p: Path, port: int) -> tuple[list[str], Path]:
    # --disable-ask-ai：关闭 Studio 内的 Ask AI（会把提问发往 remotion.dev）
    return ["studio", "src/index.ts", "--port", str(port), "--ipv4", "--disable-ask-ai"], rdir(p)


# Studio 前端（运行在用户浏览器，不受 NODE_OFFLINE 约束）实测的外连（2026-12-07，4.0.549，puppeteer 拦截记录）：
STUDIO_BROWSER_EGRESS = (
    "打开时向 bugs.remotion.dev 查询本版本已知缺陷（只带版本号，无开关可关）",
    "仅在时间轴字体字段里编辑字体时请求 fonts.googleapis.com",
)


AGENT_BRIEF = """本项目使用 **Remotion 引擎**（React/TSX），工程在 `remotion/`。
- **动手前先调用 Skill 工具加载 `remotion-avs`**（若不可用，用 Read 读 `.claude/skills/remotion-avs/SKILL.md`），按其中本仓库规则与 vendor 方法论编写。
- 可编辑：`remotion/src/scenes/SCxx.tsx`（每幕一个 default export 组件）、`remotion/src/components/`、`Video.tsx`；
  **禁止手改** `remotion/src/generated/`（timing/tokens/fonts/project/scenes 均由 studio.py plan / assemble 生成）；新增幕改分镜后重跑 plan 与 assemble。
- 颜色、字体、字号只取项目 tokens（引用 `generated/tokens` 的 TOKENS / FONT / ROLE，或内联 tokens 中的字面值）；
  动效只能由 `useCurrentFrame()`、`interpolate`、`spring`、`Easing` 驱动，禁止 Math.random、Date、setTimeout、CSS animation/transition（tokens lint 会拦）。
- 只能用已安装的 `remotion` 核心包与 `@remotion/fonts`；不运行 npx / remotion / npm 命令，assemble → preview → check → render 一律经 `studio.py`。
- assemble 生成的幕组件只是占位（居中标题 + 淡入），首版必须按 director-craft 重写为正式画面。"""


SPEC = EngineSpec(
    id="remotion",
    label="Remotion",
    description="React/TSX 程序化视频工程（remotion/），导演直写组件，可在 Remotion Studio 中调试",
    fingerprint=fingerprint,
    gate_implemented=gate_implemented,
    gate_checked=gate_checked,
    make_snapshots=make_snapshots,
    check=check,
    render=render,
    supports={"recipes": False, "assemble": True},
    studio_label="Remotion Studio",
    timing_file="remotion/src/generated/timing.ts",
    scaffold=scaffold,
    assemble=assemble,
    studio=studio,
    agent_brief=AGENT_BRIEF,
    clone_sources=("remotion",),
    clone_skip=REMOTION_SKIP_DIRS,
)
