/* N330 元胞自动机：纯 Canvas 2D 确定性同步双缓冲演化样片。
 * 零非确定性随机、零系统时钟依赖、零外部地址；任意 seek(t) 均可精确复现同一代状态。 */
AVSLook.sample("N330", {
  duration: 5.0,
  create({ root, w, h, params }) {
    const p = {
      density: Math.max(24, Math.min(64, Math.round(params?.density ?? 44))),
      speed: Math.max(2, Math.min(12, Math.round(params?.speed ?? 6))),
      rule: params?.rule === "highlife" ? "highlife" : "conway",
      palette: ["cyan", "amber", "ink"].includes(params?.palette) ? params.palette : "cyan",
      seed: Math.max(1, Math.min(99, Math.round(params?.seed ?? 7))),
    };

    const PALETTES = {
      cyan: {
        bg: "#09131c",
        grid: "rgba(110, 178, 214, 0.08)",
        frame: "rgba(110, 178, 214, 0.22)",
        born: "#8cf5ff",
        mid: "#23b8d9",
        old: "#16628c",
        trail: "rgba(35, 138, 179, 0.28)",
        hud: "rgba(214, 244, 255, 0.78)",
      },
      amber: {
        bg: "#131110",
        grid: "rgba(235, 178, 102, 0.08)",
        frame: "rgba(235, 178, 102, 0.22)",
        born: "#ffe29a",
        mid: "#f09436",
        old: "#8c4223",
        trail: "rgba(214, 114, 48, 0.26)",
        hud: "rgba(255, 236, 200, 0.78)",
      },
      ink: {
        bg: "#f3efe6",
        grid: "rgba(28, 36, 42, 0.09)",
        frame: "rgba(28, 36, 42, 0.28)",
        born: "#e05a2b",
        mid: "#1b3648",
        old: "#4e6c7c",
        trail: "rgba(78, 108, 124, 0.20)",
        hud: "rgba(27, 42, 54, 0.76)",
      },
    };
    const pal = PALETTES[p.palette];

    // 确定性伪随机生成器（Mulberry32）
    const makeRng = (seedVal) => {
      let s = (seedVal * 0x9e3779b9) >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    const margin = Math.max(18, Math.round(Math.min(w, h) * 0.06));
    const hudH = Math.max(24, Math.round(Math.min(w, h) * 0.065));
    const innerW = w - margin * 2;
    const innerH = h - margin * 2 - hudH;

    // 让方格始终保持正方形并居中排布
    const cols = p.density;
    const cell = Math.max(6, Math.floor(Math.min(innerW / cols, innerH / Math.max(16, Math.round((cols * innerH) / innerW)))));
    const drawCols = Math.max(16, Math.floor(innerW / cell));
    const drawRows = Math.max(16, Math.floor(innerH / cell));
    const gridW = drawCols * cell;
    const gridH = drawRows * cell;
    const ox = Math.floor((w - gridW) / 2);
    const oy = Math.floor(margin + (innerH - gridH) / 2);

    const N = drawCols * drawRows;
    const maxSteps = Math.ceil(5.0 * p.speed) + 2;

    const stamp = (grid, cx, cy, pattern, flipX = false, flipY = false) => {
      for (const [dx, dy] of pattern) {
        const px = cx + (flipX ? -dx : dx);
        const py = cy + (flipY ? -dy : dy);
        const x = ((px % drawCols) + drawCols) % drawCols;
        const y = ((py % drawRows) + drawRows) % drawRows;
        grid[y * drawCols + x] = 1;
      }
    };

    // 构造第 0 代：中心经典 R-五格骨牌 + 对角滑翔机 + 确定性对称种子点
    const buildGen0 = () => {
      const g = new Uint8Array(N);
      const midX = Math.floor(drawCols / 2);
      const midY = Math.floor(drawRows / 2);

      // R-pentomino（高涌现持续时间长）
      const rPent = [[0, -1], [1, -1], [-1, 0], [0, 0], [0, 1]];
      stamp(g, midX, midY, rPent);

      // 四角滑翔机朝中心滑行
      const glider = [[0, -1], [1, 0], [-1, 1], [0, 1], [1, 1]];
      const gxOff = Math.max(4, Math.floor(drawCols * 0.24));
      const gyOff = Math.max(4, Math.floor(drawRows * 0.24));
      stamp(g, midX - gxOff, midY - gyOff, glider, false, false);
      stamp(g, midX + gxOff, midY - gyOff, glider, true, false);
      stamp(g, midX - gxOff, midY + gyOff, glider, false, true);
      stamp(g, midX + gxOff, midY + gyOff, glider, true, true);

      // 脉冲对称组（Blinker + Beacon），保证外围区域有稳定呼吸节拍
      const blinker = [[-1, 0], [0, 0], [1, 0]];
      const pulsarSeed = [[-1, -1], [0, -1], [-1, 0], [2, 1], [1, 2], [2, 2]];
      if (drawCols >= 28 && drawRows >= 18) {
        stamp(g, midX - Math.floor(drawCols * 0.36), midY, blinker);
        stamp(g, midX + Math.floor(drawCols * 0.36), midY, blinker);
        stamp(g, midX - Math.floor(drawCols * 0.30), midY - Math.floor(drawRows * 0.28), pulsarSeed);
        stamp(g, midX + Math.floor(drawCols * 0.30), midY + Math.floor(drawRows * 0.28), pulsarSeed, true, true);
      }

      // 确定性对称稀疏扰动，随 seed 变化产生明显不同演化分支
      const rng = makeRng(p.seed + (p.rule === "highlife" ? 131 : 0));
      const clusters = Math.max(4, Math.floor((drawCols * drawRows) / 170));
      for (let i = 0; i < clusters; i++) {
        const dx = 3 + Math.floor(rng() * Math.max(2, Math.floor(drawCols * 0.38)));
        const dy = 2 + Math.floor(rng() * Math.max(2, Math.floor(drawRows * 0.36)));
        g[((midY + dy) % drawRows) * drawCols + ((midX + dx) % drawCols)] = 1;
        g[((midY - dy + drawRows) % drawRows) * drawCols + ((midX - dx + drawCols) % drawCols)] = 1;
        if (rng() > 0.35) {
          g[((midY + dy) % drawRows) * drawCols + ((midX + dx + 1) % drawCols)] = 1;
          g[((midY - dy + drawRows) % drawRows) * drawCols + ((midX - dx - 1 + drawCols) % drawCols)] = 1;
        }
        if (rng() > 0.55) {
          g[((midY + dy + 1) % drawRows) * drawCols + ((midX + dx) % drawCols)] = 1;
          g[((midY - dy - 1 + drawRows) % drawRows) * drawCols + ((midX - dx + drawCols) % drawCols)] = 1;
        }
      }
      return g;
    };

    // 预计算全部演化代（仅数千格，初始化 < 2ms，seek(t) 为 O(N) 纯绘制）
    const states = [];
    const ages = [];
    const ghosts = [];

    const g0 = buildGen0();
    const a0 = new Uint8Array(N);
    const gh0 = new Uint8Array(N);
    for (let i = 0; i < N; i++) a0[i] = g0[i] ? 1 : 0;
    states.push(g0);
    ages.push(a0);
    ghosts.push(gh0);

    const birthHighLife = p.rule === "highlife";
    for (let s = 1; s <= maxSteps; s++) {
      const prev = states[s - 1];
      const prevAge = ages[s - 1];
      const prevGhost = ghosts[s - 1];
      const next = new Uint8Array(N);
      const nextAge = new Uint8Array(N);
      const nextGhost = new Uint8Array(N);

      for (let y = 0; y < drawRows; y++) {
        const yU = ((y - 1 + drawRows) % drawRows) * drawCols;
        const yM = y * drawCols;
        const yD = ((y + 1) % drawRows) * drawCols;
        for (let x = 0; x < drawCols; x++) {
          const xL = (x - 1 + drawCols) % drawCols;
          const xR = (x + 1) % drawCols;
          const n =
            prev[yU + xL] + prev[yU + x] + prev[yU + xR] +
            prev[yM + xL] + prev[yM + xR] +
            prev[yD + xL] + prev[yD + x] + prev[yD + xR];
          const idx = yM + x;
          const alive = prev[idx] === 1;
          const nextAlive = alive
            ? (n === 2 || n === 3)
            : (n === 3 || (birthHighLife && n === 6));
          if (nextAlive) {
            next[idx] = 1;
            nextAge[idx] = alive ? Math.min(20, prevAge[idx] + 1) : 1;
            nextGhost[idx] = 0;
          } else {
            next[idx] = 0;
            nextAge[idx] = 0;
            nextGhost[idx] = alive ? 3 : (prevGhost[idx] > 0 ? prevGhost[idx] - 1 : 0);
          }
        }
      }
      states.push(next);
      ages.push(nextAge);
      ghosts.push(nextGhost);
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const drawRoundRect = (x, y, size, rad) => {
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, size, size, rad);
      } else {
        ctx.rect(x, y, size, size);
      }
      ctx.fill();
    };

    const fontSize = Math.max(11, Math.round(Math.min(w, h) * 0.025));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(5.0, rawT));
        const pos = t * p.speed + 1e-4;
        const step = Math.min(maxSteps, Math.floor(pos));
        const frac = Math.max(0, pos - step);
        // 柔和代间缩放/亮度过渡曲线
        const ease = 1 - Math.pow(1 - Math.min(1, frac / 0.42), 3);

        const st = states[step];
        const ag = ages[step];
        const gh = ghosts[step];

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 细网格底线
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= drawCols; x++) {
          const px = ox + x * cell + 0.5;
          ctx.moveTo(px, oy);
          ctx.lineTo(px, oy + gridH);
        }
        for (let y = 0; y <= drawRows; y++) {
          const py = oy + y * cell + 0.5;
          ctx.moveTo(ox, py);
          ctx.lineTo(ox + gridW, py);
        }
        ctx.stroke();

        // 外框
        ctx.strokeStyle = pal.frame;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox + 0.5, oy + 0.5, gridW - 1, gridH - 1);

        const gap = Math.max(1, Math.floor(cell * 0.14));
        const baseSz = cell - gap * 2;
        const rad = Math.max(1.5, baseSz * 0.22);

        let aliveCount = 0;
        for (let y = 0; y < drawRows; y++) {
          const rowOff = y * drawCols;
          const cy = oy + y * cell + cell / 2;
          for (let x = 0; x < drawCols; x++) {
            const idx = rowOff + x;
            const cx = ox + x * cell + cell / 2;
            if (st[idx]) {
              aliveCount++;
              const age = ag[idx];
              const isNew = age === 1 && step > 0;
              const scale = isNew ? (0.45 + 0.55 * ease) : 1.0;
              const sz = baseSz * scale;
              ctx.fillStyle = age === 1 ? pal.born : age <= 4 ? pal.mid : pal.old;
              drawRoundRect(cx - sz / 2, cy - sz / 2, sz, rad * scale);
            } else if (gh[idx] > 0) {
              const alpha = (gh[idx] / 3) * (1 - ease * 0.35);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = pal.trail;
              const sz = baseSz * 0.72;
              drawRoundRect(cx - sz / 2, cy - sz / 2, sz, rad * 0.72);
              ctx.restore();
            }
          }
        }

        // 底部极简 HUD（规则 / 代数 / 存活格数 / 种子）
        const hudY = oy + gridH + Math.round(hudH * 0.62);
        const ruleTag = p.rule === "highlife" ? "B36/S23" : "B3/S23";
        ctx.font = `400 ${fontSize}px "Noto Sans SC", monospace, sans-serif`;
        ctx.fillStyle = pal.hud;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(`规则 ${ruleTag}  ·  第 ${String(step).padStart(2, "0")} 代  ·  存活 ${aliveCount}`, ox, hudY);
        ctx.textAlign = "right";
        ctx.fillText(`${drawCols}×${drawRows}  ·  种子 #${p.seed}`, ox + gridW, hudY);
      },
      facts: () => ({
        cols: drawCols,
        rows: drawRows,
        rule: p.rule,
        seed: p.seed,
        deterministic: true,
      }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
