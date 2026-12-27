#!/usr/bin/env python3
"""F/T 新格式自动校验、双模型对账、幂等导入与快照撤回兼容门面（已拆分至 tools/ft_intake/）。

用法：
    .venv/bin/python tools/look_intake.py ft scan <任务号或交付目录> [--kind ...] [--field 09]
    .venv/bin/python tools/look_intake.py ft accept <任务号或交付目录> [--kind ...] [--field 09]
    .venv/bin/python tools/look_intake.py ft reconcile <目录A> <目录B> --field 09 [--threshold 0.8]
    .venv/bin/python tools/look_intake.py ft rollback <任务号或导入键>
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools.ft_intake.atlas import (  # noqa: E402, F401
    TERMS_STATE_MAP,
    _field_existing_ids,
    _frozen_asks_path,
    _load_field_schema,
    _next_wid,
    _search_field_terms,
    import_blind,
    import_classify,
    import_research,
    import_terms,
    reconcile_classify,
    scan_blind,
    scan_classify,
    scan_research,
    scan_terms,
)
from tools.ft_intake.cli import accept, main, scan  # noqa: E402, F401
from tools.ft_intake.common import (  # noqa: E402, F401
    ASSET_NAME_RE,
    BANNED_HTML,
    CAMERA_ZH_MAP,
    CODE_RE,
    FLUFF,
    F_TASK_RE,
    IMAGE_AXES_NAMES,
    KINDS,
    LookError,
    MAX_ASSET,
    MAX_HTML,
    MAX_JSON,
    MAX_MD,
    MEDIA_ROLE_ZH,
    PAIR_HINTS,
    PLACEHOLDER_RE,
    SLUG_RE,
    T_TASK_RE,
    UNSTEADY_HTML,
    URL_RE,
    VAR_RE,
    WORK,
    _all_known_ids,
    _atomic_write_text,
    _check_done_marker,
    _check_text_safety,
    _digest,
    _ensure_not_symlink_chain,
    _infer_field,
    _read_json_file,
    _safe_file,
    _save_ledger,
    _snapshot_files,
    _strings,
    _track_write,
    _url_host,
    count_vars,
    infer_kind,
    ledger_path,
    load_ledger,
    locate,
    rollback,
)
from tools.ft_intake.content import (  # noqa: E402, F401
    KIT3_KEYS,
    _merge_page_fields,
    _normalize_camera_kind,
    _resolve_media_duration,
    import_cut_camera,
    import_grade_notes,
    import_layout_compare,
    import_page,
    import_story,
    import_template_meta,
    import_works,
    scan_cut_camera,
    scan_grade_notes,
    scan_layout_compare,
    scan_page,
    scan_story,
    scan_template_meta,
    scan_works,
    verify_cut_with_measure,
)
from tools.ft_intake.media import (  # noqa: E402, F401
    _scan_html_static,
    import_asset,
    import_sound_lab,
    scan_asset,
    scan_sound_lab,
)

__all__ = [
    "ROOT", "LookError", "WORK", "MAX_JSON", "MAX_MD", "MAX_HTML", "MAX_ASSET",
    "F_TASK_RE", "T_TASK_RE", "ASSET_NAME_RE", "URL_RE", "VAR_RE", "SLUG_RE",
    "CODE_RE", "PLACEHOLDER_RE", "FLUFF", "BANNED_HTML", "UNSTEADY_HTML",
    "IMAGE_AXES_NAMES", "CAMERA_ZH_MAP", "MEDIA_ROLE_ZH", "PAIR_HINTS", "KINDS",
    "TERMS_STATE_MAP", "KIT3_KEYS",
    "_strings", "count_vars", "_check_text_safety", "_url_host",
    "_ensure_not_symlink_chain", "_safe_file", "_read_json_file", "_check_done_marker",
    "locate", "infer_kind", "_infer_field",
    "ledger_path", "load_ledger", "_save_ledger", "_digest", "_snapshot_files",
    "_atomic_write_text", "_track_write", "rollback", "_all_known_ids",
    "_field_existing_ids", "_next_wid", "_load_field_schema", "_frozen_asks_path",
    "_search_field_terms",
    "scan_research", "import_research", "scan_terms", "import_terms",
    "scan_classify", "reconcile_classify", "import_classify", "scan_blind", "import_blind",
    "scan_story", "_merge_page_fields", "import_story",
    "_resolve_media_duration", "_normalize_camera_kind", "verify_cut_with_measure",
    "scan_cut_camera", "import_cut_camera",
    "scan_page", "import_page",
    "_scan_html_static", "scan_asset", "import_asset",
    "scan_layout_compare", "import_layout_compare",
    "scan_grade_notes", "import_grade_notes",
    "scan_template_meta", "import_template_meta",
    "scan_works", "import_works",
    "scan_sound_lab", "import_sound_lab",
    "scan", "accept", "main",
]

if __name__ == "__main__":
    raise SystemExit(main())
