import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import "./generated/fonts";
import { PROJECT } from "./generated/project";
import { SCENES } from "./generated/scenes";
import { TIMING } from "./generated/timing";
import { ROLE } from "./generated/tokens";
import { Captions } from "./components/Captions";
import { Beam, Stage } from "./components/Stage";

// 每幕的帧区间来自分镜（generated/timing.ts）；幕内画面写在 scenes/SCxx.tsx
const SCENE_RANGES: Record<string, readonly [number, number]> = TIMING.scenes;

export const Video: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: ROLE.background }}>
    <Stage />
    {Object.entries(SCENE_RANGES).map(([id, [from, end]]) => {
      const Scene = SCENES[id];
      return Scene ? (
        <Sequence key={id} name={id} from={from} durationInFrames={end - from}>
          <Scene />
        </Sequence>
      ) : null;
    })}
    {/* 记忆点光束跨幕连续：放在幕之上、字幕之下 */}
    <Beam />
    <Captions />
    {PROJECT.audio ? <Audio src={staticFile(PROJECT.audio)} /> : null}
  </AbsoluteFill>
);
