/* N109 推挤换页：单一进度值同步驱动两张画面紧贴同向平移，严丝合缝零裂缝、零过冲。 */
AVSLook.effect("N109", AVSGL.effect({ seconds: 0.8, ease: "柔和" }, `
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform float seamShadow; // = 0.14

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  // 归一化到四向主轴（(-1,0) 向左 / (1,0) 向右 / (0,1) 向上 / (0,-1) 向下）
  vec2 d = length(direction) > 0.001 ? normalize(direction) : vec2(-1.0, 0.0);
  if (abs(d.x) >= abs(d.y)) {
    d = vec2(d.x < 0.0 ? -1.0 : 1.0, 0.0);
  } else {
    d = vec2(0.0, d.y < 0.0 ? -1.0 : 1.0);
  }

  // 与推进方向一致的坐标投影，保证两张画面共用同一个 shift 边界
  float coord = abs(d.x) > 0.5
    ? (d.x < 0.0 ? uv.x : 1.0 - uv.x)
    : (d.y < 0.0 ? uv.y : 1.0 - uv.y);

  float split = 1.0 - p;
  vec2 fromUv = uv - d * p;
  vec2 toUv = uv + d * (1.0 - p);

  vec3 col;
  if (coord < split) {
    col = getFromColor(clamp(fromUv, 0.0, 1.0)).rgb;
  } else {
    col = getToColor(clamp(toUv, 0.0, 1.0)).rgb;
  }

  // 可选极轻拼缝压影，强化两页紧贴推进的实体感；首尾严格归零
  float edgeFade = smoothstep(0.0, 0.04, p) * smoothstep(1.0, 0.96, p);
  float distSeam = abs(coord - split);
  float shade = exp(-distSeam * 90.0) * seamShadow * edgeFade;
  col *= (1.0 - shade);

  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
