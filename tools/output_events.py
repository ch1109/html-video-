"""Frame-local evidence for the final mix and picture. End frames are exclusive."""
from array import array
from bisect import bisect_left
import math
from operator import sub
import re
import subprocess


def boundaries(timeline):
    tracks = {t['id']: t for t in timeline.get('tracks', [])}
    cuts, audio = set(), set()
    for c in timeline.get('clips', []):
        track = tracks.get(c['track'], {})
        if track.get('hidden'):
            continue
        points = {n for n in (c['start'], c['start']+c['duration']) if 0 < n < timeline['duration']}
        if c['kind'] in ('video', 'canvas', 'image'):
            cuts.update(points)
        if c['kind'] in ('video', 'audio') and not (track.get('muted') or c.get('muted')):
            audio.update(points)
    return dict(cuts=sorted(cuts), audioCuts=sorted(audio))


def picture(video, expect, diffs, eps, max_sec):
    fps = expect['fps']
    proc = subprocess.run(['ffmpeg','-hide_banner','-nostdin','-nostats','-i',str(video),'-map','0:v:0',
                           '-vf','scale=160:90,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YMAX',
                           '-fps_mode','passthrough','-f','null','-'], capture_output=True, text=True)
    times = [round(float(s)*fps) for s in re.findall(r'\bpts_time:(\S+)', proc.stderr)]
    peaks = [int(s) for s in re.findall(r'lavfi.signalstats.YMAX=(\d+)', proc.stderr)]
    if proc.returncode or not times or len(times)!=len(peaks) or len(diffs)!=len(times)-1:
        raise ValueError('逐帧亮度、时间戳或帧差不完整')
    events = []
    def add(kind, start, end):
        item = dict(kind=kind, frame=start, end=end)
        cut = next((n for n in expect.get('cuts',[]) if start-1 <= n <= end), None)
        if cut is not None:
            item['cut'] = cut
        events.append(item)
    previous = -1
    black = None
    still = 0
    for i, (frame, peak) in enumerate(zip(times, peaks)):
        gap = frame != previous+1
        if gap and frame > previous+1:
            add('missing', previous+1, frame)
        if gap and frame <= previous:
            add('duplicate', frame, frame+1)
        if black is not None and (peak>24 or gap):
            add('black',black,previous+1)
            black = None
        if peak<=24 and black is None:
            black = frame
        if i and (gap or diffs[i-1]>eps):
            if i-still>fps*max_sec:
                add('freeze', times[still], previous+1)
            still = i
        previous = frame
    if black is not None:
        add('black',black,previous+1)
    if len(times)-still>fps*max_sec:
        add('freeze',times[still],previous+1)
    if previous+1<expect['frames']:
        add('missing',previous+1,expect['frames'])
    return sorted(events,key=lambda e:e['frame'])


# 声音分档（S29-T1.2，样本与检出率见 specs/S29-work-centric/evidence/audio-calibration.md）。
# 相邻 50 毫秒差 12 dB 在正常说话和鼓点里随处都是，只作候选；再看前后 1.5 秒的正常音量有没有真的变。
BLOCK = 2400            # 50 毫秒 @48 kHz
AROUND = 30             # 前后各 1.5 秒
STEP_DB = 6             # 前后正常音量相差这么多，或突响高出周围这么多，请人听
HEAD, TAIL = 20, 60     # 片头 1 秒内的起声、片尾 3 秒内的收声属于正常
POP_JUMP, POP_RATIO = 0.4, 1.5  # 相邻采样跳变的绝对值，以及相对附近最大跳变的倍数


def _p90(values):
    values = sorted(values)
    at = (len(values)-1)*0.9
    low = int(at)
    return values[low]+(values[min(low+1,len(values)-1)]-values[low])*(at-low)


