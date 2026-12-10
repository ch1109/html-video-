#!/usr/bin/env python3
"""S13-P2 盲听页：同一脚本的几版配音随机标成 A/B/C…，用户逐条 1–5 分；揭晓后写结果。

- build：音频改名为 A.wav…（文件名不泄露来源），答案只写在 key.json（页面不读取），产出 review/listen-test/index.html。
- reveal：用户把页面生成的一行评分（如「A=4 B=2 C=5；备注：…」）交给 Agent，按 key.json 揭晓并写 result.json，
  ratedBy 固定为 user——评分只能来自用户本人，Agent 不得代打（AGENTS.md：严禁虚构用户验收）。

用法：listen_test.py build --project P --version say=path --version qwen3-tts=path [--seed N]
      listen_test.py reveal --project P --scores "A=4 B=2 C=5；备注：…"
"""
from __future__ import annotations

import argparse
import html
import json
import random
import re
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

SCORE_RE = re.compile(r"\b([A-Z])\s*[=：:]\s*([1-5])\b")
NOTE_RE = re.compile(r"备注\s*[：:]\s*(.+)$", re.S)


class ListenError(ValueError):
    pass


def out_dir(project: Path) -> Path:
    return project / "review" / "listen-test"


def _page(labels: list[str], title: str) -> str:
    rows = "\n".join(
        f'''<section class="item"><h2>{lab}</h2><audio controls preload="metadata" src="{lab}.wav"></audio>
<div class="scores" role="radiogroup" aria-label="{lab} 的评分">{"".join(
            f'<label><input type="radio" name="{lab}" value="{v}"><span>{v}</span></label>' for v in range(1, 6))}</div></section>'''
        for lab in labels)
    return f'''<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title><style>
:root{{--bg:#F7F6F3;--surface:#FFF;--ink:#18181B;--ink2:#52525B;--line:rgba(24,24,27,.12);--accent:#C93B2B}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "PingFang SC","Noto Sans SC",-apple-system,sans-serif}}
main{{max-width:640px;margin:0 auto;padding:32px 20px 64px}}h1{{font-size:22px;margin:0 0 6px}}p.lead{{color:var(--ink2);margin:0 0 24px}}
.item{{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:12px}}
.item h2{{margin:0 0 8px;font-size:18px;letter-spacing:.04em}}audio{{width:100%}}
.scores{{display:flex;gap:8px;margin-top:10px}}.scores label{{flex:1}}.scores input{{position:absolute;opacity:0}}
.scores span{{display:block;text-align:center;padding:8px 0;border:1px solid var(--line);border-radius:8px;cursor:pointer;font-variant-numeric:tabular-nums}}
.scores input:checked+span{{background:var(--ink);color:#fff;border-color:var(--ink)}}.scores input:focus-visible+span{{outline:2px solid var(--accent);outline-offset:2px}}
textarea{{width:100%;min-height:64px;padding:10px;border:1px solid var(--line);border-radius:8px;font:inherit}}
button{{margin-top:12px;padding:10px 16px;border:0;border-radius:8px;background:var(--ink);color:#fff;font:inherit;cursor:pointer}}
#out{{margin-top:12px;padding:12px;background:var(--surface);border:1px dashed var(--line);border-radius:8px;word-break:break-all;display:none}}
</style></head><body><main>
<h1>{html.escape(title)}</h1>
<p class="lead">同一段脚本的几版配音，顺序已打乱。逐条听完，按「能不能直接用于发布」打 1–5 分（5 = 可以直接发）。
打完点「生成结果」，把那一行文字发给 Claude；揭晓后才会告诉你每一版是什么。</p>
{rows}
<label for="note">备注（可选）</label><textarea id="note" placeholder="例如：B 语气最自然，但第三句有点赶"></textarea>
<button type="button" id="go">生成结果</button><div id="out" aria-live="polite"></div>
</main><script>
document.getElementById("go").addEventListener("click", () => {{
  const labs = {json.dumps(labels)};
  const parts = labs.map(l => {{ const v = document.querySelector(`input[name="${{l}}"]:checked`); return v ? `${{l}}=${{v.value}}` : null; }});
  const out = document.getElementById("out"); out.style.display = "block";
  if (parts.includes(null)) {{ out.textContent = "还有没打分的版本：" + labs.filter((l, i) => !parts[i]).join("、"); return; }}
  const note = document.getElementById("note").value.trim().replace(/\\s+/g, " ");
  out.textContent = parts.join(" ") + (note ? "；备注：" + note : "");
}});
</script></body></html>
'''


def build(project: str | Path, versions: dict[str, Path], *, seed: int | None = None,
          title: str = "配音盲听") -> Path:
    if not 2 <= len(versions) <= 6:
        raise ListenError("盲听需要 2–6 个版本")
    proj = Path(project)
    d = out_dir(proj)
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    names = sorted(versions)
    random.Random(seed).shuffle(names)
    labels = {chr(ord("A") + i): n for i, n in enumerate(names)}
    for lab, name in labels.items():
        src = Path(versions[name])
        if not src.is_file():
            raise ListenError(f"找不到 {name} 的音频：{src}")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-ar", "48000", "-ac", "2", "-map_metadata", "-1",
                        str(d / f"{lab}.wav")], check=True)
    (d / "key.json").write_text(json.dumps({"labels": labels, "seed": seed,
                                            "sources": {n: str(versions[n]) for n in names},
                                            "builtAt": datetime.now().isoformat(timespec="seconds")},
                                           ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (d / "index.html").write_text(_page(list(labels), title), encoding="utf-8")
    return d


def reveal(project: str | Path, text: str) -> dict:
    d = out_dir(Path(project))
    key = json.loads((d / "key.json").read_text(encoding="utf-8"))
    labels: dict[str, str] = key["labels"]
    main_part = NOTE_RE.split(text)[0]
    pairs = SCORE_RE.findall(main_part)
    seen = [lab for lab, _ in pairs]
    if len(seen) != len(set(seen)):
        raise ListenError("同一版本打了两次分")
    if sorted(seen) != sorted(labels):
        raise ListenError(f"需要给 {'、'.join(sorted(labels))} 每版各打一个 1–5 分")
    note_m = NOTE_RE.search(text)
    result = {"ratedBy": "user", "ratedAt": datetime.now().isoformat(timespec="seconds"), "raw": text.strip(),
              "note": note_m.group(1).strip() if note_m else "",
              "ratings": [{"label": lab, "source": labels[lab], "score": int(v)} for lab, v in sorted(pairs)]}
    (d / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--project", required=True)
    b.add_argument("--version", action="append", required=True, help="来源名=音频路径")
    b.add_argument("--seed", type=int)
    r = sub.add_parser("reveal")
    r.add_argument("--project", required=True)
    r.add_argument("--scores", required=True)
    a = ap.parse_args(argv)
    try:
        if a.cmd == "build":
            vers = dict(v.split("=", 1) for v in a.version)
            print(json.dumps({"ok": True, "dir": str(build(a.project, {k: Path(p) for k, p in vers.items()}, seed=a.seed))},
                             ensure_ascii=False))
        else:
            print(json.dumps({"ok": True, **reveal(a.project, a.scores)}, ensure_ascii=False, indent=2))
    except (ListenError, OSError, KeyError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
