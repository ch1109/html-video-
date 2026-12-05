import json

import pytest

from tools._project import tokens_path


def _proj(tmp_path, extra=None):
    p = tmp_path / "projects" / "P"
    p.mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": "P", **(extra or {})}), encoding="utf-8")
    return p


def test_default_is_project_style(tmp_path):
    p = _proj(tmp_path)
    assert tokens_path(p) == p / "style" / "tokens.json"


def test_tokens_path_relative_to_repo_root(tmp_path):
    p = _proj(tmp_path, {"tokensPath": "styles/STYLE-001/candidates/0.1.0/tokens.json"})
    assert tokens_path(p, root=tmp_path) == tmp_path / "styles/STYLE-001/candidates/0.1.0/tokens.json"


def test_tokens_path_must_stay_inside_repo(tmp_path):
    p = _proj(tmp_path, {"tokensPath": "../outside/tokens.json"})
    with pytest.raises(ValueError):
        tokens_path(p, root=tmp_path)
