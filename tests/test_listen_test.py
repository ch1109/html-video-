"""S13-P2-T4：盲听页——标签打乱、页面不泄露来源、评分只记用户本人给的分。"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from tools import listen_test as lt

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="需要 ffmpeg")


def _wav(path: Path, freq: int) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"sine=frequency={freq}:duration=0.5",
                    str(path)], check=True)
    return path


def _setup(tmp_path: Path) -> tuple[Path, dict[str, Path]]:
    proj = tmp_path / "P-LISTEN"
    (proj / "review").mkdir(parents=True)
    src = {"say": _wav(tmp_path / "src" / "say.wav", 300), "qwen3-tts": _wav(tmp_path / "src" / "q.wav", 400),
           "cosyvoice3": _wav(tmp_path / "src" / "c.wav", 500)}
    return proj, src


def test_build_shuffles_and_hides_sources(tmp_path: Path) -> None:
    proj, src = _setup(tmp_path)
    out = lt.build(proj, src, seed=7)
    page = (out / "index.html").read_text(encoding="utf-8")
    key = json.loads((out / "key.json").read_text(encoding="utf-8"))
    assert sorted(key["labels"]) == ["A", "B", "C"] and sorted(key["labels"].values()) == sorted(src)
    for name in list(src) + ["say.wav", "q.wav", "c.wav", "key.json"]:
        assert name not in page  # 页面与音频文件名都不泄露来源，也不去读答案
    assert sorted(p.name for p in out.glob("?.wav")) == ["A.wav", "B.wav", "C.wav"]
    assert lt.build(proj, src, seed=7) and json.loads((out / "key.json").read_text())["labels"] == key["labels"]


def test_parse_scores_and_reveal(tmp_path: Path) -> None:
    proj, src = _setup(tmp_path)
    out = lt.build(proj, src, seed=7)
    labels = json.loads((out / "key.json").read_text(encoding="utf-8"))["labels"]
    res = lt.reveal(proj, "A=4 B=2 C=5；备注：C 最自然")
    assert res["ratedBy"] == "user"
    by_src = {r["source"]: r["score"] for r in res["ratings"]}
    assert by_src == {labels["A"]: 4, labels["B"]: 2, labels["C"]: 5}
    assert res["note"] == "C 最自然"
    assert json.loads((out / "result.json").read_text(encoding="utf-8")) == res


@pytest.mark.parametrize("text", ["A=4 B=2", "A=6 B=2 C=1", "A=4 A=3 B=2 C=1", "随便"])
def test_reveal_rejects_incomplete_or_invalid(tmp_path: Path, text: str) -> None:
    proj, src = _setup(tmp_path)
    lt.build(proj, src, seed=7)
    with pytest.raises(lt.ListenError):
        lt.reveal(proj, text)
    assert not (proj / "review" / "listen-test" / "result.json").exists()
