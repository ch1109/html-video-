/* N186 像素散开重组：方块按列依次错峰缩翻换色再落回原格拼成新画面。 */
AVSLook.effect("N186", AVSGL.effect({ seconds: 1.05, ease: "柔和" }, `
uniform float cols; // = 24.0
uniform float stagger; // = 0.5
uniform vec3 gapColor; // = vec3(0.059, 0.071, 0.094)

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float nx = max(6.0, floor(cols + 0.5 + 0.0001));
  float ny = max(4.0, floor(nx / max(ratio, 0.25) + 0.5 + 0.0001));
  vec2 grid = vec2(nx, ny);

  vec2 idx = floor(uv * grid + 0.0001);
  vec2 cellUv = fract(uv * grid + 0.0001);
  vec2 cellCenter = (idx + 0.5) / grid;

  // 左到右波次推进，叠加轻微行列偏移形成有序散开重组
  float wave = idx.x / max(nx - 1.0, 1.0);
  float rowShift = 0.12 * sin(idx.y * 1.7 + idx.x * 0.4);
  float st = clamp(stagger, 0.2, 0.8);
  float local = clamp((p - wave * st - max(0.0, rowShift) * 0.15) / max(1.0 - st, 0.18), 0.0, 1.0);

  // 飞起时微上抬并横向收窄模拟翻牌换色
  float lift = sin(local * 3.14159265);
  float flipX = abs(cos(local * 3.14159265));
  float shrinkY = 1.0 - 0.34 * lift;
  vec2 q = cellUv - 0.5;
  q.y += lift * 0.16;

  float inside = step(abs(q.x), 0.5 * max(flipX, 0.001)) * step(abs(q.y), 0.5 * shrinkY);
  if (inside < 0.5) {
    return vec4(gapColor, 1.0);
  }

  bool showTo = local >= 0.5;
  // 方块飞起期采样格心色呈像素化，首尾落定恢复高清连续像素
  vec2 mappedUv = clamp((idx + 0.5 + vec2(q.x / max(flipX, 0.08), q.y / max(shrinkY, 0.2))) / grid, 0.0, 1.0);
  vec2 sampleUv = mix(mappedUv, cellCenter, smoothstep(0.05, 0.38, lift) * 0.85);
  vec3 col = showTo ? getToColor(sampleUv).rgb : getFromColor(sampleUv).rgb;
  // 翻转中段轻微高光提示立体翻面
  col += vec3(0.09 * lift * (1.0 - flipX));
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
