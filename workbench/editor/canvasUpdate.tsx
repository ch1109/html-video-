import { useRef } from "react";
import type { CanvasChange, Op } from "./api";

type Props = {
  change: CanvasChange;
  disabled: boolean;
  locate: (id: string, frame: number) => void;
  apply: (ops: Op[], note: string) => void;
};

export function CanvasUpdate({ change, disabled, locate, apply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ready = change.items.filter(x => x.status === "ready");
  function upgrade(items: CanvasChange["items"]) {
    dialog.current?.close();
    apply(items.map(x => ({ op: "upgradeCanvas", id: x.id, src: change.src })),
      items.length === 1 ? `更新画面 · ${items[0].name}` : `更新 ${items.length} 镜画面`);
  }
  return <>
    <button className="canvasNew" disabled={disabled} onClick={() => dialog.current?.showModal()}>
      动画有新版 · {change.items.length} 镜
    </button>
    <dialog className="ripple canvasUpdate" ref={dialog} aria-label="更新动画画面"
      onKeyDown={e => e.stopPropagation()}>
      <h3>更新动画画面</h3>
      <p>当前仍用旧画面，不影响继续剪辑。更新后，你改过的文字会保留，没改过的换成新版。可一次撤销。</p>
      <ul>
        {change.items.map(x => <li key={x.id}>
          <button className="shot" onClick={() => { dialog.current?.close(); locate(x.id, x.start); }}
            title="在时间线中查看">{x.name}</button>
          {x.status === "ready"
            ? <button aria-label={`更新 ${x.name}`} disabled={disabled} onClick={() => upgrade([x])}>更新</button>
            : <small>{x.reason}</small>}
        </li>)}
      </ul>
      <footer>
        <button onClick={() => dialog.current?.close()}>先不更新</button>
        <button className="primary" disabled={disabled || !ready.length}
          onClick={() => upgrade(ready)}>更新可用的 {ready.length} 镜</button>
      </footer>
    </dialog>
  </>;
}
