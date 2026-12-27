/* N028 路人遮挡：近景深色人形剪影横扫盖满镜头瞬间完成换场。 */
AVSLook.effect("N028", AVSGL.effect({ seconds: 0.95, ease: "匀速" }, `
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform vec3 occluderColor; // = vec3(0.063, 0.071, 0.094)
uniform float softness; // = 0.025

float personMask(vec2 uv, float centerX, float halfBodyW) {
  float dx = abs(uv.x - centerX);
  // 近景路人宽肩躯干 + 顶部柔和圆弧头肩轮廓
  float shoulderCurve = 0.06 * (1.0 - smoothstep(0.0, 0.36, abs(uv.y - 0.65)));
  float w = halfBodyW + shoulderCurve;
  float edge = smoothstep(w + softness, w - softness, dx);
  return edge;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float dir = direction.x >= 0.0 ? 1.0 : -1.0;
  // 从一侧全出屏幕匀速扫至另一侧全出，中点 p=0.5 宽体彻底覆盖 [0,1]
  float halfW = 0.62;
  float centerX = mix(0.5 - dir * 1.24, 0.5 + dir * 1.24, p);
  float mask = personMask(uv, centerX, halfW);

  // 背景在剪影最厚中心处切换
  vec3 bg = p < 0.5 ? getFromColor(uv).rgb : getToColor(uv).rgb;
  // 边缘轻微贴镜头失焦暗晕
  float rim = smoothstep(halfW + softness * 2.8, halfW + softness * 0.2, abs(uv.x - centerX));
  vec3 col = mix(bg, bg * 0.82, rim * 0.45);
  col = mix(col, occluderColor, mask);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
