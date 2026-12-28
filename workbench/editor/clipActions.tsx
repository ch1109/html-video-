import { useState } from 'react';
import { uuid, type Op } from './api';
import type { Clip, Timeline } from './composition';

export function ClipActions({c,t,frame,apply}: {
  c: Clip; t: Timeline; frame: number; apply: (ops: Op[], note: string) => void;
}) {
  const [audioId, setAudio] = useState('');
  const [cut,setCut] = useState('');
  const [delta,setDelta] = useState('0');
  const [size,setSize] = useState('');
  const [color,setColor] = useState('');
  const [checked, setChecked] = useState([c.id]);
  if (c.kind === 'video') {
    const candidates = t.clips.filter(x => x.kind === 'audio' && x.src === c.src &&
      x.duration === c.duration && x.offset === c.offset && (!x.group || x.group === c.group));
    const audio = candidates.find(x => x.id === audioId) || candidates.find(x => x.group && x.group === c.group) || candidates[0];
    const linked = audio?.group && audio.group === c.group;
    return <div className="clipActions">
      {!c.muted ? <button data-detach onClick={() => apply([{op:'detachAudio', id:c.id, newId:uuid()}], '分离原声')}>分离原声</button> :
        audio ? <>
          <select aria-label="同源原声" value={audio.id} onChange={e=>setAudio(e.target.value)}>
            {candidates.map(x=><option key={x.id} value={x.id}>{x.name || x.id} · 第 {x.start} 帧</option>)}
          </select>
          <button data-link-audio onClick={() => apply([{op:linked?'unlinkAudio':'linkAudio',id:c.id,audioId:audio.id}],linked?'解除音画关联':'对齐并关联原声')}>
            {linked?'解除音画关联':`对齐到第 ${c.start} 帧并关联`}
          </button>
        </> : <small>当前视频静音。分离前请核对已有音轨。</small>}
    </div>;
  }
  if (c.track !== 'caption' || c.kind !== 'text') return null;
  const captions = t.clips.filter(x => x.track==='caption' && x.kind==='text').sort((a,b)=>a.start-b.start);
  const next = captions.find(x=>x.start===c.start+c.duration);
  const chars = Array.from(c.text || '');
  const at = Number(cut);
  const valid = Number.isInteger(at) && at>0 && at<chars.length && frame>c.start && frame<c.start+c.duration;
  const ids = captions.filter(x=>checked.includes(x.id)).map(x=>x.id);
  const style = {...(size ? {fontSize:Number(size)} : {}), ...(color ? {color} : {})};
  return <details className="clipActions">
    <summary>字幕拆合与批量调整</summary>
    <label>第几字后拆分 <input type="number" aria-label="字幕分字" min={1} max={chars.length-1} value={cut} onChange={e=>setCut(e.target.value)}/></label>
    <p>{valid ? `${chars.slice(0,at).join('')} ⎮ ${chars.slice(at).join('')}` : '将播放头移到字幕内部，输入分字位置。'}</p>
    <button data-split-caption disabled={!valid} onClick={()=>apply([{op:'splitCaption',id:c.id,frame,index:at,newId:uuid()}], '拆分字幕')}>在第 {frame} 帧拆分</button>
    <button data-merge-caption disabled={!next} onClick={()=>apply([{op:'mergeCaption',id:c.id,nextId:next!.id}], '合并字幕')}>合并下一条</button>
    <div className="captionList">
      <label><input type="checkbox" aria-label="全选字幕" checked={ids.length===captions.length} onChange={e=>setChecked(e.target.checked?captions.map(x=>x.id):[])}/>全选字幕</label>
      {captions.map(x=><label key={x.id}><input type="checkbox" checked={checked.includes(x.id)} onChange={e=>setChecked(e.target.checked?[...ids,x.id]:ids.filter(id=>id!==x.id))}/>{x.start} · {x.text}</label>)}
    </div>
    <label>平移帧数 <input aria-label="字幕平移" type="number" value={delta} onChange={e=>setDelta(e.target.value)}/></label>
    <label>统一字号 <input aria-label="批量字号" type="number" min="1" placeholder="保留" value={size} onChange={e=>setSize(e.target.value)}/></label>
    <label>
      统一颜色
      <span className="inlineColor">
        <input
          type="color"
          aria-label="选择批量颜色"
          value={/^#[0-9a-f]{6}$/i.test(color.trim()) ? color.trim() : "#ECEAE4"}
          onChange={e=>setColor(e.target.value)}
        />
        <input
          aria-label="批量颜色"
          className="tnum"
          type="text"
          placeholder="#ECEAE4"
          value={color}
          onChange={e=>setColor(e.target.value)}
        />
      </span>
    </label>
    <button data-batch-caption disabled={!ids.length || (!Number(delta) && !size && !color)}
      onClick={()=>apply([{op:'captions', ids, delta:Number(delta), style}],`调整 ${ids.length} 条字幕`)}>应用到 {ids.length} 条字幕</button>
  </details>;
}
