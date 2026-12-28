import React, { useEffect, useRef, useState } from "react";
import { Palette, X } from "lucide-react";

export type LookAppliedPayload = {
  pid?: string;
  label?: string;
  look?: unknown;
};

/** 就地选风格与动效：在弹层里打开，时间线、播放头和没保存的内容都不动。 */
export function LookButton({ project, label, span, onOpen, onApplied }: {
  project: string;
  label: string;
  span: [number, number];
  onOpen(): void;
  onApplied?: (payload: LookAppliedPayload) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState("");
  const [appliedLabel, setAppliedLabel] = useState("");

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data;
      if (!d || typeof d !== "object" || d.type !== "avs-look-applied") return;
      if (d.pid && d.pid !== project) return;
      const nextLabel = typeof d.label === "string" ? d.label.trim() : "";
      if (nextLabel) setAppliedLabel(nextLabel);
      onApplied?.({ pid: d.pid, label: nextLabel, look: d.look });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [project, onApplied]);

  return (
    <>
      <button
        title={appliedLabel ? `给${label}选风格与动效（当前：${appliedLabel}）` : `给${label}选风格与动效`}
        data-applied-look={appliedLabel || undefined}
        onClick={() => {
          onOpen();
          const q = new URLSearchParams({ pick: "1", pid: project, from: span[0].toFixed(4), to: span[1].toFixed(4), label });
          setSrc(`/?embed=looks#looks?${q}`);
          dialog.current?.showModal();
        }}
      >
        <Palette />
        <span>{appliedLabel ? `风格 · ${appliedLabel}` : "风格"}</span>
      </button>
      <dialog
        ref={dialog}
        className="lookDialog"
        aria-label="创作灵感库"
        onKeyDown={(e) => e.stopPropagation()}
        onClose={() => setSrc("")}
      >
        {/* 独立中性暗房顶栏：将关闭按钮置于标题条内，杜绝悬浮压盖 iframe 内部「+ 收录」 */}
        <div className="lookDialogBar">
          <div className="lookDialogTitle">
            <Palette />
            <strong>创作灵感库</strong>
            <small>
              作用范围：{label}
              {appliedLabel ? ` · 当前「${appliedLabel}」` : ""}
            </small>
          </div>
          <button
            type="button"
            className="lookDialogClose"
            autoFocus
            onClick={() => dialog.current?.close()}
          >
            <X />
            关闭
          </button>
        </div>
        {src && <iframe src={src} title="创作灵感库" allow="fullscreen; clipboard-write" />}
      </dialog>
    </>
  );
}
