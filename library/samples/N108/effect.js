/* N108 圆孔展开：从指定圆形物件坐标原地展开锐利圆孔，孔内后场静止不变形，末段 15% 描边干净淡出。 */
AVSLook.effect("N108", AVSGL.effect({ seconds: 0.9, ease: "柔和" }, `
uniform float originX; // = 0.64
uniform float originY; // = 0.48
uniform float startRadius; // = 0.06
uniform vec3 ringColor; // = vec3(0.980, 0.800, 0.082)
uniform float ringWidth; // = 0.007

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 origin = vec2(originX, originY);

  // 计算距圆心最远的屏幕四角距离，确保任意 origin 与画幅下均能完全铺满
  vec2 s = vec2(ratio, 1.0);
  float d0 = length((vec2(0.0, 0.0) - origin) * s);
  float d1 = length((vec2(1.0, 0.0) - origin) * s);
  float d2 = length((vec2(0.0, 1.0) - origin) * s);
  float d3 = length((vec2(1.0, 1.0) - origin) * s);
  float maxR = max(max(d0, d1), max(d2, d3)) + 0.02;

  float dist = length((uv - origin) * s);
  float r = mix(startRadius, maxR, p);

  // 锐利抗锯齿边缘，无大羽化发虚
  float aa = 0.0025;
  float holeMask = 1.0 - smoothstep(r - aa, r + aa, dist);

  vec3 a = getFromColor(uv).rgb;
  vec3 b = getToColor(uv).rgb;
  vec3 col = mix(a, b, holeMask);

  // 圆孔细描边：开头利落显现，末段 15% 淡出零残留
  float ringFade = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.85, 0.98, p));
  if (ringWidth > 0.0005 && ringFade > 0.001) {
    float band = 1.0 - smoothstep(ringWidth - aa, ringWidth + aa, abs(dist - r));
    col = mix(col, ringColor, band * ringFade);
  }

  float endMask = smoothstep(0.0, 0.02, p) * smoothstep(1.0, 0.98, p);
  vec3 raw = p < 0.5 ? a : b;
  return vec4(clamp(mix(raw, col, endMask), 0.0, 1.0), 1.0);
}
`));
