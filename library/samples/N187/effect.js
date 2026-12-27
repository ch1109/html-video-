/* N187 跟着人走换了地方：前景主体锚区始终留存，宽遮挡墙在背后扫过暗换场景。 */
AVSLook.effect("N187", AVSGL.effect({ seconds: 1.1, ease: "柔和" }, `
uniform vec3 wallColor; // = vec3(0.549, 0.247, 0.196)
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform float subjectRadius; // = 0.13

float brickShade(vec2 uv) {
  float rows = 14.0;
  float cols = 8.0 * max(ratio, 0.6);
  float r = floor(uv.y * rows + 0.0001);
  float stagger = mod(r, 2.0) * 0.5;
  vec2 cell = fract(vec2(uv.x * cols + stagger, uv.y * rows) + 0.0001);
  float mortar = step(0.08, cell.x) * step(0.11, cell.y);
  float tone = 0.88 + 0.16 * sin(r * 2.1 + floor(uv.x * cols + stagger + 0.0001) * 3.7);
  return mix(0.62, tone, mortar);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float dir = direction.x >= 0.0 ? 1.0 : -1.0;
  // 宽墙在背后从一侧滑过盖满背景（p=0.5 彻底铺满）
  float wallHalf = 0.58;
  float wallCx = mix(0.5 - dir * 1.16, 0.5 + dir * 1.16, p);
  float inWall = smoothstep(wallHalf + 0.006, wallHalf - 0.006, abs(uv.x - wallCx));

  vec3 bg = p < 0.5 ? getFromColor(uv).rgb : getToColor(uv).rgb;
  vec3 wall = wallColor * brickShade(vec2(uv.x - wallCx, uv.y));
  // 墙边轻微投影到后景
  float edgeSh = smoothstep(wallHalf + 0.045, wallHalf, abs(uv.x - wallCx)) * (1.0 - inWall) * 0.35;
  vec3 sceneBg = mix(bg * (1.0 - edgeSh), wall, inWall);

  // 前景居中跟踪主体剪影窗口（柔和呼吸步幅，始终停在中心不断裂）
  float bob = sin(p * 12.56637) * 0.012;
  vec2 subUv = vec2((uv.x - 0.5) * ratio, uv.y - (0.48 + bob));
  float head = length(subUv - vec2(0.0, subjectRadius * 1.15)) - subjectRadius * 0.42;
  float torso = length(vec2(subUv.x * 1.35, subUv.y + subjectRadius * 0.28)) - subjectRadius * 0.85;
  float sdf = min(head, torso);
  float subMask = smoothstep(0.008, -0.006, sdf) * smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.88, 1.0, p));

  // 主体区域保留清晰前像并用细亮轮廓区分背景墙
  float outline = exp(-abs(sdf) * 160.0) * 0.35 * smoothstep(0.0, 0.15, p) * (1.0 - smoothstep(0.85, 1.0, p));
  vec3 fg = mix(getFromColor(uv).rgb, getToColor(uv).rgb, smoothstep(0.45, 0.55, p));
  vec3 col = mix(sceneBg, fg, subMask);
  col += vec3(outline * inWall);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
