/* E053 折缝翻转：相邻两页绕中央折缝反向翻折，在垂直侧立瞬间切换为新画面并展开。 */
AVSLook.effect("E053", AVSGL.effect({ seconds: 0.9, ease: "柔和" }, `
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform float perspective; // = 0.45
uniform float creaseShadow; // = 0.55

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float dir = direction.x >= 0.0 ? 1.0 : -1.0;
  float angle = p * 3.14159265;
  float c = cos(angle);
  float s = sin(angle);
  float halfScale = max(abs(c), 0.002);

  // 居中折缝坐标，dir 决定前页向哪侧翻合
  float x = (uv.x - 0.5) * dir;
  float projX = x / halfScale;
  float tilt = 1.0 + perspective * 0.35 * s * (x < 0.0 ? -1.0 : 1.0) * (1.0 - abs(x) * 1.4);
  float py = (uv.y - 0.5) / max(tilt, 0.45) + 0.5;

  // 折缝与外框之外呈现柔和底纸阴影
  if (abs(projX) > 0.5 || py < 0.0 || py > 1.0) {
    float foldDist = min(abs(abs(projX) - 0.5), min(abs(py), abs(py - 1.0)));
    float ao = smoothstep(0.0, 0.14, foldDist);
    return vec4(mix(vec3(0.06, 0.07, 0.09), vec3(0.11, 0.12, 0.15), ao), 1.0);
  }

  float sx = 0.5 + projX * dir * (p < 0.5 ? 1.0 : -1.0);
  vec2 sampleUv = vec2(clamp(sx, 0.0, 1.0), clamp(py, 0.0, 1.0));
  vec3 col = p < 0.5 ? getFromColor(sampleUv).rgb : getToColor(sampleUv).rgb;

  // 中央折缝暗槽与翻折受光变化
  float crease = 1.0 - exp(-abs(x) * 26.0);
  float shade = mix(1.0 - creaseShadow * 0.55 * s, 1.0, crease);
  float faceLight = 0.76 + 0.24 * abs(c);
  float ridge = exp(-abs(abs(projX) - 0.5) * 48.0) * 0.18 * s;
  col = col * shade * faceLight + vec3(ridge);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
