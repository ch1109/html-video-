/* E030 同形跨尺度：固定中心 (0.5, 0.5) 同心圆边界，前场向外推近穿越，后场在圆口内由小长大衔接。 */
AVSLook.effect("E030", AVSGL.effect({ seconds: 1.35, ease: "柔和" }, `
uniform vec3 ringColor; // = vec3(0.902, 0.812, 0.627)
uniform float zoomStrength; // = 1.85
uniform float ringWidth; // = 0.016

vec2 scaleAroundCenter(vec2 uv, float s) {
  return (uv - 0.5) / max(s, 0.001) + 0.5;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  // 严格等比同心圆距离（适配 16:9 / 9:16 / 1:1）
  vec2 centered = (uv - 0.5) * vec2(ratio, 1.0);
  float dist = length(centered);
  float maxR = length(vec2(0.5 * ratio, 0.5)) + 0.08;

  // 前场持续向内穿越放大；后场从稍小尺度接住圆口并稳步回落到 1.0
  float fromScale = 1.0 + p * zoomStrength;
  float toScale = mix(0.58, 1.0, smoothstep(0.0, 1.0, p));

  vec2 uvFrom = clamp(scaleAroundCenter(uv, fromScale), 0.0, 1.0);
  vec2 uvTo = clamp(scaleAroundCenter(uv, toScale), 0.0, 1.0);
  vec3 cFrom = getFromColor(uvFrom).rgb;
  vec3 cTo = getToColor(uvTo).rgb;

  // 共享同心圆边界先慢后快向外扩至覆盖四角
  float holeR = mix(0.0, maxR, smoothstep(0.06, 0.92, p));
  float aa = 0.006;
  float innerMask = 1.0 - smoothstep(holeR - aa, holeR + aa, dist);

  // 圆口边缘叠一层温和的同心环与细刻度，直观提示跨尺度切换
  float ringBand = 1.0 - smoothstep(ringWidth * 0.45, ringWidth, abs(dist - holeR));
  float ang = atan(centered.y, centered.x);
  float ticks = smoothstep(0.86, 0.96, cos(ang * 24.0)) * 0.35;
  float ringFade = smoothstep(0.04, 0.16, p) * (1.0 - smoothstep(0.82, 0.96, p));

  // 圆口内侧轻微暗角增加纵深感
  float innerVignette = smoothstep(holeR, max(holeR - 0.12, 0.0), dist);
  vec3 toDepth = cTo * mix(0.86, 1.0, innerVignette);
  vec3 col = mix(cFrom, toDepth, innerMask);
  col = mix(col, ringColor, clamp(ringBand * (0.78 + ticks) * ringFade, 0.0, 1.0));

  // 外圈同心细虚环暗示第二层比例尺标定
  float outerR = holeR + ringWidth * 3.0;
  float outerRing = (1.0 - smoothstep(0.002, 0.006, abs(dist - outerR))) * smoothstep(0.25, 0.55, cos(ang * 36.0));
  col = mix(col, ringColor, outerRing * ringFade * 0.45);

  float endMask = smoothstep(0.0, 0.025, p) * smoothstep(1.0, 0.975, p);
  vec3 raw = p < 0.5 ? getFromColor(uv).rgb : getToColor(uv).rgb;
  return vec4(clamp(mix(raw, col, endMask), 0.0, 1.0), 1.0);
}
`));
