from produce import *
from verify import verify
p=Path('projects')/load(Q/'tide.json')['projectId']
if not (p/'assets/assets.json').is_file():save(p/'assets/assets.json',dict(assets=[]))
if not (p/'STYLE_PACK.md').exists():
    studio('tide','assemble','no-pack')
    (p/'STYLE_PACK.md').write_text('# 潮汐来信\n镜头固定在海面。玫瑰色远山提供纵深，船身由珊瑚与象牙黄的折面构成。靠近镜头时船速与水面反射宽度同步增长。全片无声。\n')
for step in ['plan','assemble','preview','check']:
    if load(p/'project.json')['status'] in ['implemented','previewed','checked'] and step in ['plan','assemble']:continue
    if not studio('tide',step) and step in ['preview','check']:break
else:
    op('tide-render-note','task.note',taskId=load(Q/'tide.json')['id'],text='纸船与水面试拍已完成，正在生成无声短片。')
    if studio('tide','render','a','纸船经过晨光的无声长镜头。'):verify('tide')
print('status',load(p/'project.json')['status'])