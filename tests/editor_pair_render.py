"""Compare a moved video with the same video moved after sound separation."""
from pathlib import Path
import subprocess
import shutil
from unittest.mock import patch
import tempfile
from tools import edit, edit_render, workbench_api


def main():
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        workbench_api.create_project(root, dict(projectId='AV', title='音画同步', width=320, height=180,
                                               fps=30, timingDriver='silent', createStarterStoryboard=False))
        p = root/'projects/AV'
        src = root/'test.mp4'
        src.parent.mkdir(exist_ok=True)
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30:duration=3',
                        '-f','lavfi','-i','sine=frequency=731:duration=3:sample_rate=48000',
                        '-af',"volume='if(between(t,0.8,1.2),1,0)':eval=frame",'-c:v','libx264','-c:a','aac',str(src)],check=True)
        def change(*ops):
            return edit.dispatch(root,'AV','apply',dict(revision=edit.get(p)['revision'],operations=list(ops)))['timeline']
        def sample(t):
            rev=t['revision']
            edit_render.run(p,'preview',rev,0,60)
            out,=(p/'previews').glob(f'edit-{rev}-0-60-*.mp4')
            def decode(*args):
                return subprocess.check_output(['ffmpeg','-v','error','-i',str(out),*args,'-'])
            video=decode('-map','0:v','-f','framemd5')
            pcm=decode('-map','0:a','-ac','1','-ar','48000','-f','s16le')
            assert len(pcm)>=60*3200 and any(pcm) and len([x for x in video.splitlines() if not x.startswith(b'#')])==60
            return video,pcm
        item = edit.upload(root,'AV',src.name,src.read_bytes(),tags='测试,音画')
        assert item['seconds']==3 and (root/item['thumbnail']).is_file()
        src = root/item['src']
        clip=dict(id='v',kind='video',track='video',src=item['src'],offset=9,start=12,duration=48,
                  volume=0.7,fadeIn=3,fadeOut=3,gainRanges=[dict(start=15,end=26,gain=0.5)])
        before=sample(change(dict(op='add',clip=clip)))
        preview, = (p/'previews').glob('edit-1-0-60-*.mp4')
        prior = preview.stat().st_mtime_ns
        with patch.object(edit_render._remotion,'build_cmd',side_effect=AssertionError('unexpected re-encode')):
            edit_render.run(p,'preview',1,0,60)
            later = change(dict(op='add',clip=dict(id='outside',kind='text',track='title',text='outside',start=60,duration=30)))
            edit_render.run(p,'preview',later['revision'],0,60)
        assert preview.stat().st_mtime_ns == prior
        print('Verified repeat and disjoint edit skipped encoder')
        original_preview = edit.file_sha256(preview)
        preview.write_bytes(b'corrupt')
        assert sample(later)==before
        repaired,=(p/'previews').glob('edit-2-0-60-*.mp4')
        assert edit.file_sha256(repaired)==original_preview
        change(dict(op='delete',id='outside'))
        after=sample(change(dict(op='move',id='v',start=3),dict(op='detachAudio',id='v',newId='a'),
                            dict(op='move',id='a',start=8),dict(op='linkAudio',id='v',audioId='a'),
                            dict(op='moveLinked',id='a',start=12)))
        assert before[0]==after[0], 'video mismatch'
        assert before[1]==after[1], 'PCM mismatch'
        print('60 frames and',len(after[1])//2,'mono samples matched after detach, realign and linked move')

        # Only this synthetic project is eligible for the destructive cache test.
        for mode in ('proxy', 'strip', 'wave'):
            edit.media.prepare(p, clip['src'], mode)
        stats = edit.dispatch(root,'AV','storage',{})
        assert stats['proxies']['files']==1 and stats['cache']['files']==3, stats
        assert stats['originals']['bytes']==src.stat().st_size, stats
        original = edit.file_sha256(src)
        shutil.rmtree(p/'edit/cache')
        cleared = edit.dispatch(root,'AV','storage',{})
        assert not cleared['proxies']['bytes'] and not cleared['cache']['bytes']
        edit_render.run(p,'render',edit.get(p)['revision'],0,60)
        output, = (p/'exports').glob('*.mp4')
        frames = subprocess.check_output(['ffmpeg','-v','error','-i',str(output),'-map','0:v','-f','framemd5','-'])
        assert frames == after[0] and edit.file_sha256(src)==original
        usage = edit.dispatch(root,'AV','usage',dict(assetId=item['assetId']))
        assert not usage['unverified'] and len(usage['uses'])==4, usage
        assert {(u['version'],u['id']) for u in usage['uses']}=={(ver,cid) for ver in (None,'v001') for cid in ('a','v')}
        print('Verified asset ID in both live and exported video/audio clips')
        print('Cache removed, original unchanged, 60 exported frames matched', stats)


if __name__=='__main__':
    main()
