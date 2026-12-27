/* N110 横条错位：底层完整预绘后场，前场切为等高横条自上而下单双反向错峰滑出。 */
AVSLook.effect("N110", AVSGL.effect({ seconds: 1.2, ease: "匀速" }, `
uniform float stripes; // = 9.0
uniform float stagger; // = 0.45
uniform float edgeShade; // = 0.16

float easeInOutCubic(float x) {
  return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  float count = max(2.0, floor(stripes + 0.5));

  // WebGL UV y=1 为顶部，反转确保从上到下依次触发
  float rowFromTop = clamp(floor((1.0 - uv.y) * count), 0.0, count - 1.0);
  float normIdx = count > 1.0 ? rowFromTop / (count - 1.0) : 0.0;

  // 每条错峰启动，剩余时长匀速内套三次先慢后快再慢滑走
  float totalStagger = clamp(stagger, 0.05, 0.8);
  float slideSpan = 1.0 - totalStagger;
  float startT = normIdx * totalStagger;
  float localP = easeInOutCubic(clamp((p - startT) / max(slideSpan, 0.05), 0.0, 1.0));

  // 单数条向左（-1），双数条向右（+1）
  float parity = mod(rowFromTop, 2.0);
  float dir = parity < 0.5 ? -1.0 : 1.0;

  // 底层先完整取后场
  vec3 toCol = getToColor(uv).rgb;

  // 当前横条向左或向右滑出后的采样横坐标
  float shiftedX = uv.x - dir * localP;
  if (shiftedX < 0.0 || shiftedX > 1.0) {
    // 滑出切口外侧的极轻投影落到后场上
    float gap = shiftedX < 0.0 ? -shiftedX : shiftedX - 1.0;
    float castShade = exp(-gap * 70.0) * edgeShade * sin(localP * 3.14159265);
    return vec4(clamp(toCol * (1.0 - castShade), 0.0, 1.0), 1.0);
  }

  vec3 fromCol = getFromColor(vec2(shiftedX, uv.y)).rgb;
  // 横条滑行期间在上下交界缝施加极细暗边增强切片层感
  float stripPos = fract((1.0 - uv.y) * count);
  float seam = min(stripPos, 1.0 - stripPos);
  float lineShade = (1.0 - smoothstep(0.0, 0.06, seam)) * edgeShade * 0.45 * smoothstep(0.0, 0.08, localP) * (1.0 - smoothstep(0.92, 1.0, localP));
  return vec4(clamp(fromCol * (1.0 - lineShade), 0.0, 1.0), 1.0);
}
`));
