import { Easing, interpolate } from "remotion";
import { TIMING } from "../generated/timing";

// STYLE-002 motion.eases 的帧化等价：enter=power3.out、exit=power2.in、钢印砸落=power4.in
export const EASE_ENTER = Easing.bezier(0.215, 0.61, 0.355, 1);
export const EASE_EXIT = Easing.bezier(0.55, 0.085, 0.68, 0.53);
export const EASE_SLAM = Easing.bezier(0.895, 0.03, 0.685, 0.22);
export const EASE_SWAP = Easing.bezier(0.65, 0, 0.35, 1);

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const ramp = (frame: number, from: number, to: number, ease = EASE_ENTER) =>
  interpolate(frame, [from, to], [0, 1], { ...CLAMP, easing: ease });

/** 口播节点（绝对帧），全部来自分镜 cue，不在组件里另写时间 */
export const CUE = {
  dossierEnter: TIMING.cues["dossier-enter"],
  metricHit: TIMING.cues["metric-hit"],
  balanceTilt: TIMING.cues["balance-tilt"],
  verdictLock: TIMING.cues["verdict-lock"],
  sc02Start: TIMING.scenes.SC02[0],
  end: TIMING.totalFrames,
};

/** 钢印落下后的相机短促震颤（2–4px，8 帧内衰减；纯帧函数，可重复渲染） */
export const shake = (frame: number, at: number) => {
  const t = frame - at;
  if (t < 0 || t > 8) return { x: 0, y: 0 };
  const amp = 4 * (1 - t / 8);
  return { x: amp * Math.sin(t * 2.7), y: amp * Math.cos(t * 3.1) * 0.6 };
};

/**
 * 记忆点：同一道朱红穿透光束贯穿两幕。
 * SC01 扫过档案卡、击中名义税率 → 档案离场时光束留下，平移旋转为 SC02 天平横梁 → 随口播倾斜 9° → 结论钢印锁定。
 * 返回绝对帧下光束中心、半长、角度（度，顺时针为正）与亮度。
 */
export const ARM = { cx: 540, cy: 640, half: 290 };
export const TILT_DEG = 9;

export const beamAt = (frame: number) => {
  const draw = ramp(frame, CUE.dossierEnter, CUE.metricHit, EASE_ENTER);
  const travel = ramp(frame, CUE.sc02Start - 20, CUE.sc02Start + 12, EASE_SWAP);
  const tilt = interpolate(frame, [CUE.balanceTilt, CUE.balanceTilt + 18], [0, 1], {
    ...CLAMP,
    easing: Easing.back(1.2),
  });
  const cx = interpolate(travel, [0, 1], [540, ARM.cx]);
  const cy = interpolate(travel, [0, 1], [1044, ARM.cy]);
  const half = interpolate(travel, [0, 1], [464, ARM.half]) * draw;
  const angle = interpolate(travel, [0, 1], [-3, 0]) + TILT_DEG * tilt;
  const flash = Math.max(
    interpolate(frame, [CUE.metricHit, CUE.metricHit + 10], [1, 0], CLAMP),
    interpolate(frame, [CUE.verdictLock, CUE.verdictLock + 12], [1, 0], CLAMP),
  );
  return { cx, cy, half, angle, flash, visible: frame >= CUE.dossierEnter };
};

/** 横梁两端（天平盘挂点），与 beamAt 同一几何 */
export const armEnds = (frame: number) => {
  const b = beamAt(frame);
  const r = (b.angle * Math.PI) / 180;
  const dx = Math.cos(r) * ARM.half;
  const dy = Math.sin(r) * ARM.half;
  return { left: { x: ARM.cx - dx, y: ARM.cy - dy }, right: { x: ARM.cx + dx, y: ARM.cy + dy } };
};
