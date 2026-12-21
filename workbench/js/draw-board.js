/** 只依赖当前帧，实时播放器与离线 MP4 共用。 */
export function drawBoard(canvas, shot, frame, fps) {
  const g = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  const unit = Math.min(w, h) / 432;
  const W = w / unit, H = h / unit;
  const wide = W > H * 1.2, tall = H > W * 1.45;
  const t = Math.max(0, (frame - shot.startFrame) / fps);
  const f = Math.max(0, Math.min(1, (frame - shot.startFrame) / Math.max(1, shot.endFrameExclusive - shot.startFrame)));
  const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
  const enter = ease(t / 0.52);
  const gold = "#edb577", teal = "#79c6bd", ink = "#f4f1e9", haze = "#9eafbd";
  const color = shot.intensity === "high" || shot.index % 2 ? gold : teal;
  const font = (size, weight = 450) => { g.font = `${weight} ${size}px "PingFang SC","Noto Sans CJK SC",sans-serif`; };
  const label = (s, x, y, c, align = "left", maxWidth = W) => {
    g.fillStyle = c; g.textAlign = align; g.fillText(String(s), x, y, maxWidth);
  };
  const line = (x, y, a, b, color, thickness = 1) => {
    g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.strokeStyle = color; g.lineWidth = thickness; g.stroke();
  };
  const wrap = (text, width, max) => {
    let rows = [""];
    for (const ch of String(text)) {
      if (g.measureText(rows.at(-1) + ch).width > width) {
        if (rows.length === max) { rows[max - 1] = rows.at(-1).slice(0, -1) + "…"; break; }
        rows.push("");
      }
      rows[rows.length - 1] += ch;
    }
    return rows;
  };
  g.setTransform(unit, 0, 0, unit, 0, 0);
  const cx = wide ? W * 0.72 : W / 2, cy = wide ? H * 0.46 : H * 0.465;
  const bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.8);
  bg.addColorStop(0, "#1c3544"); bg.addColorStop(0.67, "#101c29"); bg.addColorStop(1, "#0a121e");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let x = 24; x < W; x += 24) for (let y = 48; y < H - 64; y += 24) {
    g.fillStyle = "#adc8da22"; g.fillRect(x, y, 1.15, 1.15);
  }
  font(13, 600);
  label("分镜预演    /    " + String(shot.index).padStart(2, "0"), 26, 32, color);
  label((frame / fps).toFixed(2) + " s", W - 26, 32, haze, "right");
  line(26, 46, W - 26, 46, "#c7d7df38");
  const title = String(shot.title).split(" · ");
  const heading = title.pop();
  const x = wide ? 36 : W / 2, align = wide ? "left" : "center";
  const top = wide ? 128 : tall ? 125 : 79;
  font(14, 500);
  if (title.length) label(title.join(" · "), x, top - (tall ? 46 : 24), color, align, W * .45);
  font(tall || wide ? 32 : 22, 650);
  const rows = wrap(heading, wide ? W * 0.42 : W - 55, tall || wide ? 3 : 2);
  rows.forEach((s, i) => label(s, x, top + i * (tall || wide ? 42 : 29) + 10 * (1 - enter), ink, align));
  const beats = shot.cues || [];
  const cue = beats.filter((b) => b.frame <= frame).at(-1);
  const beat = cue ? ease((frame - cue.frame) / fps / .32) : enter;
  const r = tall ? 122 : wide ? 109 : 62;
  if (!shot.gap) {
    g.save(); g.translate(cx, cy);
    const ring = (rad, progress, c, stroke) => {
      g.beginPath(); g.arc(0, 0, rad, -Math.PI / 2, (2 * progress - .5) * Math.PI);
      g.strokeStyle = c; g.lineWidth = stroke; g.stroke();
    };
    for (let j = 0; j < 48; j++) {
      g.rotate(Math.PI / 24);
      line(0, -r, 0, -r - (j % 6 ? 3 : 9), "#abcbd675", j % 6 ? 1 : 1.5);
    }
    ring(r * .92, 1, "#a5c5db25", 2);
    ring(r * .92, f, color, 3);
    ring(r * (.65 + beat * .15), 1, color + "42", 1);
    const mark = (String(cue?.anchorText || "").length > 1 ? cue.anchorText : "") || heading.match(/[0-9]+([.,][0-9]+)?[%万亿]?/)?.[0];
    if (mark) {
      font(Math.min(66, r * .65) * (.8 + .2 * beat), 700);
      label(mark, 0, r * .21, ink, "center", r * 1.32);
    } else {
      // 摆位示意图：轮廓在每个动作点收拢，避免用占位图暗示成片已完成。
      const phase = (shot.index - 1) % 3;
      for (let j = 0; j < 3; j++) {
        g.save();
        const n = j - 1;
        if (phase === 0) { g.rotate(n * (.21 + (1 - beat) * .28)); g.translate(n * r * .2, 0); }
        if (phase === 1) g.translate(n * r * .37, r * .17 * (1 - beat) * j);
        if (phase === 2) g.rotate(j * 2 * Math.PI / 3 + (1 - beat) * .7);
        g.strokeStyle = j === 2 ? color : "#c5d6dcad";
        g.lineWidth = 1.8;
        if (phase === 2) {
          g.beginPath(); g.arc(0, -r * .31, r * .33, 0, 2 * Math.PI); g.stroke();
        } else {
          const dx = phase ? .22 : .54, dy = phase ? (.36 + j * .25) * enter : .83;
          g.fillStyle = phase ? color + "56" : "#1b3341";
          g.fillRect(-r * dx / 2, r * (.4 - dy), r * dx, r * dy);
          g.strokeRect(-r * dx / 2, r * (.4 - dy), r * dx, r * dy);
          if (!phase) for (const v of [-.23, -.11, .01]) line(-r*.16, r*v, r*.16, r*v, color);
        }
        g.restore();
      }
    }
    g.restore();
  }
  const action = shot.intent || (cue?.label ? "动作落点 · " + cue.label : "");
  font(14, 500);
  if (action) label(action, cx, cy + r + 34, color, "center", wide ? W * .44 : W - 54);
  const spoken = shot.lines.find((l) => frame >= l.startFrame && frame < l.endFrameExclusive);
  if (spoken && spoken.text !== heading) {
    font(tall ? 21 : 17, 550);
    const words = wrap(spoken.text, W - 64, tall ? 4 : 2);
    words.forEach((s, i) => label(s, W / 2, H - 78 - (words.length - 1 - i) * (tall ? 29 : 24), ink, "center"));
  }
  const track = W - 52;
  line(26, H - 45, W - 26, H - 45, "#496372", 2);
  line(26, H - 45, 26 + track * f, H - 45, color, 3);
  for (const b of beats) {
    const xpos = 26 + track * (b.frame - shot.startFrame) / (shot.endFrameExclusive - shot.startFrame);
    line(xpos, H - 50, xpos, H - 40, b.frame <= frame ? color : ink, 2);
  }
  font(12, 500);
  label(beats.length ? `${beats.length} 个动作点` : "节奏示意", 26, H - 19, haze);
  label(((shot.endFrameExclusive - shot.startFrame) / fps).toFixed(2) + " s", W - 26, H - 19, haze, "right");
}
