from checkpoint import *
import numpy as np
from tools.quick_take import run
p=Path('projects')/load(Q/'tide.json')['projectId']
def frames(v):return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',v,'-vf','scale=192:108','-pix_fmt','gray','-f','rawvideo','-']),dtype=np.uint8).reshape(-1,108,192).astype(np.float32)
a=frames(p/'exports/v001.mp4');b=frames(Q/'stillness.mp4');mae=float(np.abs(a[294:414]-b).mean());control=float(np.abs(a[:120]-b).mean());assert mae<1.5 and control>mae*5,(mae,control)
w=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',Q/'speech.mp4','-ac','1','-ar','48000','-f','f32le','-']),dtype='<f4');onset=float(np.flatnonzero(abs(w)>.016)[0]/48000);assert abs(onset-.20454)<.035,onset
for start,count in [(-1,10),(1,0),(539,2)]:
    try:run(p,start,count)
    except ValueError:continue
    raise AssertionError('invalid range')
save(Q/'seek.json',dict(grayMAE=mae,wrongRangeMAE=control,onset=onset,pauseFromSource=2.69))
(Q/'02.md').write_text(f'''# 第二批 · 三条动态试拍

[无声长镜头](stillness.mp4) · [一百杯咖啡](speech.mp4) · [聚散](metaphor.mp4) · [画面检查](pilots.jpg)

导演工程的风格附件改为自选，保留脚本、输入、素材授权和指纹检查。简报跳过通用审美条目，专项说明已移到独立索引。三条试拍均为临时自包含项目，试拍前后校验了预览目录之外的文件哈希。

海湾从第 294 帧开始，共 120 帧。与原片对应范围逐帧缩至 192×108 检查，平均亮度绝对误差 {mae:.3f}/255，故意错位到片头为 {control:.3f}。杯数由少到多再转为成本占比，切点取自本地合成音频句间停顿。截取后起音 {onset:.3f} 秒，预期 0.205 秒。字幕按句显示，未逐字人工听校。粒子从散点汇成三维结，最后半秒轮廓收拢，保留空间深度。三条均完整解码，起止帧越界被拒绝。测试记录见 stage2-tests.log。

试拍命令为 .venv/bin/python tools/quick_take.py --project projects/{p.name} --start 294 --frames 120。支持导演直写、可选混音与缩放。输出位于 previews/takes，同参数覆盖本次试拍。依赖播放历史的工程需用连续整片渲染核对。''');close(2,['02.md','stage2-tests.log','pilots.jpg','seek.json','stillness.mp4','metaphor.mp4','speech.mp4'],'三类动态局部试拍、起始帧对照、导出区间与音频起点核验')