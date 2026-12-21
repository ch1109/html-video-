from session import *
from tools.workbench_feedback import project_lock
p=Path('projects')/load(Q/'ledger.json')['projectId'];cfg=load(p/'project.json');print('latest',cfg['status'],len(cfg['exports']),flush=True)
if cfg['status']=='awaiting_review' and len(cfg['exports'])>=3:
    if not (Q/'pass-6.json').exists():measured('all-six',[sys.executable,'scripts/v3/accept6.py'])
    assert (Q/'pass-6.json').exists()
    subprocess.run([sys.executable,'scripts/v3/regression.py'],check=True)