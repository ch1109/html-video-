"""Convert the studio Remotion template's declared captions into timeline clips.
Regenerate an uncaptioned picture layer without touching original source or media.
"""

import json
import shutil
import sys
import tempfile
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import _fingerprint, _remotion, edit
from tools import edit_media as media
from tools.workbench_feedback import project_lock


def generated(path, name):
    return json.JSONDecoder().raw_decode(
        path.read_text().split("export const " + name + " = ", 1)[1]
    )[0]


def convert(p, rev, human):
    with project_lock(p):
        edit.writable(p)
        t = edit.get(p)
        edit.require(t["revision"] == rev, "工程已变化")
        edit.require(
            edit.project_meta.load_cfg(p).get("engine") == "remotion",
            "只适用于 Remotion 工程",
        )
        src = p / "remotion"
        sha = _fingerprint.remotion_fingerprint(p)
        root = src / "src/generated"
        timing = generated(root / "timing.ts", "TIMING")
        tk = generated(root / "tokens.ts", "TOKENS")
        role = generated(root / "tokens.ts", "ROLE")
        edit.require(
            "TIMING.captions" in (src / "src/components/Captions.tsx").read_text()
            and timing.get("captions"),
            "工程未声明独立字幕",
        )
        shots = [
            c
            for c in t["clips"]
            if c.get("sceneId")
            and c["kind"] == "video"
            and c["track"] == "video"
            and c["start"] == c["offset"]
        ]
        edit.require(
            shots
            and sum(c["duration"] for c in shots) == timing["totalFrames"]
            and not any(c["track"] == "caption" for c in t["clips"]),
            "请在重排场景和添加字幕前拆分字幕",
        )
    dest = edit.api.safe_resolve(p, "edit/generated/scene-" + sha[7:23] + ".mp4")
    dest.parent.mkdir(exist_ok=True, parents=True)
    if not dest.exists():
        with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
            stage = Path(tmp)
            shutil.copytree(src / "src", stage / "src")
            shutil.copytree(src / "public", stage / "public")
            (stage / "package.json").write_text('{"private":true}')
            (stage / "node_modules").symlink_to(
                _remotion.ROOT / "node_modules", target_is_directory=True
            )
            (stage / "src/generated/timing.ts").write_text(
                "export const TIMING = "
                + json.dumps(dict(timing, captions=[]))
                + " as const;"
            )
            cp = _remotion.run(
                [
                    "render",
                    "src/index.ts",
                    "Main",
                    "layer.mp4",
                    "--muted",
                    "--codec=h264",
                    "--crf=12",
                    "--image-format=png",
                ],
                cwd=stage,
            )
            if cp.returncode:
                raise RuntimeError((cp.stdout + cp.stderr)[-1600:])
            (stage / "layer.mp4").replace(dest)
    ref = media.reference(p, dest)
    ops = [
        dict(op="update", id=c["id"], patch=dict(src=ref, muted=True)) for c in shots
    ]
    band = tk["safeArea"]["captionBand"]
    font = src / "public/fonts/NotoSansSC-Regular.otf"
    for i, cap in enumerate(timing["captions"]):
        item = dict(
            id="subtitle-" + str(i),
            kind="text",
            name="字幕",
            track="caption",
            start=cap["startFrame"],
            duration=cap["endFrameExclusive"] - cap["startFrame"],
            text=cap["text"],
            color=role["text"],
            fontSize=tk["scale"]["caption"],
            width=t["width"] - band.get("left", 0) - band.get("right", 0),
            y=(band["top"] + band["bottom"] - t["height"]) / 2,
        )
        if font.exists():
            item["fontSrc"] = media.reference(p, font)
        ops.append(dict(op="add", clip=item))
    with project_lock(p):
        edit.require(_fingerprint.remotion_fingerprint(p) == sha, "源工程已变化")
        edit.commit(
            p,
            edit.get(p),
            "apply",
            dict(revision=rev, note="分离 Remotion 场景和字幕", operations=ops),
            human,
        )
    print("AVS_OUTPUT " + json.dumps(dict(url="/files/" + ref, revision=rev + 1)))


if __name__ == "__main__":
    convert(Path(sys.argv[1]), int(sys.argv[2]), sys.argv[3] == "human")
