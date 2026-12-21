/* 集锦动画库。源自《同一笔账，30 种风格》第二版。无外部依赖，固定进度可重复绘制。 */
globalThis.createStylePlate = function createStylePlate(canvas, n, palette) {
  if (!Number.isInteger(n) || n < 1 || n > 30) throw new RangeError('风格编号应为 1–30');
  const c = canvas.getContext('2d');
  let seed = 7,
    pixelKey = null;
  const pixels = page(144, 58);
  const tau = 2 * Math.PI,
    cos = Math.cos,
    sin = Math.sin,
    clamp = x => Math.min(1, Math.max(0, x)),
    ease = x => 1 - (1 - clamp(x)) ** 4;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const num = i => String(i).padStart(2, '0');
  const sans = '"Noto Sans SC",sans-serif',
    mono = 'Menlo,monospace',
    bold = '"Arial Black","Helvetica Neue",sans-serif',
    ser = 'Georgia,serif',
    did = 'Didot,"Bodoni 72",serif';
  function box(x, y, w, h, col, r = 0) {
    c.fillStyle = col;
    if (r) {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    } else c.fillRect(x, y, w, h);
  }
  function dot(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function arc(x, y, r, col, w = 2, a = 0, b = tau) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.stroke();
  }
  function line(x, y, u, v, col, w = 2) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function poly(a, col) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fill();
  }
  function layer(x, y, r, fn, s = 1, a = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    c.globalAlpha *= clamp(a);
    fn();
    c.restore();
  }
  function text(s, x, y, size, col, font = sans, w = 900, max = 980, al = 'center', outline = 0) {
    c.font = w + ' ' + size + 'px ' + font;
    c.textAlign = al;
    c.textBaseline = 'middle';
    c.fillStyle = col;
    if (outline) {
      c.strokeStyle = col;
      c.lineWidth = outline;
      c.strokeText(s, x, y, max);
    } else c.fillText(s, x, y, max);
  }
  function grad(x, y, u, v, ...colors) {
    let g = c.createLinearGradient(x, y, u, v);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  function glow(x, y, r, a, b) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  function shine(x, y, s, col, n = 4, k = .2, r = 0) {
    let p = [];
    for (let i = 0; i < n * 2; i++) {
      let a = i * tau / (2 * n) + r,
        l = s * (i % 2 ? k : 1);
      p.push(x + cos(a) * l, y + sin(a) * l);
    }
    poly(p, col);
  }
  function shadow(col, blur = 25, x = 0, y = 14) {
    c.shadowColor = col;
    c.shadowBlur = blur;
    c.shadowOffsetX = x;
    c.shadowOffsetY = y;
  }
  function clearShadow() {
    shadow('transparent', 0, 0, 0);
  }
  function page(w, h) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    return el;
  }
  const grain = page(384, 384);
  {
    const d = grain.getContext('2d'),
      a = d.createImageData(384, 384);
    for (let i = 0; i < a.data.length; i += 4) {
      a.data[i] = a.data[i + 1] = a.data[i + 2] = rand() * 255;
      a.data[i + 3] = 255;
    }
    d.putImageData(a, 0, 0);
  }
  function texture(alpha) {
    c.save();
    c.globalAlpha *= alpha;
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, 1080, 1920);
    c.restore();
  }
  function grid(s, col, w = 1) {
    for (let i = 0; i < 2000; i += s) {
      line(0, i, 1080, i, col, w);
      if (i < 1080) line(i, 0, i, 1920, col, w);
    }
  }
  function sheet(x, y, w, h, col, depth = 14) {
    let p = [x, y, x + w, y];
    for (let i = 0; i <= w; i += 8) p.push(x + w - i, y + h - rand() * depth);
    p.push(x, y + h);
    poly(p, col);
  }
  function birds(x, y) {
    for (let i = 0; i < 5; i++) {
      layer(x + i * 32, y + sin(i * 1.7) * 25, -.25, () => {
        line(-13, -6, 0, 2, '#1c2a28', 2);
        line(0, 2, 12, -8, '#1c2a28', 2);
      }, .65 + rand() * .75);
    }
  }
  function wave(x, y, r, h, col, w = 3) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    for (let i = 0; i < r; i += 3) c.lineTo(x + i, y + h * sin(i * .06));
    c.stroke();
  }
  function ticks(x, y, r, n, angle, col) {
    for (let i = 0; i < n; i++) layer(x, y, i * tau / n + angle, () => line(0, -r, 0, -r + (i % 5 ? 15 : 36), col, i % 5 ? 2 : 4));
  }
  function coin(x, y, r, col, ink, angle) {
    layer(x, y, angle, () => {
      dot(0, 11, r, ink);
      dot(0, 0, r, ink);
      dot(0, 0, r - 6, col);
      arc(0, 0, r - 17, ink, 4);
      text('✦', 0, 6, r * 1.27, ink, bold);
    }, 1);
  }
  function poster(n, u, data) {
    const value = String(data.value ?? ''),
      chars = Array.from(value);
    const glyphs = chars.length <= 4 ? chars : value.match(/.{1,2}/gu) || [];
    const ratio = data.ratio;
    if (ratio != null && (!Number.isFinite(ratio) || ratio < 0 || ratio > 1)) throw new RangeError('ratio 应在 0 到 1 之间');
    const badge = data.badge ?? '✦',
      tag = data.tag ?? '';
    const {
      ground: bg,
      ink,
      accent
    } = palette;
    seed = 320 + n;
    let t = u * 2,
      q = u * tau;
    const pop = ease(t / .4),
      kick = 1 - pop,
      drift = sin(q) * 13;
    function meter(x, y, r, width) {
      const a = -tau / 4;
      arc(x, y, r, ink + '38', width);
      if (ratio != null) arc(x, y, r, accent, width, a, a + tau * ratio * ease(t / .75));else for (let j = 0; j < 12; j++) arc(x, y, r, accent, width, a + j * tau / 12, a + (j + .8) * tau / 12);
    }
    // 汉字比原来的三位数字更占字面。窄字带、印章与圆环内分别留出呼吸空间。
    const wide = /[^\x00-\x7f]/.test(value);
    const limit = wide ? ({1: 323, 4: 391, 6: 310, 7: 318, 10: 341, 19: 185, 21: 152, 29: 268, 30: 250}[n] || 357) : Infinity;
    const big = (s = 370, col = ink, f = bold, y = 738, x = 530, w = 856, weight = 900, stroke = 0) =>
      text(value, x, y, Math.min(s, limit, w * (wide ? 1.1 : 1.55) / Math.max(1, chars.length)), col, f, weight, w, 'center', stroke);
    box(0, 0, 1080, 1920, bg);
    switch (n) {
      case 1:
        for (let j = 0; j < 4; j++) line(82 + j * 301, 333, 82 + j * 301, 1103, '#15111135');
        layer(535, 713, -.22 + kick * .12, () => {
          box(-680, -202, 1360, 404, ink);
          big(442, bg, bold, 26, 0, 885);
        }, 1 + .045 * u);
        dot(195, 434, 83, ink);
        shine(195, 434, 70, bg, 8, .31, q / 8);
        text(tag, 916, 994, 33, ink, mono, 600, 220, 'right');
        break;
      case 2:
        dot(545, 733, 337 + drift, glow(630, 565, 565, '#fffefa', '#d8cbb6'));
        arc(540, 739, 381, accent, 1);
        line(540, 315, 540, 1106, '#71492c40');
        dot(540 + 381 * cos(q * .26 - 1.95), 739 + 381 * sin(q * .26 - 1.95), 13, accent);
        big(410, ink, did, 775 + kick * 60, 541, 785, 400);
        break;
      case 3:
        dot(369 + kick * 300, 620, 273, '#ca3122');
        box(523, 388, 367, 643, '#184b93');
        poly([94, 1028, 510, 390, 931, 1028], '#f2b922');
        for (let j = 0; j < 8; j++) arc(754, 549, 216 - j * 18, '#111', 6, 3.14 + u, 6.28 + u);
        layer(530, 756, kick * .23, () => big(378, ink, 'Futura,sans-serif', 28, 0, 886));
        break;
      case 4:
        for (let i = 0; i < 16; i++) layer(542, 723, tau * i / 16 + u * .29, () => {
          c.beginPath();
          c.ellipse(0, -255, 52, 177 + drift, 0, 0, tau);
          c.fillStyle = grad(0, -415, 0, -135, '#5365EC', '#142785');
          c.fill();
          c.strokeStyle = '#8a97ff';
          c.lineWidth = 2;
          c.stroke();
        });
        text('N°', 200, 474, 102, accent, did, 400);
        big(515, ink, did, 750 + kick * 84, 535, 880, 700);
        text('É D I T I O N', 751, 1018, 25, ink, ser, 400);
        break;
      case 5:
        for (let j = -1; j <= 1; j++) layer(538 + (j ? sin(q * .7) * j * 175 : 0), 712 + j * 265, -.096, () => {
          c.scale(1, 1.25);
          big(300, ink, bold, 10, 0, 875, 900, j ? 4 : 0);
        });
        layer(917, 458, q * .1, () => {
          dot(0, 0, 72, '#a38af7');
          text('✦', 0, 3, 80, bg, bold);
        });
        break;
      case 6:
        for (let i = 0; i < 25; i++) {
          let x = rand() * 1040,
            y = 365 + rand() * 706;
          layer(x, y, rand() * 5 + u * .4, () => {
            let col = ['#f94331', '#ffcb11', '#3662ce', ink][i % 4];
            if (i % 3 == 0) wave(-65, 0, 130, 18, col, 10);else if (i % 3 == 1) arc(0, 0, 31, col, 13);else poly([-33, -25, 33, -25, 30, 36], col);
          });
        }
        layer(540, 748, -.09 + .1 * kick, () => {
          box(-432, -196, 914, 438, ink);
          box(-451, -222, 900, 438, '#fff6da');
          big(401, '#6349ff', bold, 49, 15);
          big(401, ink, bold, 26, 0);
        });
        for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) dot(634 + i * 26, 394 + j * 24, 5, ink);
        break;
      case 7:
        for (let j = 0; j < 2; j++) line(80, 344 + j * 10, 994, 344 + j * 10, ink, 4);
        text(tag || 'THE DAILY', 539, 444, 118, ink, 'Times New Roman,serif', 800, 906);
        for (let j = 0; j < 12; j++) for (let k = 0; k < 3; k++) box(82 + k * 309, 522 + j * 48, 238 + 60 * rand(), 7, '#5d594b65');
        layer(540, 775, -.06, () => {
          box(-358, -228, 716, 435, bg);
          big(426, ink, ser, 14, 0, 715);
        });
        c.save();
        c.translate(535, 766);
        c.rotate(-.16);
        c.scale(1, .53);
        arc(0, 0, 402, accent, 11, -1.3, -1.3 + tau * ease(t / .76));
        c.restore();
        break;
      case 8:
        for (let i = 0; i < 4; i++) layer(400, 520 + i * 160, [.16, -.32, .11, -.18][i], () => sheet(-864, -95, 1620, 213, ['#adddde', '#1c152a', '#ee5232', '#dad2c0'][i], 28));
        for (let j = 0; j < glyphs.length; j++) layer(540 + (j - (glyphs.length - 1) / 2) * Math.min(272, 855 / glyphs.length), 732 + sin(j * 4) * 63 + 220 * (1 - ease((t - j * .07) / .5)), [-.17, .08, -.09, .12][j], () => {
          shadow('#0b102399');
          sheet(-144, -196, 294, 392, ['#fff6d7', '#f8ca21', '#e5e8ef'][j % 3], 12);
          clearShadow();
          text(glyphs[j], 0, 15, glyphs[j].length === 2 ? 126 : 235, '#202021', [bold, ser, mono][j % 3], 900, 240);
        }, Math.min(1, 3 / glyphs.length));
        shine(838, 443, 99, '#ffec63', 14, .65, q * .2);
        break;
      case 9:
        grid(51, '#53869e38');
        line(63, 0, 63, 1920, '#c4827066', 3);
        layer(547, 729, -.11, () => {
          shadow('#55432a55');
          sheet(-380, -273, 760, 580, '#fffdf1');
          clearShadow();
          box(-151, -311, 310, 87, '#e3be69b0');
          box(-349, -39, 698 * ease(t / .62), 148, '#fcdf65');
          big(365, ink, 'Marker Felt,cursive', 32, 0, 695, 700);
          wave(-283, 192, 581, 6, accent, 9);
        });
        shine(890, 846, 90, accent, 5, .46, .6);
        shine(197, 555, 70, '#ff9655', 5, .5, .2);
        break;
      case 10:
        dot(762, 522 - kick * 91, 131, '#c73929');
        for (let j = 0; j < 5; j++) {
          let p = [0, 1110];
          for (let x = 0; x <= 1080; x += 4) {
            let v = x + j * 128 + u * (j + 1) * 14;
            p.push(x, 597 + j * 119 - 104 * sin(v * .008) - 52 * cos(v * .017) - rand() * 14);
          }
          p.push(1080, 1133);
          poly(p, grad(0, 423 + j * 119, 0, 1105, 'rgba(23,52,50,' + (.17 + j * .165) + ')', '#eee8d900'));
        }
        birds(142 + u * 106, 494);
        big(435, ink, 'Baskerville,serif', 739, 514, 773, 600);
        box(889, 822, 54, 112, accent);
        text(badge, 916, 878, 35, bg, sans, 700, 49);
        break;
      case 11:
        for (let j = 0; j < 4; j++) {
          layer(540, 740, u * .14 * (j % 2 ? -1 : 1) + j * .04, () => {
            shadow('#45000497', 22, -6, 10);
            shine(0, 0, 417 - 54 * j, ['#e4382a', '#f9c78a', '#ae0b14', '#fcdd9d'][j], 28, .87);
            clearShadow();
          });
        }
        for (let j = 0; j < 24; j++) layer(540, 740, j * tau / 24 - u * .16, () => {
          dot(0, -324, 17, bg);
          poly([-12, -300, 0, -264, 12, -300], bg);
        });
        dot(540, 740, 267, bg);
        big(281, ink, ser, 763, 540, 558);
        break;
      case 12:
        dot(562, 654 + kick * 145, 289, '#d34a35');
        poly([0, 1001, 536, 422, 1080, 1012], '#2b5881');
        poly([382, 584, 536, 422, 682, 581, 585, 542, 567, 595, 518, 527, 427, 612, 436, 567], '#f5e7c8');
        for (let j = 0; j < 4; j++) for (let k = -1; k < 7; k++) {
          let x = 207 * k + j % 2 * 90 + u * (j + 1) * 14,
            y = 923 + j * 69 + sin(k * .85 + u) * 47;
          dot(x, y, 129, ink);
          for (let h = 0; h < 6; h++) arc(x, y, 121 - 15 * h, '#a3c2c6', 4, Math.PI, tau);
        }
        big(408, ink, ser, 757, 539, 820, 900, 20);
        big(408, '#fff4d6', ser, 757, 539, 820);
        break;
      case 13:
        for (let y = 346; y < 1110; y += 20) for (let x = 0; x < 1090; x += 20) dot(x, y, 4 + sin(x / 115) * 2, '#ed492f');
        layer(521, 727, -.13 + kick * .23, () => {
          c.scale(1.03, .74);
          shine(0, 0, 541, ink, 14, .68);
          shine(0, 0, 503, '#f2384f', 14, .65);
          big(417, ink, bold, 44, 6, 767, 900, 26);
          big(417, ink, bold, 16, 0, 766, 900, 19);
          big(417, 'white', bold, 16, 0, 766);
        }, 1 - .21 * kick);
        break;
      case 14:
        for (let i = 0; i < 140; i++) {
          let y = rand() * 1920;
          line(0, y, 1080, y + rand() * 32, '#ddddc508', rand() * 5);
        }
        layer(540, 722, -.06, () => {
          big(384, ink, 'Chalkboard SE,Marker Felt', 15, 0, 784, 700);
          c.scale(1, .67);
          arc(0, 0, 429, accent, 5, 3.35, 3.35 + tau * 1.08 * ease(t / .92));
          arc(4, 10, 425, accent, 3, 3.25, 3.25 + tau * ease(t / .99));
        });
        for (let i = 0; i < 5; i++) {
          let x = 328 + i * 84;
          layer(x, 1047, -.16, () => {
            let a = i < 4 ? ink : accent;
            for (let k = 0; k < 9; k++) line(-7 + rand() * 13, -22, rand() * 8 - 5, 20, a, 1.7);
            line(-21, 32, 25, 32, a, 3);
          }, ease((t - .48 - i * .11) / .21));
        }
        text(tag, 532, 411, 55, accent, sans, 700, 550);
        for (let i = 0; i < 3; i++) shine(132 + i * 70, 1009 - i % 2 * 71, 29, ink, 4, .17);
        break;
      case 15:
        dot(531, 680, 357, '#ff8868');
        for (let i = 0; i < 9; i++) {
          let a = i * tau / 9 + u * .5;
          dot(529 + cos(a) * 296, 729 + sin(a) * 245, 89, '#ff8868');
        }
        coin(248, 528 + drift, 111, '#fedb45', ink, -.28 + u * .26);
        coin(851, 909 - drift, 95, '#ffce2d', ink, .26 - u * .35);
        layer(530, 740, .035, () => {
          big(322, ink, 'Arial Rounded MT Bold,sans-serif', 23, 0, 739, 900, 22);
          big(322, '#fffcde', 'Arial Rounded MT Bold,sans-serif', 5, 0, 735);
        });
        for (let x of [488, 548]) {
          dot(x, 448, 13, ink);
          dot(x + 4, 444, 3, '#fff');
        }
        arc(518, 470, 31, ink, 7, .2, 2.94);
        for (let j of [-1, 1]) {
          let a = j * drift;
          layer(526 + j * 105, 976, -j * .13 + a * .014, () => {
            box(-13, -28, 27, 103, ink, 10);
            box(j === -1 ? -73 : -14, 55, 87, 31, ink, 14);
          });
        }
        for (let i = 0; i < 3; i++) shine(766 + i * 45, 443 - sin(i) * 58, 25 + i * 4, ink, 4, .15, .1 + u * .2);
        break;
      case 16:
        box(0, 349, 1080, 775, grad(0, 349, 0, 1125, '#353aa0', '#b981ee'));
        for (let i = 0; i < 30; i++) {
          let x = Math.floor(rand() * 80) * 14,
            y = Math.floor(rand() * 49) * 14 + 370;
          box(x, y, 9, 9, '#fffbcd');
        }
        for (let j = 0; j < 3; j++) {
          let x = 130 + j * 363 + Math.floor(u * 5) * 12;
          box(x, 498, 166, 23, '#f6d7ff');
          box(x + 26, 469, 105, 32, '#f6d7ff');
          box(x + 54, 445, 42, 33, '#f6d7ff');
        }
        for (let i = 0; i < 34; i++) {
          let h = Math.round(3 + sin(i * .31) * 1.7) * 27;
          box(i * 33, 1124 - h, 34, h, '#272551');
          box(i * 33, 1124 - h, 34, 22, '#5bd8b6');
        }
        // Rasterize actual Unicode glyphs at low resolution before nearest-neighbour enlargement.
        if (pixelKey !== value) {
          const pc = pixels.getContext('2d');
          pc.clearRect(0, 0, 144, 58);
          pc.font = '900 46px ' + sans;
          pc.textAlign = 'center';
          pc.textBaseline = 'middle';
          let g = pc.createLinearGradient(0, 18, 0, 41);
          g.addColorStop(0, '#fff8cd');
          g.addColorStop(1, '#ffb835');
          pc.fillStyle = g;
          pc.fillText(value, 72, 29, 136);
          pixelKey = value;
        }
        c.save();
        c.imageSmoothingEnabled = false;
        shadow('#171639', 0, 0, 14);
        c.drawImage(pixels, 108, 555 - 44 * sin(pop * Math.PI), 864, 348);
        c.restore();
        break;
      case 17:
        for (let j = 0; j < 5; j++) {
          let x = 209 + 163 * j,
            y = 919 + Math.abs(j - 2) * 48,
            h = (j === 4 ? 260 : 401) + drift * (j % 2 ? 1 : -1) - kick * 88;
          poly([x - 78, y, x, y + 43, x, y + 43 - h, x - 78, y - h], j === 4 ? '#d95230' : '#7666ec');
          poly([x + 78, y, x, y + 43, x, y + 43 - h, x + 78, y - h], j === 4 ? '#ff8750' : '#5542b6');
          poly([x - 78, y - h, x, y - h - 42, x + 78, y - h, x, y - h + 42], j === 4 ? '#ffb67a' : '#b0a7ff');
        }
        layer(523, 711, -.13, () => {
          big(374, ink, bold, 27, 8, 815, 900, 13);
          big(374, '#fffdfa', bold, 8, 0, 815);
        });
        break;
      case 18:
        for (let i = 0; i < 13; i++) {
          let x = rand() * 1090,
            y = rand() * 670 + 386 + sin(i + q) * 25,
            s = rand() * 72 + 18;
          dot(x, y, s, glow(x - s * .34, y - s * .43, s * 1.4, '#fff7d9', i % 2 ? '#f38c66' : '#c66ab5'));
        }
        layer(540, 750 + drift * 2, .04 - kick * .12, () => {
          shadow('#82235468', 40, 7, 45);
          big(403, '#9d2860', 'Arial Rounded MT Bold,sans-serif', 8, 0, 846, 900, 46);
          clearShadow();
          for (let i = 13; i >= 0; i--) {
            let f = i / 13;
            big(403, 'rgb(' + (252 - 67 * f) + ',' + (161 - 108 * f) + ',' + (198 - 94 * f) + ')', 'Arial Rounded MT Bold,sans-serif', -12 + i * 1.5, 0, 846, 900, i * 3);
          }
          big(403, grad(0, -164, 0, 137, '#fde9f3', '#ff8bbc', '#f9588c', '#ef719a'), 'Arial Rounded MT Bold,sans-serif', -11, 0, 846);
          for (let x of [-305, -70, 229]) {
            layer(x, -122, -.46, () => box(-32, -7, 62, 15, '#fffd', 7));
          }
        }, 1 - .2 * kick);
        break;
      case 19:
        meter(535, 734, 319 + kick * 45, 74);
        big(226, ink, bold, 745, 535, 463);
        text(tag, 535, 904, 36, ink, sans, 500, 350);
        break;
      case 20:
        grid(36, '#aadfff25');
        grid(180, '#ddeaff3a');
        for (let x of [105, 974]) {
          line(x, 421, x, 1042, accent);
          for (let y of [484, 980]) {
            line(55, y, 1022, y, accent);
            dot(x, y, 7, ink);
          }
        }
        for (let x of [502, 805]) {
          arc(x, 724, 166, accent, 1);
          line(x, 388, x, 1087, accent);
        }
        big(399, ink, bold, 760, 534, 842, 900, 6);
        let xp = 87 + 885 * ease(t / 1.4);
        line(xp, 415, xp, 1026, '#fff', 4);
        text(tag, 539, 430, 31, ink, mono, 400, 660);
        line(115, 1020, 965, 1020, accent, 4);
        for (let j = 0; j <= 20; j++) line(115 + j * 42.5, 1020, 115 + j * 42.5, 1020 + (j % 5 ? 20 : 44), accent, 3);
        if (ratio != null) box(115, 993, 850 * ratio * pop, 22, '#ffbd69');
        break;
      case 21:
        dot(540, 731, 571, glow(540, 731, 561, '#10405d', '#030e1a00'));
        ticks(540, 731, 362, 120, u, accent);
        for (let j = 0; j < 7; j++) {
          let a = j * 1.43 + q * (j % 2 ? -.25 : .19);
          arc(540, 731, 385 - j * 23, '#54e9fd', j % 3 ? 3 : 10, a, a + 1.22);
        }
        for (let j = 0; j < 4; j++) {
          let y = 594 + j * 92;
          line(72, y, 164, y, '#49b4d5', 3);
          line(916, y, 1008, y, '#49b4d5', 3);
        }
        shadow('#42ddff', 21, 0, 0);
        big(202, ink, mono, 733, 540, 374);
        clearShadow();
        meter(540, 731, 218, 13);
        text(tag, 540, 888, 35, ink, mono, 700, 245);
        break;
      case 22:
        for (let j = 0; j < 25; j++) {
          let x = j * 55 - 114 + u * 65,
            y = 436 + rand() * 518;
          box(x, y, 61, 1126 - y, '#21174a');
          for (let z = y; z < 1090; z += 22) if (rand() > .47) box(x + 9, z, 32, 5, rand() > .5 ? '#c73091' : '#3776ad');
        }
        layer(540, 742, -.12, () => {
          shadow('#f700c9', 33, 0, 0);
          box(-430, -186, 860, 374, '#140926', 32);
          big(385, '#ff208f', bold, 37, 9, 829, 900, 13);
          shadow('#04ffff', 17, 0, 0);
          big(385, accent, bold, 12, 0, 829, 900, 7);
          clearShadow();
          line(-415, -203, 415, -203, '#ff6dcb', 5);
          line(-415, 201, 415, 201, accent, 5);
        }, 1 - .09 * kick);
        break;
      case 23:
        for (let j = 0; j < 52; j++) {
          box(rand() * 1244 - 200, rand() * 714 + 371, rand() * 350, 1 + rand() * 6, j % 2 ? '#00feb366' : '#e53b6766');
        }
        let d = 7 + 17 * Math.sin(q * 1.5);
        for (let j = 0; j < 15; j++) {
          c.save();
          c.beginPath();
          c.rect(0, j * 32 + 495, 1080, 33);
          c.clip();
          let x = 533 + (j % 4 === 1 ? d : 0) + kick * rand() * 60;
          big(471, '#ff1358', bold, 761, x + 16, 887);
          big(471, accent, bold, 761, x - 18, 887);
          big(471, ink, bold, 761, x, 887);
          c.restore();
        }
        for (let j = 0; j < 175; j++) box(0, 378 + j * 4, 1080, 1, '#0006');
        break;
      case 24:
        box(0, 340, 1080, 788, grad(0, 340, 0, 1128, '#130e35', '#7531a7', '#ef559e', '#1b073c', '#130e35'));
        dot(542, 685, 296, grad(0, 398, 0, 936, '#ffe366', '#ff4d61', '#df32d6'));
        for (let j = 0; j < 14; j++) box(208, 615 + j * 22, 667, 3 + j * .87, '#441e78');
        for (let j = -12; j <= 12; j++) line(540 + j * 44, 900, 540 + j * 171, 1126, '#ad6aff', 2);
        for (let j = 0; j < 10; j++) line(0, 900 + ((j + u) % 10) ** 2 * 2.27, 1080, 900 + ((j + u) % 10) ** 2 * 2.27, '#ec55c7');
        layer(531, 736, -.09, () => {
          c.transform(1, 0, -.17, 1, 0, 0);
          big(418, '#311152', bold, 26, 0, 835, 900, 23);
          big(418, grad(0, -134, 0, 171, '#fff', '#74dbff', '#322071', '#f7efff', '#ff92ec'), bold, 12, 0, 835);
        });
        break;
      case 25:
        for (let j = 0; j < 4; j++) {
          let x = 265 + 550 * (j % 2) + sin(q * .67 + j) * 91,
            y = 568 + Math.floor(j / 2) * 316 + cos(j + q * .66) * 38;
          dot(x, y, 187, glow(x - 85, y - 105, 322, '#fff', ['#586bea', '#ff80bd', '#52dcca', '#7947df'][j]));
        }
        layer(527, 739 + drift, -.1 + .07 * u, () => {
          shadow('#17266d40', 44, 12, 36);
          box(-414, -260, 828, 520, '#ffffff90', 66);
          clearShadow();
          box(-410, -256, 820, 512, grad(-410, -256, 410, 256, '#ffffffc0', '#acbdff33', '#fff7'), 65);
          big(358, ink, 'Helvetica Neue,sans-serif', 19, 0, 753, 400);
          shine(358, -208, 69, '#fff');
        });
        break;
      case 26:
        for (let j = 0; j < 11; j++) layer(540, 724, u * .32 + j * .145, () => {
          c.strokeStyle = grad(-496, 0, 436, 0, '#302646', '#fff', '#665c85', '#8ed8fc');
          c.lineWidth = 6;
          c.beginPath();
          c.ellipse(0, 0, 480, 272, 0, 0, tau);
          c.stroke();
        });
        let steel = grad(0, 537 + drift, 65, 941 + drift, '#333246', '#fff', '#7a8ea8', '#171723', '#fff', '#b4cbeb', '#414566', '#fff');
        big(427, '#080910', bold, 774, 536, 878, 900, 26);
        big(427, steel, bold, 749, 526, 880, 900, 12);
        big(427, steel, bold, 742, 526, 880);
        shine(290, 576, 68 + drift, '#fff', 4, .1);
        shine(839, 881, 50, '#fff', 4, .09);
        break;
      case 27:
        layer(540, 736, -.18 + .28 * u, () => {
          const f = grad(-452 + drift * 8, -220, 421, 321, '#80fff9', '#f7b5e3', '#ecdffe', '#c6ee81', '#8addff', '#ecafff', '#ffedb0');
          box(-425, -278, 850, 556, f, 40);
          for (let i = 0; i < 75; i++) wave(-406, -236 + i * 6.4, 813, 16, '#ffffff87', 1.2);
          for (let i = 0; i < 7; i++) {
            dot(-425, -209 + i * 68, 16, bg);
            dot(425, -209 + i * 68, 16, bg);
          }
          big(393, '#22173b', bold, 22, 1, 739);
          text('✦    S P E C T R U M    ✦', 0, 218, 24, bg, mono);
          shine(356, -228, 61, 'white', 4, .15);
        });
        break;
      case 28:
        for (let j = 0; j < glyphs.length; j++) layer(540 + (j - (glyphs.length - 1) / 2) * Math.min(310, 920 / glyphs.length), 733 + 12 * sin(q - j * 1.4), 0, () => {
          let down = Math.max(0, cos(q - 2 * j)) ** 6;
          shadow('#9caec6', 38, 17, 22);
          box(-139, -200, 278, 400, bg, 76);
          shadow('#fff', 33, -19, -23);
          box(-139, -200, 278, 400, bg, 76);
          clearShadow();
          box(-127, -188, 254, 376, grad(-110, -101, 110, 166, down > .55 ? '#c2cfe2' : '#edf3fb', '#cdd8e7'), 65);
          text(glyphs[j], 0, 20, glyphs[j].length === 2 ? 120 : 217, down > .55 ? accent : ink, 'Arial Rounded MT Bold,sans-serif', 700, 237);
          dot(0, -137, 9, down > .55 ? '#2872fe' : '#9cabbf');
        }, Math.min(1, 3 / glyphs.length) * (1 - .05 * Math.max(0, cos(q - 2 * j)) ** 6));
        break;
      case 29:
        let gold = grad(0, 547, 80, 931, '#8e6327', '#ffeebc', '#b48245', '#ffe6a2');
        for (let i = -30; i <= 30; i++) line(538, 750, 538 + sin(i * .102) * 514, 750 - cos(i * .102) * 398, i % 3 ? '#604826' : gold, 2);
        for (let j = 0; j < 5; j++) {
          let r = 459 - j * 21;
          poly([540, 743 - r * .8, 540 + r, 743, 540, 743 + r * .8, 540 - r, 743], j % 2 ? gold : bg);
        }
        box(151, 581, 773, 331, bg);
        big(388, gold, did, 774 + kick * 45, 532, 788, 700);
        shine(540, 463, 51 + drift, gold, 4, .34);
        shine(540, 1018, 51, gold, 4, .34);
        break;
      case 30:
        dot(539, 740, 627, glow(539, 740, 623, '#455063', '#11182000'));
        ticks(540, 740, 417, 100, u * .07, accent);
        layer(526, 728, -.105 + .06 * u, () => {
          shadow('#0008', 36, 5, 25);
          sheet(-350, -309, 716, 632, grad(-330, -318, 350, 322, '#ac9d81', '#fff5dc', '#dfd1b5'), 14);
          clearShadow();
          for (let j = 0; j < 22; j++) dot(-350 + j * 34, -309, 8, bg);
          text(tag, 0, -218, 35, '#372a22', sans, 400, 530);
          line(-290, -172, 290, -172, '#776850');
          big(343, '#211d18', ser, 31, 0, 609);
          for (let j = 0; j < 77; j++) box(-273 + j * 5, 219, 1 + rand() * 3, 41, '#463b30');
          layer(234, 193, -.16, () => {
            arc(0, 0, 93, '#c02c1b', 9);
            arc(0, 0, 78, '#c02c1b', 3);
            text(badge, 0, 0, 51, '#b32316', sans, 900, 121);
          }, 1 + .45 * kick, pop);
        });
        let h = 476 + 553 * ease(t / 1.7);
        shadow('#fd331f', 20, 0, 0);
        line(76, h, 998, h, '#ff4326', 5);
        clearShadow();
        break;
    }
    const pen = [2, 7, 10, 11, 12, 29, 30].includes(n) ? '"Songti SC","Noto Sans SC",serif' : n === 14 ? '"Kaiti SC",sans-serif' : sans;
    box(0, 0, 1080, 334, bg);
    box(0, 1125, 1080, 795, bg);
    text(data.title ?? '', 84, 210, 72, ink, pen, 900, 900, 'left');
    text(data.kicker ?? '', 86, 292, 34, accent, mono, 700, 660, 'left');
    line(750, 290, 983, 290, ink + '48', 3);
    line(750, 290, 750 + 233 * u, 290, accent, 5);
    line(84, 1140, 996, 1140, ink + '77', 3);
    text(data.headline ?? '', 540, 1275, 78, ink, pen, 900, 906);
    text(data.detail ?? '', 540, 1410, 48, ink, pen, 400, 908);
    text(data.footer ?? '', 540, 1672, 38, ink, sans, 400, 888);
    if ([2, 7, 8, 9, 10, 11, 12, 13, 14, 29, 30].includes(n)) texture(n === 14 ? .23 : .095);
    if (n === 23 || n === 24) for (let y = 0; y < 1920; y += 6) box(0, y, 1080, 2, '#09051b20');
  }
  // Preview crop is the central illustration. Other canvases preserve the artwork's aspect ratio.
  return function draw(progress, data = {}, crop = false) {
    const w = canvas.width,
      h = canvas.height;
    const scale = Math.min(w / 1080, h / (crop ? 790 : 1920));
    c.save();
    try {
      c.setTransform(1, 0, 0, 1, 0, 0);
      box(0, 0, w, h, palette.ground);
      c.translate(w / 2, h / 2);
      c.scale(scale, scale);
      c.translate(-540, crop ? -729 : -960);
      poster(n, clamp(progress), data);
    } finally {
      c.restore();
    }
  };
};
