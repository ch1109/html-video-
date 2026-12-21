"""Frame-local evidence for the final mix and picture. End frames are exclusive."""
from array import array
from bisect import bisect_left
import math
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


def sound(video, expect, ebur, audio_start):
    fps, length = expect['fps'], expect['frames']
    events = []
    def add(kind, start, end):
        lo = max(0, min(length-1, start))
        hi = max(lo+1, min(length, end))
        if events and events[-1]['kind']==kind and events[-1]['frame']<=lo<=events[-1]['end']:
            events[-1]['end'] = max(events[-1]['end'], hi)
        else:
            events.append(dict(kind=kind, frame=lo, end=hi))
    # FTPK is the true peak of each 100 ms block, unlike cumulative TPK.
    for when, values in re.findall(r'\bt:\s*([\d.e+-]+).*?FTPK:(.*?) dBFS', ebur):
        if max(map(float, values.split())) >= 0:
            end = round(float(when)*fps)
            add('peak', end-math.ceil(fps/10),end)
    # Stream stereo in 50 ms blocks. Keep channel separation across the cut.
    cmd = ['ffmpeg','-nostdin','-v','error','-i',str(video),'-map','0:a:0','-ac','2','-ar','48000','-f','f32le','-']
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
        last = None
        previous = None
        pos = 0
        cuts = {round((cut/fps-audio_start)*48000):cut for cut in expect.get('audioCuts',[])}
        points = sorted(cuts)
        while data := proc.stdout.read(2400*8):
            samples = array('f', data)
            if len(samples)==4800:
                rms = 10*math.log10(max(1e-12,sum(x*x for x in samples)/len(samples)))
                if last is not None and min(last,rms)>-60 and abs(rms-last)>=12:
                    frame = round((audio_start+pos/48000)*fps)
                    add('level',frame,frame+1)
                last = rms
            for point in points[bisect_left(points,pos-96):bisect_left(points,pos+len(samples)//2+96)]:
                cut = cuts[point]
                for j in range(max(0, point-pos-96),min(len(samples)//2,point-pos+97)):
                    prev = samples[2*j-2:2*j] if j else previous
                    if prev and max(abs(samples[2*j+k]-prev[k]) for k in (0,1))>=0.4:
                        add('click',cut,cut+1)
                        break
            previous = samples[-2:]
            pos += len(samples)//2
        if proc.wait() or not pos:
            raise ValueError('音频样本解码不完整')
    return sorted(events,key=lambda e:e['frame'])
