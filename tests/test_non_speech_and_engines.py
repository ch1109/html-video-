"""S3-T1 非口播时间驱动、多画幅检测与双引擎（hyperframes / html-director）单元测试（AT-27/28）。"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tests.media import make_video
from tools import check_output as co
from tools import emit_timing as et
from tools import project_state as ps
from tools import render as rnd
from tools._fingerprint import director_fingerprint


def _non_speech_project(tmp_path: Path, *, driver: str = "music", engine: str = "hyperframes") -> Path:
    p = tmp_path / "PROJECT-NONSPEECH"
    (p / "plan").mkdir(parents=True)
    pj = {
        "projectId": "PROJECT-NONSPEECH",
        "status": "created",
        "engine": engine,
        "timingDriver": driver,
        "delivery": {"width": 1920, "height": 1080, "fps": 30, "audio": "none" if driver == "silent" else "optional", "frames": 60},
        "checksExpect": {"bgLuma": 13},
    }
    (p / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")
    sb = {
        "fps": 30,
        "timingDriver": driver,
        "beats": [{"frame": 0, "kind": "downbeat"}, {"frame": 30, "kind": "hit"}],
        "scenes": [
            {
                "sceneId": "SC01",
                "shots": [
                    {
                        "shotId": "S001",
                        "startFrame": 0,
                        "endFrameExclusive": 45,
                        "cues": [
                            {
                                "name": "title-in",
                                "frame": 5,
                                "verify": [{"kind": "holdsFor", "selector": "#t1", "minSec": 1.0}],
                            }
                        ],
                    },
                    {"shotId": "S002", "startFrame": 45, "endFrameExclusive": 60, "cues": []},
                ],
            }
        ],
    }
    (p / "plan/storyboard.json").write_text(json.dumps(sb, ensure_ascii=False), encoding="utf-8")
    return p


def test_emit_timing_supports_non_speech_without_timestamps_or_script(tmp_path):
    p = _non_speech_project(tmp_path, driver="silent")
    res = et.emit(p)
    assert res.issues == []
    timing_js = (p / "composition/timing.js").read_text(encoding="utf-8")
    data = json.loads(timing_js[timing_js.index("(") + 1: timing_js.rindex(")")])
    assert data["timingDriver"] == "silent"
    assert data["totalFrames"] == 60
    assert data["captions"] == []
    assert data["cues"] == {"title-in": 5}
    assert len(data["beats"]) == 2

    # 非口播下 holdsFor 与连续性阻断依然生效
    sb_bad = json.loads((p / "plan/storyboard.json").read_text(encoding="utf-8"))
    sb_bad["scenes"][0]["shots"][0]["cues"][0]["frame"] = 30  # 仅剩 0.5s < 1.0s
    (p / "plan/storyboard.json").write_text(json.dumps(sb_bad, ensure_ascii=False), encoding="utf-8")
    res_bad = et.emit(p)
    assert any(i["code"] == "LABEL_HOLD_TOO_SHORT" for i in res_bad.issues)


def test_check_output_landscape_silent_16x9(tmp_path):
    p = _non_speech_project(tmp_path, driver="silent")
    (p / "plan/storyboard.json").unlink()  # 测试无 storyboard 时由 delivery.frames 推算
    v = make_video(tmp_path / "v16x9.mp4", w=480, h=270, seconds=2.0, audio=None)
    pj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    pj["delivery"]["width"] = 480
    pj["delivery"]["height"] = 270
    (p / "project.json").write_text(json.dumps(pj, ensure_ascii=False), encoding="utf-8")

    exp = co.expect_from_project(p)
    assert exp["frames"] == 60 and exp["bgLuma"] == 13 and exp["audio"] == "none"
    res = co.inspect(v, exp)
    states = {c.name: c.state for c in res.checks}
    assert states["spec"] == "pass"
    assert states["duration"] == "pass"
    assert states["audio-present"] == "not-applicable"
    assert states["loudness"] == "not-applicable"
    assert states["edge-silence"] == "not-applicable"
    assert res.final_status() == "pass"


def test_html_director_state_gate_fingerprint_and_render(tmp_path, monkeypatch):
    p = _non_speech_project(tmp_path, driver="music", engine="html-director")
    # 无 script.txt 也可通过非口播 preflight → planned
    assert ps.advance(p, "preflight").issues == []
    assert ps.advance(p, "planned").issues == []

    # 写空资产清单与导演成品文件并过 implemented
    (p / "assets").mkdir(exist_ok=True)
    (p / "assets/assets.json").write_text(json.dumps({"assets": []}), encoding="utf-8")
    (p / "output_video.html").write_text("<html><body>director</body></html>", encoding="utf-8")
    (p / "STYLE_PACK.md").write_text("# STYLE_PACK", encoding="utf-8")
    assert ps.advance(p, "implemented").issues == []

    # 创建检查快照与与当前工程一致的 director-check.json
    (p / "checks/snapshots").mkdir(parents=True)
    (p / "checks/snapshots/f0.png").write_bytes(b"png")
    fp = director_fingerprint(p)
    (p / "checks/director-check.json").write_text(
        json.dumps({"status": "pass", "metrics": {"fingerprint": fp}}), encoding="utf-8"
    )
    assert ps.advance(p, "checked").issues == []

    # 篡改 output_video.html 触发 STALE_CHECK
    (p / "output_video.html").write_text("<html><body>modified</body></html>", encoding="utf-8")
    stale_res = rnd.render(p)
    assert stale_res.status == "blocked"
    assert any(i["code"] == "STALE_CHECK" for i in stale_res.issues)

    # 补充混音资产后再刷新检查指纹并模拟 export_html_video.mjs 渲染成功
    (p / "assets/audio").mkdir(parents=True)
    (p / "assets/audio/mix.wav").write_bytes(b"RIFF")
    (p / "checks/director-check.json").write_text(
        json.dumps({"status": "pass", "metrics": {"fingerprint": director_fingerprint(p)}}), encoding="utf-8"
    )

    captured = {}
    real_run = subprocess.run

    def fake_run(cmd, **kwargs):
        if Path(cmd[0]).name == "ffmpeg":
            return real_run(cmd, **kwargs)
        captured["cmd"] = cmd
        out_path = Path(cmd[cmd.index("--out") + 1])
        make_video(out_path, w=480, h=270, seconds=1.0, audio=None)
        return subprocess.CompletedProcess(cmd, 0, stdout="rendered ok\n", stderr="")

    monkeypatch.setattr(rnd.subprocess, "run", fake_run)
    r = rnd.render(p, changes="初版导演渲染")
    assert r.final_status() == "pass"
    assert "export_html_video.mjs" in " ".join(captured["cmd"])
    assert "--audio" in captured["cmd"]
    pj = json.loads((p / "project.json").read_text(encoding="utf-8"))
    assert pj["status"] == "rendered"
    assert pj["exports"][-1]["render"]["engine"] == "html-director"
