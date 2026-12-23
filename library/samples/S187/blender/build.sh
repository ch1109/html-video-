#!/bin/bash
# 重做双城同刻的预渲染画面与环境声。在仓库根目录运行；渲染经断网沙箱。
set -euo pipefail
out=$(mktemp -d); as=library/samples/S187/assets
for s in a b; do mkdir -p "$out/$s"; .venv/bin/python - "$s" "$out/$s" <<'P' &
import sys; sys.path.insert(0, ".")
from pathlib import Path
from tools import _local_tools as lt
side, out = sys.argv[1:]
cp = lt.run([str(lt.require("blender")), "-b", "--factory-startup", "--offline-mode", "--python-exit-code", "1", "--python",
             str(Path("library/samples/S187/blender/doors.py").resolve()), "--", "--out", out, "--side", side], cwd=Path(out), timeout=1800)
sys.exit(lt.tail(cp) if cp.returncode else 0)
P
done; wait
mkdir -p "$as"
for i in $(seq 0 35); do f=$(printf %03d "$i")
  ffmpeg -v error -y -i "$out/a/f$f.png" -c:v libwebp -quality 82 "$as/a$f.webp"
  ffmpeg -v error -y -i "$out/b/f$f.png" -vf hflip -c:v libwebp -quality 82 "$as/b$f.webp"; done
# 环境声：左城低沉车流延续到切点后 0.8 秒，右城风声从切点进入；切点处一声关门。全部由公式合成
ffmpeg -v error -y -f lavfi -i "anoisesrc=c=brown:d=7:s=3:a=0.5,lowpass=f=320,volume='if(lt(t,2.4),0.5,0.5*max(0,1-(t-2.4)/0.8))':eval=frame" \
  -f lavfi -i "anoisesrc=c=pink:d=7:s=8:a=0.3,bandpass=f=1400:w=900,volume='if(lt(t,2.3),0,0.34*min(1,(t-2.3)/0.5)*(0.8+0.2*sin(3*t)))':eval=frame" \
  -f lavfi -i "aevalsrc='if(gt(t,2.4),0.7*exp(-26*(t-2.4))*sin(2*PI*72*(t-2.4))+0.25*exp(-60*(t-2.4))*sin(2*PI*410*(t-2.4)),0)':d=7:s=48000" \
  -filter_complex "[0][1][2]amix=inputs=3:normalize=0,afade=t=in:d=0.3,afade=t=out:st=6.4:d=0.6,alimiter=limit=0.8" -ar 48000 -c:a libopus -b:a 64k "$as/ambience.ogg"
rm -rf "$out"
