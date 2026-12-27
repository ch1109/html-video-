/* S020 粒子科技 — 严格离线确定性 Canvas 2D 样片（支持 16:9 与 9:16） */
(function () {
  "use strict";

  function hash(i, salt) {
    var x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453123;
    return x - Math.floor(x);
  }

  function smoothstep(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function buildParticles(count) {
    var pts = [];
    var side = Math.round(Math.cbrt(count));
    var idx = 0;
    for (var i = 0; i < count; i++) {
      // Shape A: 3D wireframe/grid cube point cloud
      var gx = (i % side) / (side - 1) - 0.5;
      var gy = (Math.floor(i / side) % side) / (side - 1) - 0.5;
      var gz = Math.floor(i / (side * side)) / (side - 1) - 0.5;
      var ax = gx * 1.45;
      var ay = gy * 1.45;
      var az = gz * 1.45;

      // Shape B: scattered nebula cloud
      var theta = hash(i, 1) * Math.PI * 2;
      var phi = Math.acos(2 * hash(i, 2) - 1);
      var rad = 1.15 + hash(i, 3) * 1.35;
      var bx = rad * Math.sin(phi) * Math.cos(theta);
      var by = rad * Math.sin(phi) * Math.sin(theta) * 0.72;
      var bz = rad * Math.cos(phi);

      // Shape C: Fibonacci sphere shell
      var k = i + 0.5;
      var sPhi = Math.acos(1 - (2 * k) / count);
      var sTheta = Math.PI * (1 + Math.sqrt(5)) * k;
      var sr = 1.05;
      var cx = sr * Math.sin(sPhi) * Math.cos(sTheta);
      var cy = sr * Math.sin(sPhi) * Math.sin(sTheta);
      var cz = sr * Math.cos(sPhi);

      pts.push({
        ax: ax, ay: ay, az: az,
        bx: bx, by: by, bz: bz,
        cx: cx, cy: cy, cz: cz,
        size: 1.1 + hash(i, 4) * 1.8,
        hueShift: hash(i, 5),
        phase: hash(i, 6) * Math.PI * 2
      });
      idx++;
    }
    return pts;
  }

  function parseHexColor(raw, fallback) {
    var s = String(raw == null ? "" : raw).trim();
    var m3 = /^#([0-9a-fA-F]{3})$/.exec(s);
    if (m3) {
      var h = m3[1];
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    var m6 = /^#([0-9a-fA-F]{6})$/.exec(s);
    if (m6) {
      var v = m6[1];
      return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
    }
    return fallback;
  }

  function mixRgb(a, b, k) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k)
    ];
  }

  function rgbaStr(rgb, alpha) {
    return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + alpha.toFixed(3) + ")";
  }

  AVSLook.sample("S020", { duration: 6, create: function (ctx) {
    var root = ctx.root || ctx.el || ctx.stage || ctx;
    var canvas = document.createElement("canvas");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    root.innerHTML = "";
    root.appendChild(canvas);
    var g = canvas.getContext("2d");

    var defaultRgb = [56, 232, 255]; // #38e8ff
    var accentRaw = (ctx.params && ctx.params.accent) || "#38e8ff";
    var accentRgb = parseHexColor(accentRaw, defaultRgb);
    var brightRgb = mixRgb(accentRgb, [235, 250, 255], 0.5);
    var deepRgb = mixRgb(accentRgb, [48, 86, 180], 0.42);
    var linkRgb = mixRgb(accentRgb, [255, 255, 255], 0.18);

    var particles = buildParticles(512);
    var duration = 6.0;

    function syncSize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(320, ctx.w || root.clientWidth || ctx.width || 1280);
      var h = Math.max(320, ctx.h || root.clientHeight || ctx.height || 720);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }

    function seek(t) {
      var sz = syncSize();
      var w = sz.w;
      var h = sz.h;
      var time = ((t % duration) + duration) % duration;
      var scale = Math.min(w, h) * 0.27;
      var cx = w * 0.5;
      var cy = h * 0.5;

      // Deep space blue-black radial background
      var bg = g.createRadialGradient(cx, cy, scale * 0.1, cx, cy, Math.max(w, h) * 0.72);
      bg.addColorStop(0, "#0a1628");
      bg.addColorStop(0.55, "#050a14");
      bg.addColorStop(1, "#020408");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Phase weights:
      // 0.0-1.1 hold cube -> 1.1-2.5 scatter to nebula -> 2.5-4.3 converge to sphere -> 4.3-5.2 hold sphere -> 5.2-6.0 reform cube
      var scatterW = 0;
      var sphereW = 0;
      if (time < 1.1) {
        scatterW = 0;
        sphereW = 0;
      } else if (time < 2.5) {
        scatterW = easeInOutCubic((time - 1.1) / 1.4);
      } else if (time < 4.3) {
        var u = easeInOutCubic((time - 2.5) / 1.8);
        scatterW = 1 - u;
        sphereW = u;
      } else if (time < 5.2) {
        sphereW = 1;
      } else {
        var r = easeInOutCubic((time - 5.2) / 0.8);
        sphereW = 1 - r;
      }
      var cubeW = Math.max(0, 1 - scatterW - sphereW);

      var rotY = time * 0.62;
      var rotX = 0.34 + Math.sin(time * 0.55) * 0.14;
      var cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      var cosX = Math.cos(rotX), sinX = Math.sin(rotX);

      var projected = [];
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var drift = scatterW * 0.18;
        var x = p.ax * cubeW + p.bx * scatterW + p.cx * sphereW + Math.sin(time * 2.1 + p.phase) * drift;
        var y = p.ay * cubeW + p.by * scatterW + p.cy * sphereW + Math.cos(time * 1.9 + p.phase) * drift;
        var z = p.az * cubeW + p.bz * scatterW + p.cz * sphereW;

        var rx = x * cosY - z * sinY;
        var rz1 = x * sinY + z * cosY;
        var ry = y * cosX - rz1 * sinX;
        var rz = y * sinX + rz1 * cosX;

        var persp = 3.6 / (3.6 - rz * 0.85);
        var sx = cx + rx * scale * persp;
        var sy = cy + ry * scale * persp;
        var alpha = Math.max(0.18, Math.min(1, 0.35 + (rz + 1.4) * 0.34));
        projected.push({
          sx: sx,
          sy: sy,
          rz: rz,
          rad: p.size * persp * (Math.min(w, h) / 720),
          alpha: alpha,
          hueShift: p.hueShift
        });
      }

      projected.sort(function (a, b) { return a.rz - b.rz; });

      // Subtle core glow driven by accent color
      var glow = g.createRadialGradient(cx, cy, 0, cx, cy, scale * 1.35);
      glow.addColorStop(0, rgbaStr(accentRgb, 0.14));
      glow.addColorStop(1, rgbaStr(accentRgb, 0));
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);

      // Subtle foreground constellation links driven by accent color (sampled for deterministic crispness & perf)
      var maxLinkDist = scale * 0.44;
      var maxLinkDist2 = maxLinkDist * maxLinkDist;
      g.lineWidth = Math.max(0.6, 0.85 * (Math.min(w, h) / 720));
      for (var m = 0; m < projected.length; m += 5) {
        var pa = projected[m];
        if (pa.rz < -0.15) continue;
        for (var n = m + 5; n < projected.length; n += 5) {
          var pb = projected[n];
          if (pb.rz < -0.15) continue;
          var dx = pa.sx - pb.sx;
          var dy = pa.sy - pb.sy;
          var d2 = dx * dx + dy * dy;
          if (d2 < maxLinkDist2) {
            var lineAlpha = (1 - Math.sqrt(d2) / maxLinkDist) * 0.16 * Math.min(pa.alpha, pb.alpha);
            g.beginPath();
            g.strokeStyle = rgbaStr(linkRgb, lineAlpha);
            g.moveTo(pa.sx, pa.sy);
            g.lineTo(pb.sx, pb.sy);
            g.stroke();
          }
        }
      }

      for (var j = 0; j < projected.length; j++) {
        var q = projected[j];
        var rSize = Math.max(0.9, q.rad);
        var tone = q.hueShift > 0.72 ? brightRgb : q.hueShift > 0.35 ? accentRgb : deepRgb;

        // Outer soft halo
        g.beginPath();
        g.fillStyle = rgbaStr(tone, q.alpha * 0.24);
        g.arc(q.sx, q.sy, rSize * 2.6, 0, Math.PI * 2);
        g.fill();

        // Crisp luminous dot
        g.beginPath();
        g.fillStyle = rgbaStr(tone, q.alpha);
        g.arc(q.sx, q.sy, rSize, 0, Math.PI * 2);
        g.fill();
      }
    }

    seek(0);
    return { seek: seek, resize: function () { seek(0); } };
  } });
})();
