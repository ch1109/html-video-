"""S15-T1.1：工作台用语表（workbench/js/words.js）的单测，用 node 跑 tests/words_check.mjs。"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(shutil.which("node") is None, reason="需要 node")
def test_words_js():
    cp = subprocess.run(["node", str(ROOT / "tests/words_check.mjs")], cwd=ROOT, capture_output=True, text=True, timeout=60)
    assert cp.returncode == 0, cp.stderr
    assert "words.js ok" in cp.stdout
