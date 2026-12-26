/* N029 甩镜接续：同向高速甩镜带方向性运动模糊，峰值速度处无缝接续两张画面。 */
AVSLook.effect("N029", AVSGL.effect({ seconds: 0.76, ease: "匀速" }, `
uniform vec2 direction; // = vec2(-1.0, 0.0)
uniform float blur; // = 0.45

const int SAMPLES = 24;

float hash21(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

vec4 sampleStrip(vec2 q, vec2 d) {
  if (dot(q - 0.5, -d) < 0.5 * dot(d, d)) {
    return getFromColor(clamp(q, 0.0, 1.0));
  }
  return getToColor(clamp(q + d, 0.0, 1.0));
}

vec4 transition(vec2 uv) {
  vec2 d = sign(direction);
  float p = clamp(progress, 0.0, 1.0);
  float h = 1.0 - abs(2.0 * p - 1.0);
  // 两端起落利落，中段集中拉高速度感
  float easeAmt = 0.5 * h * h * (0.35 + 0.65 * h);
  float pos = p < 0.5 ? easeAmt : 1.0 - easeAmt;
  float streak = blur * h * h * (0.25 + 0.75 * h);
  vec2 base = uv - d * pos;
  float jitter = hash21(uv);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float k = (float(i) + jitter) / float(SAMPLES) - 0.5;
    float w = 1.0 - 0.45 * abs(k * 2.0);
    vec4 c = sampleStrip(base + d * k * streak, d);
    acc += c.rgb * w;
    wsum += w;
  }
  // 峰值瞬间轻微提亮模拟快门拉丝透光
  float peak = smoothstep(0.65, 1.0, h) * 0.06 * blur;
  return vec4(clamp(acc / max(wsum, 1e-4) + vec3(peak), 0.0, 1.0), 1.0);
}
`));
