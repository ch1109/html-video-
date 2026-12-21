from films import *
from tools import align_audio
ledger=[
 ('一天卖出一百杯咖啡，收银机里有一千块钱。店主能拿走多少？','今天卖了多少','1,000','100 杯  ×  10 元'),
 ('用一家虚构的小店算算。这一天，客人每买一杯，就付十元。','一杯的标价','10','每一杯都从十元开始'),
 ('咖啡豆、牛奶、杯子，合在一起，每杯正好花掉六块。','每杯直接成本','6','咖啡豆  ＋  牛奶  ＋  纸杯'),
 ('卖出一百杯，这部分就用了六百元。还剩四百元。','留下的部分','400','1,000  −  600  =  400'),
 ('这四百块还得付房租。假设每天分摊一百五十元。','当天房租','150','400  −  150  =  250'),
 ('还有店员当天的一百元工资，水电再算五十元。','工资与水电','150','100  ＋  50  =  150'),
 ('再算一次。一千元收入，减掉六百元材料，再减三百元固定开销。','重算当天的账','100','1,000  −  600  −  300'),
 ('在这个简化的例子里，只剩下一百元。这里只算了刚才列的开销。','当天结余','100','只计列出的支出，未计税费'),
 ('那要卖多少杯，才能刚好抵掉这些开销？','回到每一杯','4','每杯售价 10 元，材料 6 元'),
 ('每多卖一杯，能拿出四块钱来分摊每天三百元的固定开销。','每天要分摊','300','房租、工资和水电按天固定'),
 ('三百除以四，正好是七十五杯。卖到这里，收支刚好相等。','收支平衡','75','300  ÷  4  =  75 杯'),
 ('剩下二十五杯，每杯留下四元。这才是那一百块钱的来处。','最后二十五杯','100','25 杯  ×  4 元  =  100 元')]
route=[
 ('一封读者来信，怎样变成耳机里的一段声音？','来信','“我想听听夜班的城市。”'),
 ('编辑先圈出两个词，夜班，城市。再把问题交给采访者。','编辑','夜班  /  城市'),
 ('采访者带回两条声音。一条是末班车，一条是刚出炉的面包。','采访','车站  /  面包房'),
 ('剪辑师把它们接在一起。车门合上，烤箱打开。','剪辑','车门合上，烤箱打开。'),
 ('混音时，车站退到远处，面包房的清晨慢慢靠近。','混音','夜里 23:40  →  清晨 05:20'),
 ('最后，声音又回到写信的人手里。一个问题，走完了一圈。','回信','城市醒来的声音。')]


def record_voice(key,lines):
    desc=''.join(x[0] for x in lines);t=create(key,'一百杯之后' if key=='ledger' else '来信如何变成声音',desc,70 if key=='ledger' else 36,voice='placeholder',aspect='16:9' if key=='ledger' else '9:16');p=artwork(key);sr=48000;parts=[];shots=[];units=[];f=0
    for i,row in enumerate(lines):
        line=row[0];directory=p/'inputs/takes';directory.mkdir(exist_ok=True,parents=True);dst=directory/(hashlib.sha256((line+'Tingting210').encode()).hexdigest()[:16]+'.wav')
        if not dst.exists():
            raw=dst.with_suffix('.aiff');subprocess.run(['say','-v','Tingting','-r','210','-o',str(raw),line],check=True,env=privacy_env());subprocess.run(['ffmpeg','-v','error','-i',raw,'-ar','48000','-ac','1',dst],check=True);raw.unlink()
        a,rate=sf.read(dst);assert rate==sr;active=np.flatnonzero(abs(a)>.004);assert len(active)>0;a=a[max(0,active[0]-1200):active[-1]+3200];a*=.82/max(abs(a));gap=.58 if key=='ledger' else .85;n=math.ceil((len(a)/sr+gap)*30);arr=np.zeros(n*1600);arr[9600:9600+len(a)]=a;parts.append(arr)
        shots.append(dict(title=row[1],frames=n,sub=line,metric=row[2],formula=row[-1]));units.append(dict(text=line,start=f/30+.2,end=f/30+.2+len(a)/sr));f+=n
    sec=f/30;print(key,sec,flush=True);voice=np.concatenate(parts);sf.write(p/'inputs/voice-tts.wav',voice,sr);master(p,voice+bed(sec,key)*.041);save(p/'plan/voice-lines.json',units)
    save(p/'inputs/voice-tts.json',dict(voice='Tingting',engine='macOS say',source='local-synthetic',rate=210,lines=units))
    log=measured(key+'-align',[sys.executable,'tools/align_audio.py','--audio',p/'inputs/voice-tts.wav','--script',p/'inputs/script.txt','--fps','30','--engine','funasr','--out',p/'plan/audio-timestamps.json'],check=False)
    if log.returncode or not (p/'plan/audio-timestamps.json').exists():
        d=align_audio.project(desc,units,30,sec);d.update(engine='sentence-takes',model='interpolated-within-separate-utterances',audioDurationSec=sec,rawUnits=units,audio=str(p/'inputs/voice-tts.wav'))
        for token in d['tokens']:token['source']='interpolated'
        save(p/'plan/audio-timestamps.json',d)
    save(Q/(key+'-boards.json'),shots);return shots

if __name__=='__main__':
    for k,rows in [('ledger',ledger),('route',route)]:record_voice(k,rows)
