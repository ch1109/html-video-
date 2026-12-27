/* N152 撕开旧画面：沿不规则折线撕裂滑开旧场景，露出白纸芯与阴影并显现新场景。 */
AVSLook.effect("N152", AVSGL.effect({ seconds: 0.95, ease: "柔和" }, `
uniform vec3 paperColor; // = vec3(0.949, 0.937, 0.906)
uniform float jagged; // = 0.04
uniform float shadowStrength; // = 0.55

float tearLine(float y) {
  // 确定性多层正弦折线，零随机抖动
  float n = sin(y * 19.0 + 0.6) * 0.45
          + sin(y * 47.0 + 2.1) * 0.30
          + sin(y * 97.0 + 4.3) * 0.16
          + sin(y * 173.0 + 1.2) * 0.09;
  return 0.5 + n * jagged;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  // 自上而下拉开裂口：顶部先张开，底部略滞后形成撕裂动势
  float tearFront = smoothstep(0.0, 0.32, p) * 1.15;
  float yLag = clamp(1.0 - uv.y, 0.0, 1.0);
  float localOpen = clamp((p * 1.38 - yLag * 0.38) / 0.82, 0.0, 1.0);
  localOpen = localOpen * localOpen * (3.0 - 2.0 * localOpen);

  float splitX = tearLine(uv.y);
  float spread = localOpen * 0.68;
  float tilt = localOpen * 0.08;

  vec3 toCol = getToColor(uv).rgb;
  // 左半边向左偏移并略微外旋
  vec2 uvL = vec2(uv.x + spread + (0.5 - uv.y) * tilt, uv.y);
  float lineL = tearLine(uvL.y);
  bool hasL = uvL.x <= lineL && uvL.x >= 0.0 && uvL.y >= 0.0 && uvL.y <= 1.0;
  float paperL = hasL ? smoothstep(0.022, 0.003, lineL - uvL.x) : 0.0;

  // 右半边向右偏移并略微外旋
  vec2 uvR = vec2(uv.x - spread - (0.5 - uv.y) * tilt, uv.y);
  float lineR = tearLine(uvR.y);
  bool hasR = uvR.x >= lineR && uvR.x <= 1.0 && uvR.y >= 0.0 && uvR.y <= 1.0;
  float paperR = hasR ? smoothstep(0.022, 0.003, uvR.x - lineR) : 0.0;

  // 撕裂未到底部时，仍连成整张旧图，只在缝线处投出裂影
  if (tearFront < yLag && localOpen < 0.01) {
    return getFromColor(uv);
  }

  vec3 col = toCol;
  // 撕口两侧向底层投射柔和阴影
  float distToGapL = max(0.0, uv.x - (lineL - spread - (0.5 - uv.y) * tilt));
  float distToGapR = max(0.0, (lineR + spread + (0.5 - uv.y) * tilt) - uv.x);
  float sh = max(exp(-distToGapL * 24.0) * step(0.001, spread), exp(-distToGapR * 24.0) * step(0.001, spread));
  col *= (1.0 - sh * shadowStrength * 0.65);

  if (hasL) {
    vec3 f = getFromColor(clamp(uvL, 0.0, 1.0)).rgb;
    col = mix(f, paperColor, paperL * 0.92);
  } else if (hasR) {
    vec3 f = getFromColor(clamp(uvR, 0.0, 1.0)).rgb;
    col = mix(f, paperColor, paperR * 0.92);
  } else if (spread < 0.002 && abs(uv.x - splitX) < 0.006) {
    col = mix(col, paperColor, 0.5);
  }
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
