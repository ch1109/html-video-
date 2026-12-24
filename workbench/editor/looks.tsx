import React, { useRef, useState } from "react";
import { Palette } from "lucide-react";

/** 就地选风格与动效：在弹层里打开，时间线、播放头和没保存的内容都不动。 */
export function LookButton({ project, label, span, onOpen }: {
  project: string;
  label: string;
  span: [number, number];
  onOpen(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState("");
  return (
    <>
      <button
        title={`给${label}选风格与动效`}
        onClick={() => {
          onOpen();
          const q = new URLSearchParams({ pick: "1", pid: project, from: span[0].toFixed(4), to: span[1].toFixed(4), label });
          setSrc(`/?embed=looks#looks?${q}`);
          dialog.current?.showModal();
        }}
      >
        <Palette />
        <span>风格</span>
      </button>
      <dialog
        ref={dialog}
        className="lookDialog"
        aria-label="创作灵感库"
        onKeyDown={(e) => e.stopPropagation()}
        onClose={() => setSrc("")}
      >
        <button autoFocus onClick={() => dialog.current?.close()}>关闭</button>
        {src && <iframe src={src} title="创作灵感库" allow="fullscreen; clipboard-write" />}
      </dialog>
    </>
  );
}
