/* E036 清晰孔径：薄雾柔焦底上单一清晰圆孔平滑跟随移动，最后加速扩过四角揭晓完整清晰后场。 */
AVSLook.effect("E036", AVSGL.effect({ seconds: 2.3, ease: "匀速" }, `
uniform vec3 veilColor; // = vec3(0.969, 0.953, 0.925)
uniform float veilAmount; // = 0.28
uniform float apertureSize; // = 0.19
uniform float ringWidth; // = 0.005

vec3 softSample(vec2 uv, float radius) {
  vec3 acc = getFromColor(uv).rgb * 0.20;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.78539816;
    vec2 o = vec2(cos(a) / max(ratio, 0.2), sin(a)) * radius;
    acc += getFromColor(clamp(uv + o, 0.0, 1.0)).rgb * 0.10;
  }
  return acc;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 s = vec2(ratio, 1.0);

  vec3 rawFrom = getFromColor(uv).rgb;
  vec3 rawTo = getToColor(uv).rgb;
  vec3 mist = mix(softSample(uv, 0.022), veilColor, clamp(veilAmount, 0.0, 0.75));

  // 圆孔平滑弧线游走（0.0 -> 0.58）后停稳并加速扩张覆盖四角（0.58 -> 0.96）
  float trackK = clamp(p / 0.58, 0.0, 1.0);
  vec2 center = vec2(
    mix(0.30, 0.64, 0.5 - 0.5 * cos(trackK * 3.14159265)),
    0.50 + sin(trackK * 3.14159265) * 0.08
  );
  float d0 = length((vec2(0.0, 0.0) - center) * s);
  float d1 = length((vec2(1.0, 0.0) - center) * s);
  float d2 = length((vec2(0.0, 1.0) - center) * s);
  float d3 = length((vec2(1.0, 1.0) - center) * s);
  float maxR = max(max(d0, d1), max(d2, d3)) + 0.04;

  float expand = pow(smoothstep(0.56, 0.95, p), 2.1);
  float r = mix(apertureSize, maxR, expand);
  float dist = length((uv - center) * s);

  float aa = 0.003;
  float hole = 1.0 - smoothstep(r - aa, r + aa, dist);
  vec3 col = mix(mist, rawTo, hole);

  // 干净细白圆边（扩满前平滑淡出）
  float edgeFade = smoothstep(0.0, 0.06, p) * (1.0 - smoothstep(0.84, 0.97, p));
  float ring = (1.0 - smoothstep(ringWidth * 0.35, ringWidth, abs(dist - r))) * edgeFade;
  col = mix(col, vec3(1.0), ring * 0.92);

  // 外侧轻微暗环强调孔径焦点边界
  float outerHalo = (1.0 - smoothstep(r, r + 0.035, dist)) * (1.0 - hole) * edgeFade * 0.14;
  col *= (1.0 - outerHalo);

  float startMask = smoothstep(0.0, 0.04, p);
  float endMask = smoothstep(1.0, 0.965, p);
  col = mix(rawFrom, col, startMask);
  col = mix(rawTo, col, endMask);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
