/* N139 穿过一扇扇门：固定一点透视消失点，连续穿过层层门框进入新场景。 */
AVSLook.effect("N139", AVSGL.effect({ seconds: 1.15, ease: "柔和" }, `
uniform float doors; // = 3.0
uniform vec3 frameColor; // = vec3(0.165, 0.149, 0.137)
uniform float zoomStrength; // = 1.0

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float count = floor(clamp(doors, 2.0, 4.0) + 0.5 + 0.0001);
  vec2 centered = uv - 0.5;
  // 按进度逐层穿越门洞，最后精确收敛至满屏新场景
  float scale = mix(1.0, 1.0 + count * 0.85 * zoomStrength, p);
  float doorFade = smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.88, 1.0, p));

  vec2 uvFrom = clamp(centered / (1.0 + p * 0.65 * zoomStrength) + 0.5, 0.0, 1.0);
  vec2 uvTo = clamp(centered * mix(1.55, 1.0, p) + 0.5, 0.0, 1.0);

  vec2 box = abs(centered);
  float maxDim = max(box.x * 1.06, box.y * 1.18);
  // 门洞边界随推进向外扩开直至越过画幅
  float portal = mix(0.06, 0.72, pow(p, 1.15));
  float inTo = smoothstep(portal + 0.008, portal - 0.008, maxDim);
  vec3 col = mix(getFromColor(uvFrom).rgb, getToColor(uvTo).rgb, inTo);

  // 叠加多层透视门框产生穿越纵深
  for (int i = 0; i < 4; i++) {
    if (float(i) >= count) break;
    float phase = fract((p * (count + 0.35) + float(i)) / count + 0.0001);
    float r = mix(0.08, 0.78, phase * phase);
    float thickness = mix(0.014, 0.048, phase);
    float d = maxDim - r;
    float frame = (1.0 - smoothstep(thickness * 0.48, thickness * 0.52, abs(d))) * doorFade;
    float innerEdge = exp(-abs(d + thickness * 0.5) * 90.0) * 0.18 * doorFade;
    vec3 shade = frameColor * mix(0.65, 1.15, float(i) / max(count - 1.0, 1.0));
    // 门框四面略有明暗立体区分
    float bevel = box.y * 1.18 > box.x * 1.06 ? 1.12 : 0.88;
    col = mix(col, shade * bevel, frame * smoothstep(0.02, 0.14, phase));
    col += vec3(innerEdge);
  }
  // 轻微隧道暗角压实纵深感
  float vig = mix(1.0, 1.0 - 0.22 * smoothstep(0.28, 0.72, maxDim), doorFade);
  return vec4(clamp(col * vig, 0.0, 1.0), 1.0);
}
`));
