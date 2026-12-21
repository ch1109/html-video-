"""Replace a JSON document only after flushing its complete contents."""
import json
import os
import tempfile
from pathlib import Path


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        try:
            f.write(
                json.dumps(
                    value, ensure_ascii=False, allow_nan=False, indent=2
                ).encode()
            )
            f.flush()
            os.fsync(f.fileno())
            os.replace(f.name, path)
        finally:
            Path(f.name).unlink(missing_ok=True)
