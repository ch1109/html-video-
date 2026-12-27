/* N111 同色接续：褪旧留锚 → 二次贝塞尔轻弧移锚缩放 → 浮新入景，全程保持正圆与纯色锚点不断裂。 */
AVSLook.effect("N111", AVSGL.effect({ seconds: 1.8, ease: "匀速" }, `
uniform vec3 anchorColor; // = vec3(0.784, 0.208, 0.169)
uniform vec3 paperColor; // = vec3(0.898, 0.886, 0.863)
uniform float startX; // = 0.36
uniform float startY; // = 0.44
uniform float endX; // = 0.64
uniform float endY; // = 0.56
uniform float radiusStart; // = 0.19
uniform float radiusEnd; // = 0.13

float easeInOutCubic(float x) {
  return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
}

vec2 quadBezier(vec2 a, vec2 c, vec2 b, float t) {
  float u = 1.0 - t;
  return u * u * a + 2.0 * u * t * c + t * t * b;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec3 fromCol = getFromColor(uv).rgb;
  vec3 toCol = getToColor(uv).rgb;

  // 三段式权重：0~0.34 褪旧留锚，0.28~0.72 移锚变形，0.66~1.0 浮新入景
  float fadeOutBg = smoothstep(0.04, 0.34, p);
  float moveK = easeInOutCubic(clamp((p - 0.28) / 0.44, 0.0, 1.0));
  float fadeInBg = smoothstep(0.66, 0.96, p);

  // 二次贝塞尔轻弧轨迹（中点微向上抬弧，避免直线生硬）
  vec2 p0 = vec2(startX, startY);
  vec2 p2 = vec2(endX, endY);
  vec2 mid = 0.5 * (p0 + p2) + vec2(0.0, 0.10);
  vec2 center = quadBezier(p0, mid, p2, moveK);
  float radius = mix(radiusStart, radiusEnd, moveK);

  // 按画幅宽高比修正为严格正圆
  vec2 diff = (uv - center) * vec2(ratio, 1.0);
  float dist = length(diff);
  float aa = 0.004;
  float circleMask = 1.0 - smoothstep(radius - aa, radius + aa, dist);

  // 背景由前场褪到中性浅灰，再由中性浅灰浮出后场
  vec3 bg = p < 0.5
    ? mix(fromCol, paperColor, fadeOutBg)
    : mix(paperColor, toCol, fadeInBg);

  // 锚点显隐：前段由原图平滑聚拢为纯色圆，后段由纯色圆平滑融回新画面
  float anchorIn = smoothstep(0.03, 0.26, p);
  float anchorOut = 1.0 - smoothstep(0.74, 0.97, p);
  float anchorAlpha = anchorIn * anchorOut;

  // 锚点内部在刚起势和将收尾时轻微透出底图质感，中段保持绝对纯净同色圆
  vec3 sceneUnder = p < 0.5 ? fromCol : toCol;
  vec3 pureAnchor = mix(sceneUnder, anchorColor, clamp(anchorAlpha * 1.15, 0.0, 1.0));
  vec3 col = mix(bg, pureAnchor, circleMask * anchorAlpha);

  // 首尾端点 100% 锁回原图，零残留
  float endMask = smoothstep(0.0, 0.025, p) * smoothstep(1.0, 0.975, p);
  vec3 raw = p < 0.5 ? fromCol : toCol;
  return vec4(clamp(mix(raw, col, endMask), 0.0, 1.0), 1.0);
}
`));
