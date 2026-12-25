/* 转场底座：跑 gl-transitions 规范 v1 的 GLSL（https://github.com/gl-transitions/gl-transitions）。
 * 画面只由 progress 决定，同一进度永远同一帧。from、to 可以是图片、画布或视频帧，按画幅裁满。
 * AVSGL.gl(canvas) -> { use(code), image(slot, source), draw(progress, values) }
 * AVSGL.effect({seconds, colors, ease}, code) -> 可放进作品的动效：create({canvas, from, to, seconds, values}) -> {seek(t)}
 * AVSGL.scene(id) -> 用两张画面播放这个动效的样片 */
(() => {
  "use strict";
  const cast = { float: Number, int: (x) => Math.round(Number(x)), bool: (x) => x === true || x === "true" };
  const list = (s) => { const m = /^\s*i?vec\d\s*\(([^)]*)\)/.exec(s), v = m ? m[1].split(",").map(Number) : [Number(s)]; return v; };
  /** 读出文件里声明的可调项：类型、名称、默认值、范围。 */
  function uniforms(code) {
    const out = [];
    for (const m of code.matchAll(/^\s*uniform\s+(\w+)\s+(\w+)\s*;\s*(?:\/\/\s*=\s*(.+))?$/gm)) {
      const [, type, name, raw = ""] = m, n = Number((/vec(\d)/.exec(type) || [])[1] || 1), v = raw ? (n > 1 ? list(raw) : cast[type] ? cast[type](raw.trim()) : null) : null;
      out.push({ type, name, n, value: n > 1 && Array.isArray(v) && v.length < n ? Array(n).fill(v[0]) : v });
    }
    return out;
  }
  const VERT = "attribute vec2 p;varying vec2 _uv;void main(){_uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
  function gl(canvas) {
    const g = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
    if (!g) throw new Error("这台机器不能用 WebGL 画转场");
    const deriv = g.getExtension("OES_standard_derivatives");
    const buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const tex = [0, 1].map((i) => {
      const t = g.createTexture();
      g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t);
      for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
      return t;
    });
    const fit = document.createElement("canvas"), fx = fit.getContext("2d");
    let prog = null, own = [], at = {};
    const shader = (type, src) => {
      const s = g.createShader(type);
      g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error("转场代码编译不过：" + g.getShaderInfoLog(s).slice(0, 200));
      return s;
    };
    return {
      use(code) {
        if (prog) g.deleteProgram(prog);
        own = uniforms(code);
        prog = g.createProgram();
        g.attachShader(prog, shader(g.VERTEX_SHADER, VERT));
        g.attachShader(prog, shader(g.FRAGMENT_SHADER, `${deriv ? "#extension GL_OES_standard_derivatives : enable\n" : ""}precision highp float;varying vec2 _uv;uniform sampler2D from,to;uniform float progress,ratio;vec4 getFromColor(vec2 u){return texture2D(from,u);}vec4 getToColor(vec2 u){return texture2D(to,u);}\n${code}\nvoid main(){gl_FragColor=transition(_uv);}`));
        g.linkProgram(prog);
        if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error("转场代码连接不过：" + g.getProgramInfoLog(prog).slice(0, 200));
        g.useProgram(prog);
        const p = g.getAttribLocation(prog, "p");
        g.enableVertexAttribArray(p); g.vertexAttribPointer(p, 2, g.FLOAT, false, 0, 0);
        at = Object.fromEntries(["from", "to", "progress", "ratio", ...own.map((u) => u.name)].map((n) => [n, g.getUniformLocation(prog, n)]));
        return own;
      },
      image(slot, src) {
        const W = canvas.width, H = canvas.height, w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height, k = Math.max(W / w, H / h);
        fit.width = W; fit.height = H;
        fx.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
        g.activeTexture(g.TEXTURE0 + slot); g.bindTexture(g.TEXTURE_2D, tex[slot]);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, fit);
      },
      draw(progress, values = {}) {
        g.viewport(0, 0, canvas.width, canvas.height);
        g.uniform1i(at.from, 0); g.uniform1i(at.to, 1);
        g.uniform1f(at.progress, progress); g.uniform1f(at.ratio, canvas.width / canvas.height);
        for (const u of own) {
          const v = values[u.name] ?? u.value;
          if (v === null || v === undefined) continue;
          const a = [].concat(v).map(Number), whole = /^(int|bool|ivec|bvec)/.test(u.type);
          g[`uniform${u.n}${whole ? "i" : "f"}v`](at[u.name], whole ? new Int32Array(a) : new Float32Array(a));
        }
        g.drawArrays(g.TRIANGLES, 0, 3);
      },
    };
  }
  const DIRS = { "向左": [-1, 0], "向右": [1, 0], "向上": [0, 1], "向下": [0, -1] };
  const EASES = { "匀速": (x) => x, "柔和": (x) => 0.5 - Math.cos(Math.PI * x) / 2, "先慢后快": (x) => x * x, "先快后慢": (x) => 1 - (1 - x) ** 2 };
  /** 把面板上的值换成着色器认识的数：颜色、方向、开关。 */
  function values(own, raw) {
    const out = {};
    for (const u of own) {
      const v = raw[u.name];
      if (v === undefined || v === null || v === "") continue;
      if (typeof v === "string" && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) {
        const h = v.length === 4 ? [1, 2, 3].map((i) => v[i] + v[i]) : [1, 3, 5].map((i) => v.slice(i, i + 2)), rgb = h.map((x) => parseInt(x, 16) / 255);
        out[u.name] = u.n === 4 ? [...rgb, Array.isArray(u.value) ? u.value[3] : 1] : rgb;
      } else if (typeof v === "string" && DIRS[v]) {
        // 只换方向，保留原作者设的斜度和长度
        const [x, y] = DIRS[v], [a, b] = u.value || [1, 0], big = Math.max(Math.abs(a), Math.abs(b)) || 1, small = Math.min(Math.abs(a), Math.abs(b)) * (Math.sign(a * b) || 1);
        out[u.name] = x ? [x * big, small * x] : [small * y, y * big];
      } else out[u.name] = u.type === "bool" ? v === true || v === "是" : v;
    }
    return out;
  }
  /** 放进作品时：先画好前后两个画面，再逐帧 seek。source 会动时传函数，每帧取一次。 */
  const effect = (conf, code) => ({
    duration: conf.seconds, code,
    create({ canvas, from, to, seconds = conf.seconds, values: raw = {}, ease = conf.ease || "匀速" }) {
      const g = gl(canvas), own = g.use(code), v = values(own, raw), live = [from, to].map((x) => typeof x === "function");
      [from, to].forEach((x, i) => { if (!live[i]) g.image(i, x); });
      return { seek(t) { const k = Math.min(1, Math.max(0, t / seconds)); if (live[0] && k < 1) g.image(0, from(t)); if (live[1] && k > 0) g.image(1, to(t)); g.draw(EASES[ease](k), v); } };
    },
  });
  const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  /** 样片：两张画面各自慢慢推近，转场放在正中间。 */
  const scene = (id, total = 3.6) => ({
    duration: total,
    async create({ root, w, h, params }) {
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; root.append(cv);
      const pics = await Promise.all([params.from, params.to].map(load)), { from, to, seconds = AVSLook.effects[id].duration, ease, ...raw } = params, start = (total - seconds) / 2;
      const buf = [0, 1].map(() => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; });
      const paint = (i, t) => { // 前一张推近，后一张退远，交接时速度接得上
        const p = pics[i], z = i ? 1.09 - 0.03 * (t / total) : 1.02 + 0.05 * (t / total), k = Math.max(w / p.width, h / p.height) * z, c = buf[i].getContext("2d");
        c.imageSmoothingQuality = "high"; c.drawImage(p, (w - p.width * k) / 2, (h - p.height * k) / 2, p.width * k, p.height * k); return buf[i];
      };
      let now = 0;
      const fx = AVSLook.effects[id].create({ canvas: cv, from: () => paint(0, now), to: () => paint(1, now), seconds, ease, values: raw });
      return { seek(t) { now = t; fx.seek(t - start); } };
    },
  });
  window.AVSGL = { gl, uniforms, values, effect, scene, EASES };
})();
