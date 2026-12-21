"""Inventory the actual baseline, including untracked working files. Never edit projects."""
from session import *
import re, collections
policies=[('按需调用','director|cinema|scenography|animatic|trial|motion|art_|recipe|style|lens|words|_cues|refer|study|effect|toolbox|palette|continuity|ref_|story-frames|plate|craft|learn-|voice|shot|remotion|hyperframes|blender|manim|tts|matte|upscale|alpha'),('自动化','render|cache|fingerprint|check|task|progress|feedback|revision|ingest|media|audio|frame|align|timing|contact|evidence|version_diff|snapshot|qc_|audit|review_map|ledger|preview|jobs|deliver|export|asset|scene_audit|batch'),('合并','compare_|review_packet|repro|handoff|^inbox|direction|_prompt|first_cut'),('移出默认流程','benchmark|promote|library|standards|sync_registry|experiment|create-style|style-genome|recipe-contract|admin|_budget|vendor|sfx|_remotion'),('保留','.*')]
paths=[Path(x) for x in ('AGENTS.md','CLAUDE.md','START_CODEX.md','PRD.md','README.md','quality/LESSONS.md','system/DOCUMENTATION.md')]
for d,gl in [('system/workflows','*.md'),('system/standards','*.md'),('tools','*.py'),('tools','*.mjs'),('tools/engines','*.py'),('workbench','*.js'),('workbench/js','*.js'),('workbench','*.html'),('workbench','*.css')]:paths+=sorted(Path(d).glob(gl))
paths+=sorted(Path('styles').glob('*/**/design.md'))+sorted(Path('scenes').glob('*/**/recipe.json'))
blob=[]; rows=[]; flags=[]
for f in paths:
    if not f.exists():continue
    s=f.read_text();short=f.name;decision=next(k for k,rx in policies if re.search(rx,short));digest=hashlib.sha256(s.encode()).hexdigest();blob.append([str(f),digest])
    rows.append([str(f),len(s.splitlines()),decision]);
    for n,line in enumerate(s.splitlines(),1):
        if re.search(r'必须|禁止|每次|强制|严禁|一律|必须先|不得|门禁|必答|需要用户|请将指令|复制.*指令|STYLE_PACK|ARTIFACT_MISSING|STATIC_|BLANK_|AUDIO_MISSING|APPROVAL_REQUIRED',line):flags.append([str(f),n,line.strip()[:185]])
ops=json.loads(Path('system/registry/ops.json').read_text());ops=ops.get('ops',[]) if isinstance(ops,dict) else ops
projects=[]
for f in sorted(Path('projects').glob('*/project.json')):
    d=load(f);e=d.get('exports',[]);projects.append([f.parent.name,d.get('engine'),d.get('status'),len(e),sum(1 for x in e if (f.parent/x.get('path','')).is_file()),(f.parent/'plan/storyboard.json').is_file()])
def table(name,header,rows):
    text=['| '+' | '.join(header)+' |','|'+'---|'*len(header)]
    for row in rows:text.append('| '+' | '.join(str(x).replace('|','／').replace('\n',' ') for x in row)+' |')
    (Q/name).write_text('\n'.join(text)+'\n')
table('inventory.md',['文件','行','初筛建议'],rows);table('constraints.md',['来源','行','原文摘录'],flags);table('history.md',['项目','引擎','状态','导出','在盘','有分镜'],projects)
table('operations.md',['操作','权限','用途','建议'],[(o['id'],o['level'],o['summary'],'保留' if o['level']=='human' else next(k for k,rx in policies if re.search(rx,o['id']))) for o in ops]);save(Q/'baseline.json',dict(files=blob,count=len(rows),flags=len(flags),ops=len(ops),projects=projects));print(len(rows),len(flags),len(ops),len(projects))
