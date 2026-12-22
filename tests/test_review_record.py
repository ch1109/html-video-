"""独立评审落盘：摘要不符不采信，批准时能用，批准后不可改写。"""
import json

import pytest

from tests.test_workbench import _approve_err, _w3b_ws
from tools import ops_registry, workbench_api


def test_record_is_bound_to_the_exact_video(tmp_path):
    root, proj = _w3b_ws(tmp_path)
    ctx = ops_registry.Ctx(root=root)
    sha = json.loads((proj / "project.json").read_text())["exports"][-1]["sha256"]
    base = dict(projectId=proj.name, version="v001", videoSha256=sha, reviewer="独立评审", status="needs-changes", conclusion="片尾太急")

    def call(**k):
        try:
            return ops_registry.call("review.record", {**base, **k}, ctx)
        except ops_registry.OpError as exc:
            return {"ok": False, "code": exc.code}

    path = proj / "review/v001.independent.json"

    assert call(videoSha256="0" * 64)["code"] == "REVIEW_VIDEO_MISMATCH"
    assert call(version="v009")["code"] == "STALE_VERSION"
    assert call(conclusion=" ")["code"] == "REVIEW_INVALID"
    assert not path.exists()

    assert call()["ok"]
    assert _approve_err(root, version="v001").code == "APPROVE_REVIEW_REQUIRED"
    assert call(status="pass", conclusion="节奏和声音通过")["ok"]
    saved = json.loads(path.read_text())
    assert saved["status"] == "pass" and [h["status"] for h in saved["history"]] == ["needs-changes"]

    done = workbench_api.approve_project(root, proj.name, version="v001")["project"]["approval"]
    assert done["reviewEvidence"]["kind"] == "independent"
    assert call(status="needs-changes")["code"] == "PROJECT_APPROVED"
    assert json.loads(path.read_text()) == saved


def test_changed_file_is_refused(tmp_path):
    root, proj = _w3b_ws(tmp_path)
    export = json.loads((proj / "project.json").read_text())["exports"][-1]
    (proj / export["path"]).write_bytes(b"replaced")
    from tools import review_packet
    with pytest.raises(workbench_api.WorkbenchError) as err:
        review_packet.record_review(proj, "v001", export["sha256"], "独立评审", "pass", "通过")
    assert err.value.code == "REVIEW_VIDEO_MISMATCH"
