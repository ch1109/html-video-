/* S215 磨砂窥窗：确定性多采样磨砂雾 + 两枚线索圆窗开合 + 跟随主圆窗扩满揭晓后场，零动态 filter:blur。 */
AVSLook.effect("S215", AVSGL.effect({ seconds: 2.6, ease: "匀速" }, `
uniform vec3 fogColor; // = vec3(1.0, 0.965, 0.933)
uniform float fogAmount; // = 0.32
uniform float blurRadius; // = 0.018
uniform float ringWidth; // = 0.006

float hash21(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

// 确定性 12 点圆周散射，避免使用任何浏览器 filter:blur
vec3 frostedFrom(vec2 uv, float radius) {
  vec3 acc = getFromColor(uv).rgb * 0.16;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.52359878;
    float r = radius * (i < 6 ? 0.55 : 1.0);
    vec2 o = vec2(cos(a) / max(ratio, 0.2), sin(a)) * r;
    acc += getFromColor(clamp(uv + o, 0.0, 1.0)).rgb * 0.07;
  }
  return acc;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 s = vec2(ratio, 1.0);

  // 磨砂底图：柔焦前场 + 暖白薄雾 + 轻微固定胶片颗粒
  vec3 sharpFrom = getFromColor(uv).rgb;
  vec3 sharpTo = getToColor(uv).rgb;
  float grain = (hash21(floor(uv * 520.0)) - 0.5) * 0.035;
  vec3 fogged = mix(frostedFrom(uv, blurRadius), fogColor, clamp(fogAmount, 0.0, 0.8)) + vec3(grain);

  // 两条线索小圆窗：中左 (0.34, 0.48) 与右上 (0.75, 0.74)，依次慢开慢关
  float k1 = sin(clamp((p - 0.08) / 0.34, 0.0, 1.0) * 3.14159265);
  float k2 = sin(clamp((p - 0.26) / 0.34, 0.0, 1.0) * 3.14159265);
  float r1 = 0.11 * smoothstep(0.0, 1.0, k1);
  float r2 = 0.13 * smoothstep(0.0, 1.0, k2);
  float d1 = length((uv - vec2(0.34, 0.48)) * s);
  float d2 = length((uv - vec2(0.75, 0.74)) * s);

  // 主圆窗沿下方左右平滑跟随，后段 0.60→0.96 加速扩满四角
  float panK = clamp(p / 0.62, 0.0, 1.0);
  float mainX = mix(0.28, 0.72, 0.5 - 0.5 * cos(panK * 3.14159265));
  float mainY = 0.27;
  vec2 mainCenter = vec2(mainX, mainY);
  float maxR = length(vec2(max(mainX, 1.0 - mainX) * ratio, 1.0 - mainY)) + 0.08;
  float expand = pow(smoothstep(0.58, 0.96, p), 1.85);
  float rMain = mix(0.185, maxR, expand);
  float dMain = length((uv - mainCenter) * s);

  float aa = 0.004;
  float m1 = r1 > 0.005 ? (1.0 - smoothstep(r1 - aa, r1 + aa, d1)) : 0.0;
  float m2 = r2 > 0.005 ? (1.0 - smoothstep(r2 - aa, r2 + aa, d2)) : 0.0;
  float mMain = 1.0 - smoothstep(rMain - aa, rMain + aa, dMain);
  float clearMask = max(mMain, max(m1, m2));

  // 圆窗内显示锐利清晰的下一场画面，窗外为磨砂前场
  vec3 col = mix(fogged, sharpTo, clearMask);

  // 锐利细白描边（扩满前淡出归零）
  float ringFade = 1.0 - smoothstep(0.84, 0.97, p);
  float bMain = (1.0 - smoothstep(ringWidth * 0.4, ringWidth, abs(dMain - rMain))) * ringFade;
  float b1 = r1 > 0.01 ? (1.0 - smoothstep(ringWidth * 0.35, ringWidth * 0.85, abs(d1 - r1))) * k1 : 0.0;
  float b2 = r2 > 0.01 ? (1.0 - smoothstep(ringWidth * 0.35, ringWidth * 0.85, abs(d2 - r2))) * k2 : 0.0;
  col = mix(col, vec3(1.0, 0.99, 0.97), clamp(max(bMain, max(b1, b2)) * 0.9, 0.0, 1.0));

  // 首尾端点收敛回原图，零残留
  float startFade = smoothstep(0.0, 0.05, p);
  float endFade = smoothstep(1.0, 0.97, p);
  col = mix(sharpFrom, col, startFade);
  col = mix(sharpTo, col, endFade);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
