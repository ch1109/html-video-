import { CircleAlert, X } from "lucide-react";

export type Issue = { id: string; frame: number; end: number; track: string; reason: string; name: string };

export function Issues({ items, locate, close }: {
  items: Issue[];
  locate: (x: Issue) => void;
  close: () => void;
}) {
  return <section className="issues" aria-label="导出前要处理的问题">
    <div className="line">
      <span role="status"><CircleAlert /> 有 {items.length} 处文字要调整，尚未导出</span>
      <button aria-label="关闭问题列表" onClick={close}><X /></button>
    </div>
    <ul>
      {items.map(x => <li key={`${x.id}:${x.frame}:${x.reason}`}>
        <button onClick={() => locate(x)}>
          <b>{x.name}</b>
          <small>{x.reason} · 第 {x.frame}{x.end - x.frame > 1 && ` 至 ${x.end - 1}`} 帧</small>
        </button>
      </li>)}
    </ul>
  </section>;
}
