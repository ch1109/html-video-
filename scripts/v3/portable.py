"""Build a local, self-contained comparison gallery from already checked cuts."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

from session import ROOT, Q, load, save
from tools._fingerprint import file_sha256


def build():
    gallery = (Q / 'index.html').read_text()
    data = load(Q / 'films.json')
    inputs = {}
    assert len(data) == 6
    for row in data:
        poster = row['poster']
        assert re.fullmatch('[a-z]+-poster[.]jpg', poster)
        inputs[poster] = Q / poster
        for cut in ['first', 'final']:
            path = (Q / row[cut]).resolve(strict=True)
            assert path.parent == ROOT / 'projects' / row['project'] / 'exports'
            proof = load(Q / f"{row['key']}-{path.stem}-proof.json")
            assert file_sha256(path) == proof['hash']
            relative = 'media/' + row['key'] + '-' + path.name
            inputs[relative] = path
            assert row[cut] in gallery
            gallery = gallery.replace(row[cut], relative)
    assert '../' not in gallery and '/Users/' not in gallery
    assert not re.search(r'(?:https?:)?//[^ ]+[.](?:com|org|cn|io)/', gallery)
    docs = {'index.html': gallery.encode(), '打开说明.txt':
            '请完整解压，再打开 index.html。选片后可比较初稿与改稿、跳到改动位置、切换声音。\n《一拍之间》含快速运动与高对比图形。两条中文解说使用合成声音。\n这里只播放成片。需要写意见或验收时，请回到原工作台。\n'.encode()}
    hashes = {key: file_sha256(p) for key, p in inputs.items()}
    hashes.update({name: hashlib.sha256(data).hexdigest() for name, data in docs.items()})
    docs['SHA256.txt'] = ''.join(f'{value}  {name}\n' for name, value in sorted(hashes.items())).encode()
    target = Q / 'AVS-V3-screening.zip'
    with tempfile.TemporaryDirectory(dir=Q) as tmp:
        tmp = Path(tmp)
        draft = tmp / target.name
        with zipfile.ZipFile(draft, 'w') as z:
            for name in sorted([*inputs, *docs]):
                meta = zipfile.ZipInfo(name, date_time=(2026, 12, 16, 0, 0, 0))
                meta.external_attr = 0o100644 << 16
                z.writestr(meta, docs[name] if name in docs else inputs[name].read_bytes())
        extracted = tmp / 'extract'
        with zipfile.ZipFile(draft) as z:
            assert z.testzip() is None
            z.extractall(extracted)
        for name, digest in hashes.items():
            assert file_sha256(extracted / name) == digest
        with (Q / 'package-browser.log').open('w') as log:
            subprocess.run(['node', 'scripts/v3/screen.mjs', str(extracted)], stdout=log, stderr=subprocess.STDOUT, timeout=150, check=True)
        draft.replace(target)
    result = dict(file=target.name, bytes=target.stat().st_size, sha256=file_sha256(target), entries=hashes)
    save(Q / 'screening.json', result)
    print('ok', target, result['bytes'], len(hashes))


if __name__ == '__main__':
    build()
