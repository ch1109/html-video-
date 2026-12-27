/* N185 失焦再清楚：WebGL 黄金角多采样真圆散景失焦，峰值交叉切换后复焦清晰。 */
AVSLook.effect("N185", AVSGL.effect({ seconds: 1.05, ease: "柔和" }, `
uniform float blurRadius; // = 0.032
uniform float bokehBoost; // = 0.35

const int TAPS = 24;

vec3 sampleBokeh(vec2 uv, float r, bool isTo) {
  if (r <= 0.0005) {
    return isTo ? getToColor(uv).rgb : getFromColor(uv).rgb;
  }
  vec2 aspect = vec2(1.0 / max(ratio, 0.2), 1.0);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  float golden = 2.39996323;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i) + 0.5;
    float rad = sqrt(fi / float(TAPS)) * r;
    float ang = fi * golden;
    vec2 offs = vec2(cos(ang), sin(ang)) * rad * aspect;
    vec2 q = clamp(uv + offs, 0.0, 1.0);
    vec3 c = isTo ? getToColor(q).rgb : getFromColor(q).rgb;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    // 高亮灯点在散景中权重更高，形成自然光斑感
    float w = 1.0 + bokehBoost * smoothstep(0.55, 1.0, lum) * 3.0;
    acc += c * w;
    wsum += w;
  }
  return acc / max(wsum, 1e-4);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float bell = sin(p * 3.14159265);
  float r = blurRadius * bell * bell;
  float mixAmt = smoothstep(0.32, 0.68, p);

  vec3 col;
  if (mixAmt <= 0.001) {
    col = sampleBokeh(uv, r, false);
  } else if (mixAmt >= 0.999) {
    col = sampleBokeh(uv, r, true);
  } else {
    vec3 cFrom = sampleBokeh(uv, r, false);
    vec3 cTo = sampleBokeh(uv, r, true);
    col = mix(cFrom, cTo, mixAmt);
  }
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
