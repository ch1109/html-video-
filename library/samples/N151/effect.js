/* N151 箱子一合一开：上下双扉箱盖带锁扣闭合遮屏暗换场景后再打开。 */
AVSLook.effect("N151", AVSGL.effect({ seconds: 1.1, ease: "柔和" }, `
uniform vec3 boxColor; // = vec3(0.361, 0.231, 0.157)
uniform vec3 claspColor; // = vec3(0.847, 0.671, 0.329)
uniform float hold; // = 0.18

float lidShade(vec2 uv, float edgeY) {
  // 细微箱面皮纹起伏与缝边暗影
  float grain = sin(uv.x * 180.0 + sin(uv.y * 22.0) * 1.4) * 0.025 + sin(uv.y * 120.0) * 0.015;
  float bevel = smoothstep(0.0, 0.06, abs(uv.y - edgeY));
  return mix(0.68, 1.0, bevel) + grain;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  if (p <= 0.001) return getFromColor(uv);
  if (p >= 0.999) return getToColor(uv);

  float h = clamp(hold, 0.08, 0.34);
  float halfGap = (1.0 - h) * 0.5;
  // 合盖进度 0→1（合拢），1→1（停顿），1→0（打开）
  float closeAmt = p < halfGap ? p / halfGap : (p > halfGap + h ? (1.0 - p) / halfGap : 1.0);
  closeAmt = closeAmt * closeAmt * (3.0 - 2.0 * closeAmt);

  // 合拢时略向内推近，开盖时由远拉回
  float bgScale = p < 0.5 ? mix(1.0, 0.90, closeAmt) : mix(0.90, 1.0, 1.0 - closeAmt);
  vec2 bgUv = clamp((uv - 0.5) / bgScale + 0.5, 0.0, 1.0);
  vec3 bg = p < 0.5 ? getFromColor(bgUv).rgb : getToColor(bgUv).rgb;

  // 上下两片箱盖从边缘向中线 y=0.5 闭合
  float lidEdge = closeAmt * 0.502;
  float distTop = uv.y - (1.0 - lidEdge);
  float distBot = lidEdge - uv.y;
  float inLid = smoothstep(-0.004, 0.004, max(distTop, distBot));
  float castShadow = smoothstep(0.09, 0.0, max(-distTop, -distBot)) * 0.35 * (1.0 - inLid) * smoothstep(0.0, 0.1, closeAmt);
  bg *= (1.0 - castShadow);

  float seam = abs(uv.y - 0.5);
  float seamLine = smoothstep(0.008, 0.002, seam) * smoothstep(0.94, 1.0, closeAmt);
  vec3 lidCol = boxColor * lidShade(uv, uv.y > 0.5 ? 1.0 - lidEdge : lidEdge);
  // 上盖稍亮模拟顶光
  lidCol *= uv.y > 0.5 ? 1.06 : 0.94;
  lidCol *= (1.0 - seamLine * 0.68);

  // 两侧对称黄铜锁扣
  float cxL = abs(uv.x - 0.28);
  float cxR = abs(uv.x - 0.72);
  float claspX = min(cxL, cxR);
  float edgeRef = uv.y > 0.5 ? (1.0 - lidEdge) : lidEdge;
  float claspY = abs(uv.y - edgeRef);
  float clasp = smoothstep(0.036, 0.032, claspX) * smoothstep(0.048, 0.042, claspY) * inLid;
  float claspHi = smoothstep(0.022, 0.004, claspX) * 0.22;
  lidCol = mix(lidCol, claspColor * (0.95 + claspHi), clasp);

  // 中缝细高光边线
  vec3 col = mix(bg, lidCol, inLid);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
`));
