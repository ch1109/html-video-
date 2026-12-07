import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { FONT, TOKENS } from "../generated/tokens";
import { ARM, CUE, EASE_SLAM, armEnds, ramp, shake } from "../components/motion";

// SC02「回流账本 · 实际穿透对比」：上一幕的朱红光束成为黄铜天平横梁 → 两只账本秤盘落下 →
// 「放进真实回流账本」时横梁倾向穿透实负 → 「账」字处结论钢印砸落、实负数值转朱红
const PAN = { w: 300, h: 196, drop: 128 };

const Pan: React.FC<{ x: number; y: number; title: string; value: string; appear: number; hot: number }> = ({
  x, y, title, value, appear, hot,
}) => (
  <>
    {[-PAN.w / 2 + 24, PAN.w / 2 - 24].map((dx) => (
      <div
        key={dx}
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: 2,
          height: Math.hypot(dx, PAN.drop),
          background: "rgba(184, 176, 162, 0.5)",
          transformOrigin: "top left",
          rotate: `${(-Math.atan2(dx, PAN.drop) * 180) / Math.PI}deg`,
          opacity: appear,
        }}
      />
    ))}
    <div
      style={{
        position: "absolute",
        left: x - PAN.w / 2,
        top: y + PAN.drop,
        width: PAN.w,
        height: PAN.h,
        padding: "30px 28px",
        whiteSpace: "nowrap",
        boxSizing: "border-box",
        background: "linear-gradient(170deg, #141922 0%, #0A0D12 160%)",
        border: `1px solid rgba(200, 168, 107, ${0.25 + 0.5 * hot})`,
        boxShadow: `0 30px 70px rgba(10, 13, 18, 0.85), 0 0 ${40 * hot}px rgba(223, 54, 40, ${0.35 * hot})`,
        opacity: appear,
        translate: `0px ${interpolate(appear, [0, 1], [-90, 0])}px`,
      }}
    >
      <div style={{ fontFamily: FONT.sans, fontSize: TOKENS.scale.node, color: "#B8B0A2" }}>{title}</div>
      <div
        style={{
          marginTop: 18,
          fontFamily: FONT.sans,
          fontWeight: 900,
          fontSize: TOKENS.scale.label,
          lineHeight: 1,
          color: hot > 0.5 ? "#DF3628" : "#EFE9DC",
        }}
      >
        {value}
      </div>
    </div>
  </>
);

export default function SC02() {
  const local = useCurrentFrame();
  const frame = local + CUE.sc02Start;
  const ends = armEnds(frame);
  const tag = ramp(frame, CUE.sc02Start, CUE.sc02Start + 18);
  const post = ramp(frame, CUE.sc02Start + 2, CUE.sc02Start + 20);
  const pans = ramp(frame, CUE.sc02Start + 8, CUE.sc02Start + 26);
  const lock = ramp(frame, CUE.verdictLock - 6, CUE.verdictLock, EASE_SLAM);
  const sk = shake(frame, CUE.verdictLock);

  return (
    <AbsoluteFill style={{ translate: `${sk.x}px ${sk.y}px` }}>
      <div
        style={{
          position: "absolute",
          left: 76,
          top: 200,
          padding: "14px 24px",
          background: "#141922",
          fontFamily: FONT.sans,
          fontWeight: 900,
          fontSize: TOKENS.scale.node,
          letterSpacing: 6,
          color: "#C8A86B",
          opacity: tag,
          translate: `${interpolate(tag, [0, 1], [-40, 0])}px 0px`,
        }}
      >
        LEDGER AUDIT
      </div>
      {/* 黄铜立柱与底座（metal） */}
      <div
        style={{
          position: "absolute",
          left: ARM.cx - 5,
          top: ARM.cy,
          width: 10,
          height: 420,
          background: "linear-gradient(90deg, #B8B0A2, #C8A86B 40%, #0A0D12)",
          transformOrigin: "top center",
          scale: `1 ${post}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: ARM.cx - 120,
          top: ARM.cy + 412,
          width: 240,
          height: 14,
          background: "linear-gradient(90deg, #0A0D12, #C8A86B 50%, #0A0D12)",
          opacity: post,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: ARM.cx - 16,
          top: ARM.cy - 16,
          width: 32,
          height: 32,
          borderRadius: 16,
          background: "radial-gradient(circle at 35% 35%, #EFE9DC, #C8A86B 45%, #0A0D12)",
          opacity: post,
        }}
      />
      <Pan x={ends.left.x} y={ends.left.y} title="离岸账面名义" value="8.25%" appear={pans} hot={0} />
      <Pan x={ends.right.x} y={ends.right.y} title="穿透回流实负" value="28.4%" appear={pans} hot={lock} />
      {/* 结论钢印：重力加速砸落 + 相机震颤 */}
      <div
        style={{
          position: "absolute",
          left: 76,
          top: 1180,
          width: 928,
          padding: "26px 36px 26px 52px",
          boxSizing: "border-box",
          background: "#141922",
          borderLeft: "10px solid #DF3628",
          fontFamily: FONT.sans,
          fontWeight: 900,
          fontSize: TOKENS.scale.label,
          lineHeight: TOKENS.lineHeight.tight,
          color: "#EFE9DC",
          opacity: lock,
          scale: interpolate(lock, [0, 1], [1.22, 1]),
        }}
      >
        实际税负超表象三倍
      </div>
    </AbsoluteFill>
  );
}
