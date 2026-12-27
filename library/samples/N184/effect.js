/* N184 叠化看时间过去：底层保持 100% 不透明，仅将上层按柔和 S 曲线逐渐覆盖，避免中段发灰塌陷。 */
AVSLook.effect("N184", AVSGL.effect({ seconds: 1.8, ease: "柔和" }, `
uniform float warmth; // = 0.06
uniform float lumaLift; // = 0.05

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  // 线性光空间混合，避免伽马空间叠化中段亮度塌陷发灰
  vec3 a = max(getFromColor(uv).rgb, vec3(0.0));
  vec3 b = max(getToColor(uv).rgb, vec3(0.0));
  vec3 aLin = pow(a, vec3(2.2));
  vec3 bLin = pow(b, vec3(2.2));

  // 三次 S 曲线控制上层透明度（底层始终作为不透明基准）
  float alpha = p * p * (3.0 - 2.0 * p);
  vec3 mixLin = mix(aLin, bLin, alpha);
  vec3 col = pow(clamp(mixLin, 0.0, 1.0), vec3(1.0 / 2.2));

  // 中段轻微暖金光感与亮度保持，暗示时间自然流逝；首尾 100% 锁回原图
  float mid = sin(p * 3.14159265);
  vec3 timeTint = vec3(1.0 + warmth * 0.45 * mid, 1.0 + warmth * 0.12 * mid, 1.0 - warmth * 0.35 * mid);
  col = col * timeTint + vec3(lumaLift * 0.32 * mid * mid);

  // 两端严格锁回原始采样，保证零偏色残留
  float endMask = smoothstep(0.0, 0.03, p) * smoothstep(1.0, 0.97, p);
  vec3 raw = p < 0.5 ? a : b;
  return vec4(clamp(mix(raw, col, endMask), 0.0, 1.0), 1.0);
}
`));
