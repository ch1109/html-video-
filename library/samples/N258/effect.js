/* N258 屋子一转就到海边：立方体相邻两面共用棱线旋转 90° 无缝透视切换。 */
AVSLook.effect("N258", AVSGL.effect({ seconds: 0.95, ease: "柔和" }, `
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform float perspective; // = 0.55
uniform vec3 bgColor; // = vec3(0.063, 0.075, 0.098)

vec4 projectFace(vec2 uv, float startX, float endX, float hStart, float hEnd, bool isTo) {
  float span = endX - startX;
  if (abs(span) < 0.002) return vec4(0.0);
  float u = (uv.x - startX) / span;
  if (u < 0.0 || u > 1.0) return vec4(0.0);
  float hh = mix(hStart, hEnd, u);
  float v = (uv.y - 0.5) / max(hh, 0.05) + 0.5;
  if (v < 0.0 || v > 1.0) return vec4(0.0);
  vec3 c = isTo ? getToColor(vec2(u, v)).rgb : getFromColor(vec2(u, v)).rgb;
  return vec4(c, 1.0);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float dir = direction.x >= 0.0 ? 1.0 : -1.0;
  // 共用棱线位置随进度匀速横移（向左转时棱线从右 1.0 移向左 0.0）
  float seam = dir < 0.0 ? (1.0 - p) : p;
  float bulge = sin(p * 3.14159265);
  float hNear = 1.0 - perspective * 0.04 * bulge;
  float hFarFrom = mix(1.0, 1.0 - perspective * 0.34, p);
  float hFarTo = mix(1.0 - perspective * 0.34, 1.0, p);

  vec4 faceA = dir < 0.0
    ? projectFace(uv, 0.0, seam, hFarFrom, hNear, false)
    : projectFace(uv, seam, 1.0, hNear, hFarFrom, false);
  vec4 faceB = dir < 0.0
    ? projectFace(uv, seam, 1.0, hNear, hFarTo, true)
    : projectFace(uv, 0.0, seam, hFarTo, hNear, true);

  vec3 col = bgColor;
  if (faceA.a > 0.5) {
    float shade = mix(1.0, 0.62, p);
    col = faceA.rgb * shade;
  } else if (faceB.a > 0.5) {
    float shade = mix(0.62, 1.0, p);
    col = faceB.rgb * shade;
  }

  // 共用垂直棱线微高光增强立体感，首尾自动淡出
  float seamHi = exp(-abs(uv.x - seam) * 140.0) * 0.24 * bulge;
  col += vec3(seamHi);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
