import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { getProject } from "@theatre/core";
import { ROLE } from "../generated/tokens";

// Theatre.js 关键帧：不装 @theatre/studio（AGPL），手写导出格式的状态。
// 一个方块 0 秒 x=-300、透明度 0.2 → 2 秒 x=300、透明度 1（线性贝塞尔手柄）。
const LINEAR: [number, number, number, number] = [0, 0, 1, 1];
const STATE = {
  sheetsById: {
    SC01: {
      staticOverrides: { byObject: {} },
      sequence: {
        type: "PositionalSequence",
        length: 2,
        subUnitsPerUnit: 30,
        tracksByObject: {
          box: {
            trackIdByPropPath: { '["x"]': "tx", '["opacity"]': "to" },
            trackData: {
              tx: { type: "BasicKeyframedTrack", keyframes: [
                { id: "x0", value: -300, position: 0, handles: LINEAR, connectedRight: true },
                { id: "x1", value: 300, position: 2, handles: LINEAR, connectedRight: true },
              ] },
              to: { type: "BasicKeyframedTrack", keyframes: [
                { id: "o0", value: 0.2, position: 0, handles: LINEAR, connectedRight: true },
                { id: "o1", value: 1, position: 2, handles: LINEAR, connectedRight: true },
              ] },
            },
          },
        },
      },
    },
  },
  definitionVersion: "0.4.0",
  revisionHistory: [],
};

// 模块级单例：同一渲染标签页里只建一次工程
const project = getProject("AVS-THEATRE-SMOKE", { state: STATE });
const sheet = project.sheet("SC01");
const box = sheet.object("box", { x: 0, opacity: 1 });

const SC01: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // 时间只来自 Remotion 帧号：每帧同步写入序列位置后立即读值
  sheet.sequence.position = frame / fps;
  const { x, opacity } = box.value;
  return (
    <AbsoluteFill style={{ backgroundColor: ROLE.background, alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 160, height: 160, backgroundColor: ROLE.text, opacity, transform: `translateX(${x}px)` }} />
    </AbsoluteFill>
  );
};

export default SC01;
