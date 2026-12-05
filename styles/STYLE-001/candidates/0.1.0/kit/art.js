/* STYLE-001 候选 0.1.0 占位素材（原创简化造型，本地程序生成）。
   S1 复刻不得使用原片画面、真人肖像与角标（R4.3）：人物一律为无脸中性剪影，物件为简化原创造型。
   与原片的质感差距（真实摄影抠像、写实金属）是已知缺口，记入复刻对照。颜色只取 tokens 色板。 */
(function () {
  const P = window.TOKENS.palette;

  function svg(vb, w, h, body, cls) {
    return `<svg class="${cls || "k-svg"}" viewBox="${vb}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  }
  const stop = (o, c, a) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`;

  // 共享渐变：金属（GEN-004 steelDark → steelLight）、灰度肤色与衣物（灰度抠像替身）、纸张
  function defs() {
    const metal = [stop(0, P.steelDark), stop(0.22, P.steelLight), stop(0.48, P.steel), stop(0.7, P.steelLight), stop(1, P.steelDark)].join("");
    return (
      `<linearGradient id="k-metal-h" x1="0" x2="1" y1="0" y2="0">${metal}</linearGradient>` +
      `<linearGradient id="k-metal-v" x1="0" x2="0" y1="0" y2="1">${metal}</linearGradient>` +
      `<linearGradient id="k-skin" x1="0" x2="1" y1="0" y2="1">${stop(0, P.steelLight)}${stop(1, P.steel)}</linearGradient>` +
      `<linearGradient id="k-cloth" x1="0" x2="0.4" y1="0" y2="1">${stop(0, P.steelDark)}${stop(1, P.ink)}</linearGradient>` +
      `<linearGradient id="k-paper" x1="0" x2="0" y1="0" y2="1">${stop(0, P.white)}${stop(1, P.steelLight)}</linearGradient>` +
      `<linearGradient id="k-floor" x1="0" x2="0" y1="0" y2="1">${stop(0, P.steel)}${stop(1, P.steelLight)}</linearGradient>` +
      `<linearGradient id="k-glass" x1="0" x2="1" y1="0" y2="0">${stop(0, P.white, 0.15)}${stop(0.3, P.white, 0.55)}${stop(1, P.white, 0.1)}</linearGradient>`
    );
  }

  /* ---------- 人物（无脸中性剪影） ---------- */
  // 半身像：pose = stand（双手背后）| gesture（右手抬起讲话）
  function person(w, h, pose) {
    const arm =
      pose === "gesture"
        ? `<path d="M318 488 C326 424 300 392 262 380" fill="none" stroke="${P.steelDark}" stroke-width="54" stroke-linecap="round"/><ellipse cx="252" cy="372" rx="30" ry="36" fill="url(#k-skin)"/>`
        : "";
    return svg(
      "0 0 400 520",
      w,
      h,
      `<path d="M34 520 C40 352 92 284 200 272 C308 284 360 352 366 520 Z" fill="url(#k-cloth)"/>` +
        `<path d="M168 226 h64 v58 c-12 16 -52 16 -64 0z" fill="${P.steel}"/>` +
        `<ellipse cx="200" cy="148" rx="72" ry="90" fill="url(#k-skin)"/>` +
        `<path d="M124 150 C116 66 168 40 206 44 C258 46 288 88 278 152 C268 118 246 100 204 100 C168 100 136 116 124 150Z" fill="${P.ink}"/>` +
        `<path d="M156 292 L200 350 L244 292" fill="none" stroke="${P.steel}" stroke-width="8"/>` +
        arm,
    );
  }
  // 全身行走剪影（GEN-006 沿线行走）：phase 0/1 两种步态
  function walker(w, h, phase) {
    const legs =
      phase === 1
        ? `<path d="M52 176 L34 300 M70 176 L96 296" stroke="${P.ink}" stroke-width="20" stroke-linecap="round"/>`
        : `<path d="M54 176 L74 300 M68 176 L40 296" stroke="${P.ink}" stroke-width="20" stroke-linecap="round"/>`;
    return svg(
      "0 0 120 320",
      w,
      h,
      legs +
        `<path d="M34 70 C34 52 86 52 88 70 L94 184 L30 184 Z" fill="url(#k-cloth)"/>` +
        `<rect x="82" y="112" width="26" height="40" rx="4" fill="${P.steelDark}"/>` +
        `<circle cx="61" cy="34" r="22" fill="url(#k-skin)"/>` +
        `<path d="M39 32 C40 10 82 8 84 30 C74 22 50 22 39 32Z" fill="${P.ink}"/>`,
    );
  }
  // 小人（站立，手持文件）：群体、队列
  function worker(w, h, variant) {
    const skirt = variant === 1;
    return svg(
      "0 0 90 220",
      w,
      h,
      `<path d="M30 140 L28 214 M58 140 L60 214" stroke="${P.ink}" stroke-width="13" stroke-linecap="round"/>` +
        (skirt
          ? `<path d="M22 58 C22 46 66 46 68 58 L74 150 L16 150 Z" fill="url(#k-cloth)"/>`
          : `<path d="M22 58 C22 46 66 46 68 58 L70 146 L20 146 Z" fill="url(#k-cloth)"/><path d="M38 58 L44 92 L50 58" fill="${P.white}"/>`) +
        `<rect x="54" y="84" width="30" height="22" rx="2" fill="${P.white}" stroke="${P.steel}" stroke-width="2"/>` +
        `<circle cx="45" cy="28" r="18" fill="url(#k-skin)"/>` +
        `<path d="M27 27 C28 8 62 6 64 26 C56 18 36 18 27 27Z" fill="${P.ink}"/>`,
    );
  }

  /* ---------- 金属物件（GEN-004） ---------- */
  function trophy(w, h) {
    return svg(
      "0 0 240 300",
      w,
      h,
      `<path d="M60 30 C40 30 20 40 20 74 C20 112 56 128 74 132" fill="none" stroke="url(#k-metal-h)" stroke-width="14"/>` +
        `<path d="M180 30 C200 30 220 40 220 74 C220 112 184 128 166 132" fill="none" stroke="url(#k-metal-h)" stroke-width="14"/>` +
        `<path d="M52 20 H188 C188 110 160 158 120 166 C80 158 52 110 52 20Z" fill="url(#k-metal-h)"/>` +
        `<rect x="108" y="164" width="24" height="54" fill="url(#k-metal-h)"/>` +
        `<path d="M76 218 H164 L176 262 H64 Z" fill="url(#k-metal-h)"/><rect x="52" y="262" width="136" height="26" fill="${P.steelDark}"/>`,
    );
  }
  // 时钟：rim 金属、白表盘；分针与钴蓝扇形由调用方动画（id 前缀 prefix）
  function clock(size, prefix) {
    let ticks = "";
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r1 = i % 3 === 0 ? 206 : 222;
      ticks += `<line x1="${300 + r1 * Math.sin(a)}" y1="${300 - r1 * Math.cos(a)}" x2="${300 + 240 * Math.sin(a)}" y2="${300 - 240 * Math.cos(a)}" stroke="${P.ink}" stroke-width="${i % 3 === 0 ? 10 : 5}"/>`;
    }
    return svg(
      "0 0 600 600",
      size,
      size,
      `<circle cx="300" cy="300" r="282" fill="url(#k-metal-h)"/><circle cx="300" cy="300" r="252" fill="${P.white}"/>` +
        `<path id="${prefix}-sector" d="M300 300 L300 60 A240 240 0 0 1 300 60 Z" fill="${P.cobalt}"/>` +
        ticks +
        // 表针放进以轴心为中心的组（透明圆撑开包围盒），旋转时包围盒中心不漂移
        `<g id="${prefix}-hour"><circle cx="300" cy="300" r="150" fill="none"/><line x1="300" y1="300" x2="300" y2="150" stroke="${P.ink}" stroke-width="14" stroke-linecap="round"/></g>` +
        `<g id="${prefix}-minute"><circle cx="300" cy="300" r="216" fill="none"/><line x1="300" y1="300" x2="300" y2="84" stroke="${P.ink}" stroke-width="8" stroke-linecap="round"/></g>` +
        `<circle cx="300" cy="300" r="14" fill="${P.ink}"/>`,
    );
  }
  // 扇形路径：从 12 点顺时针 deg 度
  function sectorPath(deg) {
    const a = (Math.min(deg, 359.9) * Math.PI) / 180;
    const x = 300 + 240 * Math.sin(a);
    const y = 300 - 240 * Math.cos(a);
    return `M300 300 L300 60 A240 240 0 ${deg > 180 ? 1 : 0} 1 ${x} ${y} Z`;
  }
  function gear(size, teeth) {
    const n = teeth || 12;
    let d = "";
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? 100 : 82;
      const a0 = (i * Math.PI) / n;
      const a1 = ((i + 1) * Math.PI) / n;
      d += `${i === 0 ? "M" : "L"}${110 + r * Math.cos(a0)} ${110 + r * Math.sin(a0)} L${110 + r * Math.cos(a1)} ${110 + r * Math.sin(a1)} `;
    }
    return svg("0 0 220 220", size, size, `<path d="${d}Z" fill="url(#k-metal-h)"/><circle cx="110" cy="110" r="34" fill="${P.steelDark}"/><circle cx="110" cy="110" r="16" fill="${P.ground}"/>`);
  }

  /* ---------- 静物（GEN-009） ---------- */
  function briefcase(w, h) {
    return svg(
      "0 0 320 240",
      w,
      h,
      `<path d="M112 54 V30 C112 18 208 18 208 30 V54" fill="none" stroke="${P.steelDark}" stroke-width="14"/>` +
        `<rect x="10" y="52" width="300" height="180" rx="22" fill="${P.ink}"/><rect x="10" y="52" width="300" height="56" rx="22" fill="${P.steelDark}"/>` +
        `<rect x="140" y="96" width="40" height="26" rx="4" fill="${P.steel}"/>`,
    );
  }
  function glasses(w, h) {
    return svg(
      "0 0 220 90",
      w,
      h,
      `<circle cx="56" cy="46" r="38" fill="none" stroke="${P.ink}" stroke-width="7"/><circle cx="164" cy="46" r="38" fill="none" stroke="${P.ink}" stroke-width="7"/><path d="M94 42 C104 32 116 32 126 42" fill="none" stroke="${P.ink}" stroke-width="7"/>`,
    );
  }
  function idCard(w, h) {
    return svg(
      "0 0 260 300",
      w,
      h,
      `<rect x="96" y="0" width="68" height="90" rx="10" fill="${P.steel}"/><rect x="112" y="20" width="36" height="50" fill="${P.steelDark}"/>` +
        `<rect x="10" y="80" width="240" height="210" rx="20" fill="url(#k-paper)" stroke="${P.steel}" stroke-width="6"/>`,
    );
  }
  function binderClip(w, h) {
    return svg(
      "0 0 140 200",
      w,
      h,
      `<path d="M40 110 C20 40 40 10 70 10 C100 10 120 40 100 110" fill="none" stroke="${P.ink}" stroke-width="8"/><path d="M20 110 H120 L106 196 H34 Z" fill="${P.ink}"/>`,
    );
  }
  function newspapers(w, h) {
    let s = "";
    for (let i = 0; i < 5; i++) {
      const y = 150 - i * 30;
      s += `<rect x="${12 + (i % 2) * 10}" y="${y}" width="260" height="34" rx="6" fill="url(#k-paper)" stroke="${P.steel}" stroke-width="3"/>`;
    }
    return svg("0 0 290 190", w, h, s);
  }
  function cup(w, h) {
    return svg(
      "0 0 260 200",
      w,
      h,
      `<ellipse cx="120" cy="176" rx="118" ry="20" fill="${P.steelLight}"/><path d="M30 40 H210 C206 132 180 172 120 172 C60 172 34 132 30 40Z" fill="${P.white}"/>` +
        `<ellipse cx="120" cy="40" rx="90" ry="22" fill="${P.ink}"/><path d="M208 64 C250 64 250 124 196 126" fill="none" stroke="${P.white}" stroke-width="14"/>`,
    );
  }
  function documents(w, h) {
    const page = (x, y, r) =>
      `<g transform="translate(${x} ${y}) rotate(${r})"><rect width="230" height="300" fill="${P.white}" stroke="${P.cobalt}" stroke-width="5"/>` +
      `<rect x="24" y="26" width="182" height="30" fill="${P.cobalt}"/>` +
      [80, 112, 144, 176, 208].map((yy) => `<rect x="24" y="${yy}" width="${yy === 208 ? 110 : 182}" height="12" fill="${P.steelLight}"/>`).join("") +
      `<circle cx="178" cy="252" r="22" fill="none" stroke="${P.cobalt}" stroke-width="5"/></g>`;
    return svg("0 0 380 460", w, h, page(10, 40, -12) + page(70, 90, -4) + page(120, 150, 4));
  }
  function ship(w, h) {
    return svg(
      "0 0 1100 300",
      w,
      h,
      `<path d="M0 170 C160 130 300 210 470 170 C640 130 800 210 1100 160 V300 H0 Z" fill="${P.cobalt}"/>` +
        `<path d="M640 150 H1010 L960 206 H676 Z" fill="${P.steelDark}"/><rect x="700" y="96" width="210" height="56" fill="${P.white}"/><rect x="760" y="56" width="90" height="42" fill="${P.white}"/>` +
        [720, 760, 800, 840, 880].map((x) => `<rect x="${x}" y="112" width="20" height="16" fill="${P.steel}"/>`).join(""),
    );
  }

  /* ---------- 空间示意（A 段开场：灰度办公空间 + 玻璃会议室） ---------- */
  function office() {
    let desks = "";
    for (let i = 0; i < 6; i++) desks += `<rect x="${40 + i * 170}" y="560" width="120" height="40" fill="${P.steel}"/><rect x="${50 + i * 170}" y="600" width="8" height="60" fill="${P.steelDark}"/>`;
    let beams = "";
    for (let i = 0; i < 7; i++) beams += `<line x1="${i * 180}" y1="0" x2="${i * 180 + 40}" y2="120" stroke="${P.steel}" stroke-width="8"/>`;
    let light = "";
    for (let i = 0; i < 5; i++) light += `<polygon points="${-200 + i * 300},1920 ${-60 + i * 300},1920 ${540 + i * 140},700 ${480 + i * 140},700" fill="${P.white}" opacity="0.22"/>`;
    return svg(
      "0 0 1080 1920",
      1080,
      1920,
      `<rect width="1080" height="720" fill="${P.steelLight}"/>${beams}` +
        `<rect x="0" y="90" width="720" height="300" fill="${P.cobalt}"/>` +
        [180, 360, 540].map((x) => `<rect x="${x - 6}" y="90" width="12" height="300" fill="${P.ink}"/>`).join("") +
        `<rect x="720" y="90" width="360" height="300" fill="${P.white}" opacity="0.7"/>` +
        `<rect x="150" y="0" width="80" height="720" fill="url(#k-metal-h)"/>` +
        desks +
        `<rect y="700" width="1080" height="1220" fill="url(#k-floor)"/>${light}`,
      "k-svg k-office",
    );
  }
  function glassRoom() {
    const posts = [210, 390, 560, 730, 870].map((x) => `<line x1="${x}" y1="470" x2="${x + (x - 540) * 0.08}" y2="1080" stroke="${P.ink}" stroke-width="7"/>`).join("");
    return svg(
      "0 0 1080 1920",
      1080,
      1920,
      `<polygon points="170,380 910,380 870,470 210,470" fill="${P.steel}" opacity="0.6"/>` +
        `<polygon points="170,380 910,380 870,470 210,470" fill="none" stroke="${P.ink}" stroke-width="8"/>` +
        posts +
        `<polygon points="150,1080 930,1080 900,1110 180,1110" fill="none" stroke="${P.ink}" stroke-width="8"/>` +
        `<rect x="140" y="470" width="800" height="610" fill="url(#k-glass)" opacity="0.35"/>`,
    );
  }
  function meetingFloor() {
    return svg("0 0 1080 1920", 1080, 1920, `<polygon points="60,1150 1020,1150 880,760 200,760" fill="${P.cobalt}"/>`);
  }
  function meetingTable() {
    return svg(
      "0 0 1080 1920",
      1080,
      1920,
      `<polygon points="400,860 680,860 720,980 360,980" fill="${P.white}"/><line x1="380" y1="980" x2="380" y2="1060" stroke="${P.steel}" stroke-width="8"/><line x1="700" y1="980" x2="700" y2="1060" stroke="${P.steel}" stroke-width="8"/>` +
        [300, 780].map((x) => `<path d="M${x} 860 v90 h70 M${x} 950 l-10 80 M${x + 70} 950 l10 80" fill="none" stroke="${P.ink}" stroke-width="7"/>`).join(""),
    );
  }

  /* ---------- B 段：耐心与等待（GEN-004 物件 + 蓝色信息点；GEN-011 数量物件化） ---------- */
  // 沙漏：金属框 + 玻璃泡；上下蓝沙为 rect，被泡形裁切，调用方对 `${prefix}-top` / `${prefix}-bot` 的 y 与 height 做补间
  function hourglass(w, h, prefix) {
    const upper = "M92 70 C92 210 160 250 196 300 C232 250 300 210 300 70 Z";
    const lower = "M196 300 C160 350 92 390 92 530 L300 530 C300 390 232 350 196 300 Z";
    const post = (x) => `<rect x="${x}" y="40" width="22" height="520" rx="10" fill="url(#k-metal-h)"/><circle cx="${x + 11}" cy="200" r="15" fill="url(#k-metal-h)"/><circle cx="${x + 11}" cy="420" r="15" fill="url(#k-metal-h)"/>`;
    return svg(
      "0 0 392 600",
      w,
      h,
      `<clipPath id="${prefix}-cu"><path d="${upper}"/></clipPath><clipPath id="${prefix}-cl"><path d="${lower}"/></clipPath>` +
        `<path d="${upper}" fill="${P.white}" opacity="0.55"/><path d="${lower}" fill="${P.white}" opacity="0.55"/>` +
        `<g clip-path="url(#${prefix}-cu)"><rect id="${prefix}-top" x="80" y="110" width="232" height="200" fill="${P.cobalt}"/></g>` +
        `<rect id="${prefix}-stream" x="192" y="296" width="8" height="234" fill="${P.cobalt}"/>` +
        `<g clip-path="url(#${prefix}-cl)"><rect id="${prefix}-bot" x="80" y="530" width="232" height="0" fill="${P.cobalt}"/></g>` +
        `<path d="${upper}" fill="none" stroke="${P.steelLight}" stroke-width="6"/><path d="${lower}" fill="none" stroke="${P.steelLight}" stroke-width="6"/>` +
        post(30) + post(340) +
        `<rect x="10" y="10" width="372" height="46" rx="14" fill="url(#k-metal-h)"/><rect x="10" y="544" width="372" height="46" rx="14" fill="url(#k-metal-h)"/>` +
        `<rect x="10" y="44" width="372" height="10" fill="${P.steelDark}"/><rect x="10" y="546" width="372" height="10" fill="${P.steelDark}"/>`,
    );
  }
  function gamepad(w, h) {
    return svg(
      "0 0 360 240",
      w,
      h,
      `<path d="M70 40 H290 C340 40 356 110 352 170 C348 226 300 236 270 196 L244 164 H116 L90 196 C60 236 12 226 8 170 C4 110 20 40 70 40Z" fill="url(#k-paper)" stroke="${P.steel}" stroke-width="6"/>` +
        `<path d="M86 96 v60 M56 126 h60" stroke="${P.ink}" stroke-width="16" stroke-linecap="round"/>` +
        [[270, 100], [300, 128], [240, 128], [270, 156]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="14" fill="${P.steelDark}"/>`).join("") +
        `<circle cx="140" cy="168" r="22" fill="${P.ink}"/><circle cx="220" cy="168" r="22" fill="${P.ink}"/>`,
    );
  }
  function stopwatch(w, h) {
    let ticks = "";
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ticks += `<line x1="${120 + 78 * Math.sin(a)}" y1="${150 - 78 * Math.cos(a)}" x2="${120 + 90 * Math.sin(a)}" y2="${150 - 90 * Math.cos(a)}" stroke="${P.ink}" stroke-width="4"/>`;
    }
    return svg(
      "0 0 240 260",
      w,
      h,
      `<rect x="104" y="12" width="32" height="26" rx="6" fill="url(#k-metal-h)"/><circle cx="120" cy="150" r="108" fill="url(#k-metal-h)"/><circle cx="120" cy="150" r="96" fill="${P.white}"/>` +
        ticks +
        `<line x1="120" y1="150" x2="160" y2="96" stroke="${P.ink}" stroke-width="6" stroke-linecap="round"/><circle cx="120" cy="150" r="8" fill="${P.ink}"/>`,
    );
  }
  function armchair(w, h) {
    return svg(
      "0 0 420 340",
      w,
      h,
      `<path d="M70 30 H350 C370 30 380 46 376 70 L360 200 H60 L44 70 C40 46 50 30 70 30Z" fill="url(#k-metal-v)"/>` +
        `<rect x="30" y="180" width="360" height="70" rx="22" fill="url(#k-metal-h)"/>` +
        `<rect x="4" y="130" width="54" height="130" rx="20" fill="${P.steel}"/><rect x="362" y="130" width="54" height="130" rx="20" fill="${P.steel}"/>` +
        `<path d="M60 250 L44 334 M360 250 L376 334" stroke="${P.ink}" stroke-width="12" stroke-linecap="round"/>`,
    );
  }
  // 纸堆：n 张纸的整齐堆叠（高度 ∝ 数量）；底部对齐
  function paperStack(w, n) {
    const sheet = 16;
    const H0 = n * sheet + 20;
    let s = "";
    for (let i = 0; i < n; i++) {
      const y = H0 - (i + 1) * sheet;
      const dx = ((i * 37) % 13) - 6;
      s += `<rect x="${14 + dx}" y="${y}" width="200" height="${sheet - 3}" fill="url(#k-paper)" stroke="${P.steel}" stroke-width="2"/>`;
    }
    return svg(`0 0 228 ${H0}`, w, (w * H0) / 228, s);
  }
  function arcade(w, h) {
    return svg(
      "0 0 220 420",
      w,
      h,
      `<path d="M30 20 H190 L200 120 L180 150 L200 400 H20 L40 150 L20 120 Z" fill="url(#k-metal-h)"/>` +
        `<rect x="48" y="44" width="124" height="90" fill="${P.ink}"/><rect x="58" y="54" width="104" height="70" fill="${P.steelDark}"/>` +
        `<path d="M30 150 H190 L196 196 H24 Z" fill="${P.steelDark}"/><circle cx="80" cy="170" r="9" fill="${P.ink}"/><circle cx="140" cy="170" r="9" fill="${P.ink}"/>` +
        `<rect x="74" y="250" width="72" height="40" rx="4" fill="${P.steelDark}"/>`,
    );
  }
  function calendar(w, h) {
    let grid = "";
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) grid += `<rect x="${28 + c * 52}" y="${90 + r * 46}" width="44" height="38" fill="none" stroke="${P.steel}" stroke-width="3"/>`;
    return svg(
      "0 0 420 340",
      w,
      h,
      `<path d="M20 40 H400 L410 330 H10 Z" fill="${P.white}" stroke="${P.steelLight}" stroke-width="4"/>` +
        [60, 110, 160, 210, 260, 310, 360].map((x) => `<rect x="${x}" y="20" width="10" height="44" rx="5" fill="${P.steelDark}"/>`).join("") +
        grid,
    );
  }

  /* ---------- C 段：组织图谱与路径（GEN-005/006） ---------- */
  // 指南针：金属外圈 + 白盘；指针 `${prefix}-needle` 为以盘心为中心的组，可直接 rotation
  function compass(size, prefix) {
    let ticks = "";
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      const r1 = i % 6 === 0 ? 190 : 206;
      ticks += `<line x1="${300 + r1 * Math.sin(a)}" y1="${320 - r1 * Math.cos(a)}" x2="${300 + 222 * Math.sin(a)}" y2="${320 - 222 * Math.cos(a)}" stroke="${P.steelDark}" stroke-width="${i % 6 === 0 ? 8 : 4}"/>`;
    }
    return svg(
      "0 0 600 640",
      size,
      (size * 640) / 600,
      `<circle cx="300" cy="44" r="34" fill="none" stroke="url(#k-metal-h)" stroke-width="16"/><rect x="276" y="64" width="48" height="36" rx="8" fill="url(#k-metal-h)"/>` +
        `<circle cx="300" cy="320" r="260" fill="url(#k-metal-h)"/><circle cx="300" cy="320" r="232" fill="${P.white}"/>` +
        ticks +
        `<g id="${prefix}-needle"><circle cx="300" cy="320" r="200" fill="none"/><path d="M300 130 L330 320 L270 320 Z" fill="${P.ink}"/><path d="M300 510 L330 320 L270 320 Z" fill="${P.steel}"/></g>` +
        `<circle cx="300" cy="320" r="18" fill="${P.steelDark}"/>`,
    );
  }
  function chip(w, h) {
    let pins = "";
    for (let i = 0; i < 9; i++) {
      pins += `<rect x="${86 + i * 30}" y="18" width="12" height="30" fill="${P.steel}"/><rect x="${86 + i * 30}" y="352" width="12" height="30" fill="${P.steel}"/>`;
      pins += `<rect x="18" y="${86 + i * 30}" width="30" height="12" fill="${P.steel}"/><rect x="352" y="${86 + i * 30}" width="30" height="12" fill="${P.steel}"/>`;
    }
    return svg(
      "0 0 400 400",
      w,
      h,
      pins + `<rect x="44" y="44" width="312" height="312" rx="18" fill="${P.ink}"/><rect x="96" y="96" width="208" height="208" rx="10" fill="url(#k-metal-h)"/>`,
    );
  }

  window.KIT.art = {
    defs, person, walker, worker, trophy, clock, sectorPath, gear, briefcase, glasses, idCard, binderClip, newspapers, cup, documents, ship,
    office, glassRoom, meetingFloor, meetingTable, hourglass, gamepad, stopwatch, armchair, paperStack, arcade, calendar, compass, chip,
  };
})();
