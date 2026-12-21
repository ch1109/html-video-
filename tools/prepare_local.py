"""Prepare a project-local image, preview or PCM track from a local file without touching originals."""
from __future__ import annotations
import argparse, hashlib, json, os, subprocess, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:sys.path.insert(0,str(ROOT))
from tools._fingerprint import file_sha256
from tools._privacy import privacy_env


def prepare(project, source, kind, *, width=960, second=0, attribution=''):
    p=Path(project).resolve();source=Path(source).resolve(strict=True)
    if not any(source.is_relative_to(base) for base in (p,ROOT/'inbox',ROOT/'media')):
        raise ValueError('请选择项目、素材库或收件箱中的文件')
    if kind not in ('thumbnail','rgba','voice') or not 2<=width<=7680 or not 0<=second<=86400:raise ValueError('无效的准备参数')
    cache=p/'previews'/'prepared'
    if cache.resolve()!=cache:raise ValueError('输出路径无效')
    cache.mkdir(exist_ok=True,parents=True)
    digest=file_sha256(source);key=hashlib.sha256(json.dumps([2,digest,kind,width,second]).encode()).hexdigest()
    target=cache/(key+{'thumbnail':'.jpg','rgba':'.png','voice':'.wav'}[kind]);sidecar=target.with_suffix('.json');cached=False
    if target.is_symlink() or sidecar.is_symlink():
        raise ValueError('准备文件不能是符号链接')
    try:
        m = json.loads(sidecar.read_text())
        cached = (target.is_file() and m['hash'] == file_sha256(target) and m['sourceHash'] == digest
                  and m['kind'] == kind and m['width'] == width and m['second'] == second
                  and isinstance(m['sources'], list))
    except (OSError,KeyError,ValueError,TypeError):pass
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        if not cached:
            dest=Path(tmp)/target.name
            cmd=['ffmpeg','-v','error','-nostdin','-protocol_whitelist','file,pipe','-ss',str(second),'-i',str(source)]
            if kind=='voice':cmd+=['-vn','-ac','1','-ar','48000','-c:a','pcm_s16le']
            else:cmd+=['-an','-frames:v','1','-vf',f'scale={width}:-2:flags=lanczos,format='+('rgba' if kind=='rgba' else 'yuvj420p'),'-q:v','2']
            subprocess.run(cmd+[str(dest)],env=privacy_env(),check=True,timeout=600)
            if not dest.is_file() or not dest.stat().st_size or file_sha256(source)!=digest:raise ValueError('素材为空或处理期间有变动')
            m=dict(hash=file_sha256(dest),sourceHash=digest,kind=kind,second=second,width=width,sources=[]);dest.replace(target)
        ident=next(str(source.relative_to(b)) for b in [ROOT,p] if source.is_relative_to(b))
        row=dict(path=ident,attribution=attribution)
        if row not in m['sources']:
            m['sources'].append(row);meta=Path(tmp)/sidecar.name;meta.write_text(json.dumps(m,ensure_ascii=False,indent=2));meta.replace(sidecar)
    return {'path':str(target),'cacheHit':cached,**m}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('project');parser.add_argument('source');parser.add_argument('kind',choices=['thumbnail','rgba','voice']);parser.add_argument('--second',type=float,default=0);parser.add_argument('--width',type=int,default=960);parser.add_argument('--attribution',default='');print(json.dumps(prepare(**vars(parser.parse_args())),ensure_ascii=False))
