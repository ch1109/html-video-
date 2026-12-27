/* E032 水膜换片：双频起伏透明水膜从左向右扫过，膜内产生轻折射、红蓝色散与断续高光，膜外零变形。 */
AVSLook.effect("E032", AVSGL.effect({ seconds: 2.0, ease: "柔和" }, `
uniform float filmWidth; // = 0.14
uniform float waveAmp; // = 0.085
uniform float refractStrength; // = 0.055
uniform float glint; // = 0.34

float waveFront(float y, float p) {
  float w1 = sin(y * 7.2 + p * 3.1) * 0.56;
  float w2 = sin(y * 15.8 - p * 4.4 + 1.2) * 0.29;
  float w3 = cos(y * 27.3 + 0.7) * 0.15;
  return (w1 + w2 + w3) * waveAmp;
}

vec3 sampleChroma(bool useTo, vec2 uv, vec2 disp) {
  vec2 uvR = clamp(uv + disp * 0.94, 0.0, 1.0);
  vec2 uvG = clamp(uv + disp * 1.00, 0.0, 1.0);
  vec2 uvB = clamp(uv + disp * 1.06, 0.0, 1.0);
  float r = useTo ? getToColor(uvR).r : getFromColor(uvR).r;
  float g = useTo ? getToColor(uvG).g : getFromColor(uvG).g;
  float b = useTo ? getToColor(uvB).b : getFromColor(uvB).b;
  return vec3(r, g, b);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  float coreW = max(filmWidth, 0.04);
  float tailW = coreW * 1.85;

  // 让前沿从画外左侧完整起势、扫过右侧画外收尾
  float leadX = mix(-tailW - waveAmp, 1.0 + coreW + waveAmp, p) + waveFront(uv.y, p);
  float d = leadX - uv.x;

  // 膜外：右侧尚未扫过保留纯净 from，左侧已彻底离开保留纯净 to
  if (d <= 0.0) return vec4(getFromColor(uv).rgb, 1.0);
  if (d >= coreW + tailW) return vec4(getToColor(uv).rgb, 1.0);

  // 核心波脊 (0 -> coreW) 与渐薄尾部 (coreW -> coreW + tailW)
  float coreMask = smoothstep(0.0, coreW * 0.35, d) * (1.0 - smoothstep(coreW * 0.65, coreW + tailW, d));
  float ridge = sin(clamp(d / coreW, 0.0, 1.0) * 3.14159265);
  float slope = cos(clamp(d / coreW, 0.0, 1.0) * 3.14159265) * step(d, coreW);

  // 局部折射方向与偏移（只在膜内生效）
  float rippleY = sin(uv.y * 22.0 + d * 18.0) * 0.35;
  vec2 disp = vec2(slope * 0.75 + coreMask * 0.25, rippleY * coreMask) * refractStrength * coreMask;

  // 换图隐藏在变形最强的膜脊中心附近
  float swapK = smoothstep(coreW * 0.22, coreW * 0.82, d);
  vec3 cFrom = sampleChroma(false, uv, disp);
  vec3 cTo = sampleChroma(true, uv, -disp * 0.85);
  vec3 col = mix(cFrom, cTo, swapK);

  // 坡陡处轻度压暗，波脊处叠加断续水膜亮斑
  float shade = clamp(-slope, 0.0, 1.0) * 0.14 * coreMask;
  float brokenSpec = smoothstep(0.35, 0.85, sin(uv.y * 19.0 + p * 6.0) * cos(uv.y * 9.0 - d * 12.0));
  float highlight = pow(max(ridge, 0.0), 3.0) * (0.45 + 0.55 * brokenSpec) * glint;
  col = col * (1.0 - shade) + vec3(0.92, 0.97, 1.0) * highlight;

  // 首尾端点 100% 锁回原图，零残留
  float endMask = smoothstep(0.0, 0.025, p) * smoothstep(1.0, 0.975, p);
  vec3 raw = p < 0.5 ? getFromColor(uv).rgb : getToColor(uv).rgb;
  return vec4(clamp(mix(raw, col, endMask), 0.0, 1.0), 1.0);
}
`));
