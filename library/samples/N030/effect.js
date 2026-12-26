/* N030 过曝换场：高光先溢出成胶片光晕，峰值处换入后场并先浮现暗部轮廓再显影。 */
AVSLook.effect("N030", AVSGL.effect({ seconds: 1.3, ease: "柔和" }, `
uniform float exposure; // = 1.15
uniform float warmth; // = 0.7

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// 确定性 8 向光晕采样，避免任何动态 filter:blur
vec3 bloomSample(bool useTo, vec2 uv, float radius) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.78539816;
    vec2 o = vec2(cos(a), sin(a)) * radius;
    vec2 q = clamp(uv + o, 0.0, 1.0);
    vec3 c = useTo ? getToColor(q).rgb : getFromColor(q).rgb;
    float hi = smoothstep(0.45, 0.98, luma(c));
    acc += c * (0.35 + 0.65 * hi);
  }
  return acc / 8.0;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec3 tint = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.91, 0.74), clamp(warmth, 0.0, 1.0));
  // 两侧对称但出光略快、回落显影略缓
  float flash = p < 0.5
    ? pow(smoothstep(0.0, 0.5, p), 1.35)
    : pow(1.0 - smoothstep(0.5, 1.0, p), 1.15);
  float strength = flash * clamp(exposure, 0.2, 2.5);
  vec2 centered = (uv - 0.5) * vec2(ratio, 1.0);
  float radial = smoothstep(1.35, 0.05, length(centered));

  vec3 a = getFromColor(uv).rgb;
  vec3 b = getToColor(uv).rgb;
  bool inSecond = p >= 0.5;
  vec3 base = inSecond ? b : a;
  float y = luma(base);

  // 前场高光优先溢出；后场暗部轮廓优先显影
  float gate = inSecond
    ? clamp(strength * (0.62 + 0.65 * y + 0.28 * radial), 0.0, 1.0)
    : clamp(strength * (0.58 + 0.85 * y + 0.22 * radial), 0.0, 1.0);

  vec3 halo = bloomSample(inSecond, uv, 0.015 + 0.045 * flash);
  vec3 lifted = base + halo * strength * 0.42 * tint;
  // 峰值处平滑收敛到带胶片色偏的柔和白光
  vec3 flashCol = mix(tint, vec3(1.0), smoothstep(0.65, 1.0, flash) * 0.55);
  float wash = smoothstep(0.08, 0.96, gate);
  vec3 outCol = mix(lifted, flashCol, wash);
  // 首尾端点 100% 锁回原图，零残留偏色
  float endMask = smoothstep(0.0, 0.04, p) * smoothstep(1.0, 0.96, p);
  vec3 raw = p < 0.5 ? a : b;
  return vec4(clamp(mix(raw, outCol, endMask), 0.0, 1.0), 1.0);
}
`));
