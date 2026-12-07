import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { TOKENS } from "../generated/tokens";
import { beamAt } from "./motion";

/** 暗房灯箱台：曜石暗角 + 中央微透背光 + 35mm 胶片颗粒（颗粒每 2 帧换种子，纯帧函数） */
export const Stage: React.FC = () => {
  const frame = useCurrentFrame();
  const seed = Math.floor(frame / 2);
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse 78% 52% at 50% 44%, #141922 0%, #0A0D12 72%)",
        }}
      />
      <AbsoluteFill style={{ opacity: TOKENS.background.texture.strength * 1.6, mixBlendMode: "screen" }}>
        <svg width="100%" height="100%">
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** 贯穿全片的朱红穿透光束（记忆点）：绝对帧驱动，跨幕不中断 */
export const Beam: React.FC = () => {
  const frame = useCurrentFrame();
  const b = beamAt(frame);
  if (!b.visible || b.half <= 0) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: b.cx - b.half,
          top: b.cy - 1.5,
          width: b.half * 2,
          height: TOKENS.elements.flowLine.strokeWidth,
          background: "#DF3628",
          rotate: `${b.angle}deg`,
          boxShadow: `0 0 ${18 + 46 * b.flash}px ${2 + 6 * b.flash}px rgba(223, 54, 40, ${0.55 + 0.4 * b.flash})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: b.cx - b.half - 60,
          top: b.cy - 60,
          width: (b.half + 60) * 2,
          height: 120,
          rotate: `${b.angle}deg`,
          background: "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(223, 54, 40, 0.16), rgba(223, 54, 40, 0))",
          opacity: 0.6 + 0.4 * b.flash,
        }}
      />
    </AbsoluteFill>
  );
};