def grade_levels(levels):
    """[(块序号, 分贝变化, 档)]。judge 请人听，info 仅供参考。"""
    out = []
    for i in range(1,len(levels)):
        if min(levels[i-1],levels[i])<=-60 or abs(levels[i]-levels[i-1])<12:
            continue
        step = _p90(levels[i:i+AROUND])-_p90(levels[max(0,i-AROUND):i])
        near = levels[max(0,i-AROUND):max(0,i-1)]+levels[i+4:i+4+AROUND]
        burst = max(levels[i:i+3])-_p90(near) if near else 0
        edge = (i<HEAD and step>0) or (i>=len(levels)-TAIL and step<0)
        judge = burst>=STEP_DB or (abs(step)>=STEP_DB and not edge)
        out.append((i, burst if burst>=STEP_DB else step, 'judge' if judge else 'info'))
    return out


def find_pops(jumps):
    """短促爆音：采样跳变大，且明显高于附近。规律的镲片、齿音彼此接近，不会触发。"""
    out = []
    for i, value in enumerate(jumps):
        near = jumps[max(0,i-AROUND):max(0,i-1)]+jumps[i+2:i+2+AROUND]
        if value>=POP_JUMP and near and value>=POP_RATIO*max(near):
            out.append(i)
    return out


def sound(video, expect, ebur, audio_start):
    fps, length = expect['fps'], expect['frames']
    events = []
    def add(kind, start, end, tier, **more):
        lo = max(0, min(length-1, start))
        hi = max(lo+1, min(length, end))
        if (events and events[-1]['kind']==kind and events[-1]['tier']==tier
                and events[-1]['frame']<=lo<=events[-1]['end']):
            events[-1]['end'] = max(events[-1]['end'], hi)
        else:
            events.append(dict(kind=kind, frame=lo, end=hi, tier=tier, **more))
    # FTPK is the true peak of each 100 ms block, unlike cumulative TPK.
    for when, values in re.findall(r'\bt:\s*([\d.e+-]+).*?FTPK:(.*?) dBFS', ebur):
        if max(map(float, values.split())) >= 0:
            end = round(float(when)*fps)
            add('peak', end-math.ceil(fps/10),end,'must')
    # Stream stereo in 50 ms blocks. Keep channel separation across the cut.
    cmd = ['ffmpeg','-nostdin','-v','error','-i',str(video),'-map','0:a:0','-ac','2','-ar','48000','-f','f32le','-']
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
        levels, jumps = [], []
        previous = None
        pos = 0
        cuts = {round((cut/fps-audio_start)*48000):cut for cut in expect.get('audioCuts',[])}
        points = sorted(cuts)
        while data := proc.stdout.read(2400*8):
            samples = array('f', data)
            if len(samples)==4800:
                rms = 10*math.log10(max(1e-12,sum(x*x for x in samples)/len(samples)))
                levels.append(rms)
                chain = (previous or samples[:2])+samples
                jumps.append(max(map(abs,map(sub,chain[2:],chain))))
            for point in points[bisect_left(points,pos-96):bisect_left(points,pos+len(samples)//2+96)]:
                cut = cuts[point]
                for j in range(max(0, point-pos-96),min(len(samples)//2,point-pos+97)):
                    prev = samples[2*j-2:2*j] if j else previous
                    if prev and max(abs(samples[2*j+k]-prev[k]) for k in (0,1))>=0.4:
                        add('click',cut,cut+1,'judge')
                        break
            previous = samples[-2:]
            pos += len(samples)//2
        if proc.wait() or not pos:
            raise ValueError('音频样本解码不完整')
    frame_at = lambda i: round((audio_start+i*BLOCK/48000)*fps)
    for i, db, tier in grade_levels(levels):
        add('level',frame_at(i),frame_at(i)+1,tier,db=round(db,1))
    cuts = [e['frame'] for e in events if e['kind']=='click']
    for i in find_pops(jumps):
        if not any(abs(frame_at(i)-c)<=2 for c in cuts):  # 切点上的已经记过
            add('click',frame_at(i),frame_at(i)+1,'judge')
    return sorted(events,key=lambda e:e['frame'])
