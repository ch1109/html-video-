import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { FONT, TOKENS } from "../generated/tokens";
import { CUE, EASE_EXIT, EASE_SLAM, ramp, shake } from "../components/motion";

// SC01「跨境资金池 · 名义口径」：棉纸卷宗在灯箱上带空气阻尼落位 → 朱红光束扫过 → 名义税率钢印砸落 → 卷宗向左抽离，光束留下
const CARD = { x: 76, y: 520, w: 928, h: 700 };

export default function SC01() {
  const frame = useCurrentFrame();
  const enter = ramp(frame, CUE.dossierEnter - 34, CUE.dossierEnter);
  const metric = ramp(frame, CUE.metricHit - 6, CUE.metricHit, EASE_SLAM);
  const exit = ramp(frame, CUE.sc02Start - 20, CUE.sc02Start, EASE_EXIT);
  const sub = ramp(frame, CUE.metricHit + 8, CUE.metricHit + 26);
  const push = ramp(frame, CUE.metricHit, CUE.sc02Start, (t) => t);
  const sk = shake(frame, CUE.metricHit);
  const stamp = ramp(frame, CUE.metricHit + 14, CUE.metricHit + 20, EASE_SLAM);

  return (
    <AbsoluteFill style={{ translate: `${sk.x}px ${sk.y}px`, scale: 1 + 0.035 * push }}>
      {/* 深层衬卡（cardBlockDeep 偏移），给卷宗实体厚度 */}
      <div
        style={{
          position: "absolute",
          left: CARD.x + TOKENS.elements.cardBlockDeep.offset.x,
          top: CARD.y + TOKENS.elements.cardBlockDeep.offset.y,
          width: CARD.w,
          height: CARD.h,
          background: "#0A0D12",
          boxShadow: "0 40px 90px rgba(10, 13, 18, 0.9)",
          opacity: enter * (1 - exit),
          translate: `${interpolate(exit, [0, 1], [0, -1180])}px ${interpolate(enter, [0, 1], [170, 0])}px`,
          rotate: `${interpolate(enter, [0, 1], [3.5, 0]) - 4 * exit}deg`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: CARD.x,
          top: CARD.y,
          width: CARD.w,
          height: CARD.h,
          padding: "48px 56px",
          boxSizing: "border-box",
          background: "linear-gradient(168deg, #141922 0%, #0A0D12 140%)",
          border: "1px solid rgba(184, 176, 162, 0.16)",
          opacity: enter,
          translate: `${interpolate(exit, [0, 1], [0, -1180])}px ${interpolate(enter, [0, 1], [140, 0])}px`,
          rotate: `${interpolate(enter, [0, 1], [2.5, 0]) - 3 * exit}deg`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: FONT.sans, fontWeight: 900, fontSize: TOKENS.scale.node, color: "#C8A86B", letterSpacing: 4 }}>
            POOL-TAX-01
          </div>
          <div
            style={{
              fontFamily: FONT.sans,
              fontWeight: 900,
              fontSize: TOKENS.scale.node,
              color: "#DF3628",
              border: "3px solid #DF3628",
              padding: "4px 16px",
              letterSpacing: 6,
              opacity: stamp,
              scale: interpolate(stamp, [0, 1], [1.6, 1]),
              rotate: "-4deg",
            }}
          >
            INSPECT
          </div>
        </div>
        <div
          style={{
            marginTop: 44,
            fontFamily: FONT.sans,
            fontWeight: 900,
            fontSize: TOKENS.scale.label,
            color: "#EFE9DC",
            lineHeight: TOKENS.lineHeight.tight,
          }}
        >
          名义税率表象
        </div>
        <div style={{ marginTop: 28, height: 2, width: "100%", background: "rgba(200, 168, 107, 0.45)" }} />
        <div
          style={{
            marginTop: 64,
            fontFamily: FONT.sans,
            fontWeight: 900,
            fontSize: TOKENS.scale.labelXL,
            color: "#EFE9DC",
            lineHeight: 1,
            letterSpacing: -2,
            opacity: metric,
            scale: interpolate(metric, [0, 1], [1.1, 1]),
            transformOrigin: "left center",
          }}
        >
          15%–16.5%
        </div>
        <div
          style={{
            marginTop: 104,
            fontFamily: FONT.sans,
            fontWeight: 400,
            fontSize: TOKENS.scale.node,
            color: "#B8B0A2",
            opacity: sub,
            translate: `0px ${interpolate(sub, [0, 1], [18, 0])}px`,
          }}
        >
          研发留存收益账面税负看似接近
        </div>
      </div>
    </AbsoluteFill>
  );
}
