import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { TIMING } from "../generated/timing";
import { ROLE, TOKENS } from "../generated/tokens";

type Caption = { text: string; startFrame: number; endFrameExclusive: number };
type Band = { top: number; bottom: number; left?: number; right?: number };
type Safe = { top: number; bottom: number; left: number; right: number; captionBand?: Band };

const CAPTIONS: ReadonlyArray<Caption> = TIMING.captions;
const SAFE: Safe = TOKENS.safeArea;
const SCALE: Record<string, number> = TOKENS.scale;

// 口播字幕：逐句按帧切换，位置取 tokens 的字幕带（captionBand），没有则贴底部安全区；
// 托底为背景色的电影式渐变（不用粗描边），常驻不随句子开关（避免句间画面明暗跳变）
export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const cap = CAPTIONS.find((c) => frame >= c.startFrame && frame < c.endFrameExclusive);
  const band = SAFE.captionBand;
  const top = band ? band.top : TOKENS.canvas.height - SAFE.bottom - (SCALE.caption ?? TOKENS.minSize) * 2;
  const bottom = band ? band.bottom : TOKENS.canvas.height - SAFE.bottom;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: top - (bottom - top) * 0.5,
          bottom: 0,
          background: `linear-gradient(to bottom, ${ROLE.background}00, ${ROLE.background}eb 45%, ${ROLE.background}f5)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          top,
          height: bottom - top,
          left: band?.left ?? SAFE.left,
          right: band?.right ?? SAFE.right,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          fontFamily: ROLE.font,
          fontSize: SCALE.caption ?? TOKENS.minSize,
          lineHeight: 1.4,
          color: ROLE.text,
        }}
      >
        {cap ? cap.text : null}
      </div>
    </AbsoluteFill>
  );
};
