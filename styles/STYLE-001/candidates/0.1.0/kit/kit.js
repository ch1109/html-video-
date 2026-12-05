/* STYLE-001 候选 0.1.0 时间线辅助（kit）。时长与缓动只取 tokens.js（window.TOKENS.motion），时刻只取 timing.js（对齐结果）。
   复制到项目 composition/kit/ 后使用，禁止在项目内手改。 */
(function () {
  const K = window.TOKENS;
  const T = window.TIMING;
  const D = K.motion.durations;
  const E = K.motion.eases;
  const W = K.canvas.width;
  const H = K.canvas.height;
  const SVGNS = "http://www.w3.org/2000/svg";

  const sec = (frame) => frame / T.fps;
  function cue(name) {
    if (!(name in T.cues)) throw new Error("timing.js 中没有 cue: " + name);
    return sec(T.cues[name]);
  }
  function shot(id) {
    if (!(id in T.shots)) throw new Error("timing.js 中没有 shot: " + id);
    return { start: sec(T.shots[id][0]), end: sec(T.shots[id][1]) };
  }

  // 运动模糊：每个方向一个共享滤镜；同一时刻只有一次转场，所以不会互相覆盖
  let blurH = null;
  let blurV = null;
  function defs(stage) {
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    svg.innerHTML =
      '<defs><filter id="k-blur-h" x="-20%" y="-5%" width="140%" height="110%"><feGaussianBlur stdDeviation="0 0"/></filter>' +
      '<filter id="k-blur-v" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0 0"/></filter>' +
      (window.KIT.art ? window.KIT.art.defs() : "") +
      "</defs>";
    stage.appendChild(svg);
    blurH = svg.querySelector("#k-blur-h feGaussianBlur");
    blurV = svg.querySelector("#k-blur-v feGaussianBlur");
  }
  // 速度最大处模糊最强：入场先强后弱，出场先弱后强
  function motionBlur(tl, el, t, dur, axis, phase) {
    const node = axis === "v" ? blurV : blurH;
    if (!node) return;
    const peak = axis === "v" ? "0 26" : "30 0";
    tl.set(el, { filter: "url(#k-blur-" + axis + ")" }, t);
    if (phase === "in") {
      tl.fromTo(node, { attr: { stdDeviation: peak } }, { attr: { stdDeviation: "0 0" }, duration: dur * 0.8, ease: E.enter }, t);
    } else {
      tl.fromTo(node, { attr: { stdDeviation: "0 0" } }, { attr: { stdDeviation: peak }, duration: dur, ease: E.exit }, t);
    }
    tl.set(el, { filter: "none" }, t + dur);
  }

  // 用 inherit 而非 visible：子元素设为 visible 时，父画面隐藏后它仍会显示
  function show(tl, el, t) {
    tl.set(el, { visibility: "inherit" }, t);
  }
  function hide(tl, el, t) {
    tl.set(el, { visibility: "hidden" }, t);
  }

  // GEN-002 标签揭示：左缘固定向右展开（竖排标签自上而下），文字随框边显露
  function reveal(tl, el, t, duration) {
    const vertical = el.classList.contains("k-vert");
    tl.fromTo(
      el,
      { clipPath: vertical ? "inset(0% 0% 100% 0%)" : "inset(0% 100% 0% 0%)" },
      { clipPath: "inset(0% 0% 0% 0%)", duration: duration || D.reveal, ease: E.reveal },
      t,
    );
  }

  /* GEN-007 单画布连续更替。t = 新画面开始滑入的时刻（通常在关键词前 LEAD 秒）。
     重叠按「画面上看得见」计：新画面从画外滑入，约走完 swap 的 23%（power1.out 位移约 40%）内容才露头，
     旧画面的甩出要持续到那之后再 overlap 秒才结束，否则中间只剩底色（S1 Reviewer：A 17.53 s、B 7.87 s、C 2.03 s）。
     out：up（默认，上甩，新画面自右入）| left（左甩，新画面自右入）| right（右推，新画面自左入，原片 B 段 27.6–29.1 s） */
  const LEAD = 0.2;
  function whip(tl, outEl, inEl, t, out) {
    if (outEl) {
      const t0 = t + D.swap * 0.23 + D.overlap - D.exit;
      const to = out === "left" ? { x: -W * 1.05 } : out === "right" ? { x: W * 1.05 } : { y: -H * 0.9 };
      tl.to(outEl, { ...to, duration: D.exit, ease: E.exit }, t0);
      motionBlur(tl, outEl, t0, D.exit, out === "left" || out === "right" ? "h" : "v", "out");
      hide(tl, outEl, t0 + D.exit);
    }
    if (inEl) {
      show(tl, inEl, t);
      tl.fromTo(inEl, { x: out === "right" ? -W : W }, { x: 0, duration: D.swap, ease: E.enter }, t);
      motionBlur(tl, inEl, t, D.swap, "h", "in");
    }
  }

  // GEN-003 人物卡：人物已在位（随画面滑入）→ 前层钴蓝块从人物身后扩出 → 深色错位层跟上；姓名、头衔由调用方按口播揭示
  function cardIn(tl, card, t) {
    const block = card.querySelector(".k-card-block");
    const deep = card.querySelector(".k-card-deep");
    const dots = card.querySelector(".k-dots");
    tl.fromTo(block, { scale: 0.5, transformOrigin: "50% 70%" }, { scale: 1, duration: D.block, ease: E.enter }, t);
    if (deep) tl.fromTo(deep, { scale: 0.5, transformOrigin: "50% 70%" }, { scale: 1, duration: D.block, ease: E.enter }, t + D.overlap);
    if (dots) tl.fromTo(dots, { opacity: 0 }, { opacity: 1, duration: D.block, ease: E.enter }, t + D.overlap * 2);
  }

  // GEN-006 路径线随叙事生长
  function draw(tl, path, t, duration, ease) {
    const len = path.getTotalLength();
    path.style.strokeDasharray = len + " " + len;
    tl.fromTo(path, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: duration, ease: ease || "none" }, t);
  }

  // 物件入场：从画外沿给定方向滑入（底部静物带用 "up"）
  function enter(tl, el, t, from, duration) {
    const start = { up: { y: 420 }, down: { y: -420 }, right: { x: 520 }, left: { x: -520 } }[from || "up"];
    hide(tl, el, 0);
    show(tl, el, t);
    tl.fromTo(el, start, { x: 0, y: 0, duration: duration || D.swap, ease: E.enter }, t);
  }

  window.KIT = { K, T, D, E, W, H, LEAD, sec, cue, shot, defs, show, hide, reveal, whip, cardIn, draw, enter };
})();
