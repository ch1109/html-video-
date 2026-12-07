import React from "react";
import { Composition } from "remotion";
import { PROJECT } from "./generated/project";
import { Video } from "./Video";

// 尺寸、帧率、总帧数全部来自 generated/project.ts（由 project.json 与分镜生成），不要在这里写死
export const Root: React.FC = () => (
  <Composition
    id="Main"
    component={Video}
    durationInFrames={PROJECT.durationInFrames}
    fps={PROJECT.fps}
    width={PROJECT.width}
    height={PROJECT.height}
  />
);
