import React, { useRef } from "react";
import { Keyboard } from "lucide-react";

const bindings = [
  ["play", "space", "空格", "播放或暂停"],
  ["back", "arrowleft", "←", "逐帧后退"],
  ["forward", "arrowright", "→", "逐帧前进"],
  ["in", "i", "I", "设置循环起点"],
  ["out", "o", "O", "设置循环终点（含当前帧）"],
  ["split", "s", "S", "在播放头分割当前片段"],
  ["delete", "delete", "Delete", "删除所选片段，保留空隙和锁定片段"],
  ["delete", "backspace", "Backspace", "删除所选片段，保留空隙和锁定片段"],
  ["copy", "mod+c", "⌘/Ctrl + C", "复制所选片段"],
  ["paste", "mod+v", "⌘/Ctrl + V", "粘贴到播放头"],
  ["undo", "mod+z", "⌘/Ctrl + Z", "撤销"],
  ["redo", "mod+shift+z", "⌘/Ctrl + Shift + Z", "重做"],
  ["clear", "escape", "Esc", "清除选择和循环，退出版本对比"],
] as const;

export function editorShortcut(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey ||
      (e.ctrlKey && e.metaKey) || document.querySelector("dialog[open], .modal") ||
      e.composedPath().some(el => el instanceof HTMLElement &&
        (el.isContentEditable || el.matches('input, textarea, select, [role="textbox"]')))) return;
  const key = e.code === "Space" || e.key === " " ? "space" : e.key.toLowerCase();
  if (e.repeat && key !== "arrowleft" && key !== "arrowright") return;
  const chord = (e.ctrlKey || e.metaKey ? "mod+" : "") + (e.shiftKey ? "shift+" : "") + key;
  return bindings.find(([, shortcut]) => shortcut === chord)?.[0];
}

export function ShortcutHelp() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button title="快捷键" aria-label="快捷键" onClick={() => dialog.current?.showModal()}>
      <Keyboard />
    </button>
    <dialog className="shortcutHelp" aria-label="快捷键" ref={dialog}>
      <h3>剪辑快捷键</h3>
      <p>输入文字或打开弹窗时，剪辑快捷键暂停。Mac 用 ⌘，其他键盘用 Ctrl。</p>
      {bindings.map(([, chord, keys, description]) =>
        <div key={chord}>{description}<kbd>{keys}</kbd></div>)}
      <div>增减多选 / 追加框选<kbd>Shift + 点击 / 拖框</kbd></div>
      <button className="primary" onClick={() => dialog.current?.close()}>关闭</button>
    </dialog>
  </>;
}
