/* 逐帧驱动 Motion Canvas 与 Revideo 的真实场景：两者内核同源，按帧推进生成器再绘制。 */
import { canvas, FPS } from "./_kit.js";
export const driver = (core) => async (root, make, { w = 640, h = 360, vars, scale = 1 } = {}) => {
  const logger = new core.Logger(); logger.onLogged.subscribe((x) => { if (x.level === "error") throw new Error(x.message + (x.object ? JSON.stringify(x.object) : "")); });
  const pb = new core.PlaybackManager(), status = new core.PlaybackStatus(pb); pb.fps = FPS; pb.frame = 0; pb.speed = 1;
  const d = make(), c = canvas(root, w * scale, h * scale); c.style.cssText = `width:${w}px;height:${h}px`;
  const scene = new d.klass({ ...d, name: d.name ?? "demo", size: new core.Vector2(w, h), resolutionScale: scale, logger, playback: status, meta: d.meta ?? core.createSceneMetadata?.(), timeEventsClass: core.ReadOnlyTimeEvents ?? class { constructor() {} register() { return 0; } }, sharedWebGLContext: new core.SharedWebGLContext(logger), experimentalFeatures: true });
  if (vars) scene.variables.updateSignals(vars);
  pb.setup?.([scene]); await scene.reset(); const ctx = c.getContext("2d");
  const step = async (t) => { const f = Math.round(t * FPS); while (pb.frame < f) { pb.frame++; await scene.next(); } await scene.render(ctx); };
  step.canvas = c; return step;
};
