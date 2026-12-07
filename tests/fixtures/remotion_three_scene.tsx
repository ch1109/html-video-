import React, { useEffect, useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { BloomEffect, EffectComposer, EffectPass, RenderPass } from "postprocessing";

// 后期：通道在 useMemo 里同步建好，useFrame(…, 1) 接管渲染——Remotion 渲染时每帧只 advance 一次，
// @react-three/postprocessing 的 <EffectComposer> 异步组装通道会错过这一次（实测输出空画面）
const Post: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new EffectPass(camera, new BloomEffect({ intensity: 1.2, luminanceThreshold: 0.4 })));
    return c;
  }, [gl, scene, camera]);
  useEffect(() => composer.setSize(size.width, size.height), [composer, size]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame(() => composer.render(), 1);
  return null;
};
import { ROLE } from "../generated/tokens";
import { rngAt } from "../generated/seeded";

// 背景星点：种子随机，只取决于下标
const STARS: [number, number, number][] = Array.from({ length: 160 }, (_, i) => [
  (rngAt(7, i * 3) - 0.5) * 20, (rngAt(7, i * 3 + 1) - 0.5) * 30, -5 - rngAt(7, i * 3 + 2) * 10,
]);

const SC01: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ backgroundColor: ROLE.background }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 40, position: [Math.sin(t * 0.4) * 1.2, 0.3, 6 - t * 0.4] }}>
        <ambientLight intensity={0.4} />
        <directionalLight position={[3, 4, 5]} intensity={2.2} />
        <mesh rotation={[t * 0.7, t * 1.1, 0]}>
          <torusKnotGeometry args={[0.9, 0.28, 160, 24]} />
          <meshStandardMaterial color={ROLE.text} roughness={0.35} />
        </mesh>
        {STARS.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.03, 6, 6]} />
            <meshBasicMaterial color={ROLE.text} />
          </mesh>
        ))}
        <Post />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export default SC01;
