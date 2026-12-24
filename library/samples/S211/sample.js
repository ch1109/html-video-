/* S211 液态印相：同一层水膜扫过，前缘带折射、色散和高光；膜过之后，第二张图已经在下面。
 * 1.3–3.7 秒由甲到乙，5.3–7.7 秒由乙回甲，两端静止。折射只发生在膜内，静止时两张图不变形。 */
AVSLook.sample("S211", {
  duration: 8,
  async create({ root, w, h, params: p, wide, tall }) {
    const { el, seg, ease, rng } = AVSLook, X = AVSDraw, u = Math.min(w, h) / 1080;
    // 默认图：同一处湖岸的两个时刻，主体位置一致
    const scene = (dusk) => X.paint(w, h, (g) => {
      const P = dusk ? { a: "#5b3a63", b: "#e98a62", c: "#fbd9a0", far: "#7d4a62", mid: "#56314f", near: "#2f1c38", sun: "#fff0c4", w1: "#e79a72", w2: "#5a375c" } : { a: "#4f93b8", b: "#a8d3dc", c: "#eef4e4", far: "#7aa9b6", mid: "#477c89", near: "#1f4a50", sun: "#ffffff", w1: "#bfe0df", w2: "#3f8797" }, R = rng(7), hy = h * (tall ? 0.6 : 0.62);
      const s = g.createLinearGradient(0, 0, 0, hy); s.addColorStop(0, P.a); s.addColorStop(0.68, P.b); s.addColorStop(1, P.c); g.fillStyle = s; g.fillRect(0, 0, w, hy + 2);
      const sx = w * (tall ? 0.64 : 0.69), sy = hy - h * (dusk ? 0.09 : 0.36), gl = g.createRadialGradient(sx, sy, 0, sx, sy, 420 * u); gl.addColorStop(0, X.rgba(P.sun, 0.85)); gl.addColorStop(0.16, X.rgba(P.sun, 0.5)); gl.addColorStop(1, X.rgba(P.sun, 0)); g.fillStyle = gl; g.fillRect(0, 0, w, hy); g.fillStyle = P.sun; g.beginPath(); g.arc(sx, sy, 48 * u, 0, 7); g.fill();
      const ridge = (base, amp, f, ph, col) => { g.beginPath(); g.moveTo(0, hy); for (let x = 0; x <= w; x += 3) { const q = x / Math.max(w, h); g.lineTo(x, base - amp * (0.55 * Math.abs(Math.sin(q * f + ph)) + 0.3 * Math.abs(Math.sin(q * f * 2.3 + ph * 2)) + 0.09 * Math.sin(q * f * 7.1 + ph) + 0.03 * Math.sin(q * f * 23))); } g.lineTo(w, hy); g.fillStyle = col; g.fill(); };
      ridge(hy - 10 * u, 330 * u, 4.2, 0.7, P.far); ridge(hy, 210 * u, 5.6, 2.2, P.mid);
      const wt = g.createLinearGradient(0, hy, 0, h); wt.addColorStop(0, P.w1); wt.addColorStop(1, P.w2); g.fillStyle = wt; g.fillRect(0, hy, w, h - hy);
      for (let i = 0; i < 190; i++) { const q = R() ** 1.7, y = hy + q * (h - hy), l = (20 + q * 190) * u * (0.4 + R()), near = Math.exp(-(((R() - 0.5) * 3) ** 2)), x = R() < 0.45 ? sx + (R() - 0.5) * (90 + q * 460) * u : R() * w; g.fillStyle = X.rgba(x > sx - 260 * u && x < sx + 260 * u ? P.sun : P.w1, 0.12 + 0.3 * near); g.fillRect(x - l / 2, y, l, (1.4 + q * 4) * u); }
      const tree = (x, y, s) => { g.fillStyle = P.near; g.fillRect(x - 5 * s, y - 60 * s, 10 * s, 64 * s); for (let k = 0; k < 7; k++) { const b = y - 36 * s - k * 46 * s, a = (92 - k * 11) * s; g.beginPath(); g.moveTo(x - a, b); g.lineTo(x - a * 0.35, b - 32 * s); g.lineTo(x, b - 84 * s); g.lineTo(x + a * 0.35, b - 32 * s); g.lineTo(x + a, b); g.quadraticCurveTo(x, b - 20 * s, x - a, b); g.fill(); } };
      g.fillStyle = P.near; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.84); g.bezierCurveTo(w * 0.16, h * 0.8, w * 0.3, h * 0.87, w * 0.46, h * 0.945); g.lineTo(w * 0.56, h); g.fill();
      [[0.055, 0.86, 1.25], [0.135, 0.85, 1.75], [0.225, 0.873, 1.35], [0.3, 0.9, 0.95]].forEach(([x, y, s]) => tree(w * x * (tall ? 1.5 : 1), h * y, s * u));
    });
    const pics = await Promise.all(["A", "B"].map(async (k, i) => (p["img" + k] ? X.paint(w, h, ((im) => (g) => X.cover(g, im, 0, 0, w, h))(await X.load(p["img" + k]))) : scene(i === 1))));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; root.appendChild(cv);
    const gl = cv.getContext("webgl", { preserveDrawingBuffer: true, antialias: false }); if (!gl) throw new Error("这台设备不能运行 WebGL");
    const vs = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
    const fs = `precision highp float;varying vec2 v;uniform sampler2D A,B;uniform float k,power,film,asp;uniform int dir;
float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.56+ns(p*2.1+7.)*.29+ns(p*4.3+3.)*.15;}
float along(vec2 q){vec2 s=vec2(q.x*asp,q.y);float n=fb(s*2.6+vec2(k*.7,0.))-.5;float d=dir==0?q.x:dir==1?1.-q.y:length((q-.5)*vec2(asp,1.))/length(vec2(asp,1.)*.5);return d+n*.34;}
float height(vec2 q){float e=along(q),f=mix(-.24-film*2.,1.24+film*2.,k),x=(f-e)/film;vec2 s=vec2(q.x*asp,q.y);float body=smoothstep(0.,.22,x)*(1.-smoothstep(.5,2.1,x));return body*(.62+.6*fb(s*9.+vec2(0.,k*2.)));}
void main(){float f=mix(-.24-film*2.,1.24+film*2.,k),x=(f-along(v))/film;float e=.0016;vec2 g=vec2(height(v+vec2(e/asp,0.))-height(v-vec2(e/asp,0.)),height(v+vec2(0.,e))-height(v-vec2(0.,e)))/(2.*e);
float hh=height(v);vec2 o=-g*vec2(1./asp,1.)*.0042*power;o*=min(1.,.055*power/max(length(o),1e-4));float ca=.06;vec3 a=vec3(texture2D(A,v+o*(1.-ca)).r,texture2D(A,v+o).g,texture2D(A,v+o*(1.+ca)).b),b=vec3(texture2D(B,v+o*(1.-ca)).r,texture2D(B,v+o).g,texture2D(B,v+o*(1.+ca)).b);
float m=smoothstep(.25,.75,x);vec3 col=mix(a,b,m);vec3 n=normalize(vec3(-g*.05*power,1.));float sp=pow(max(dot(n,normalize(vec3(-.45,.62,.78))),0.),46.)*hh;float rim=clamp(length(g)*.012,0.,1.)*hh;col*=1.-.16*rim*power;col+=vec3(.95,.98,1.)*sp*.75;gl_FragColor=vec4(col,1.);}`;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("着色器错误：" + gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    pics.forEach((im, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); });
    const U = (n) => gl.getUniformLocation(pr, n), uk = U("k"), ua = U("A"), ub = U("B"); gl.uniform1f(U("power"), p.power); gl.uniform1f(U("film"), p.film); gl.uniform1f(U("asp"), w / h); gl.uniform1i(U("dir"), { right: 0, down: 1, out: 2 }[p.dir]); gl.viewport(0, 0, w, h);
    // 文字压在右下，避开主体；与画面同一时刻换字
    const mg = (tall ? 84 : 92) * u, cap = [p.capA, p.capB].map((s) => { const n = el(root, { position: "absolute", right: mg, bottom: (tall ? 200 : 74) * u, color: "#fff", fontWeight: 900, lineHeight: 1.15, whiteSpace: "nowrap", textAlign: "right", textShadow: `0 ${2 * u}px ${26 * u}px rgba(10,24,34,.55)` }, s); if (s) AVSLook.fit(n, w - 2 * mg, 999, (wide ? 118 : 132) * u, 36 * u); return n; });
    return {
      facts: () => ({ exact: true }),
      seek(t) {
        const back = t >= 4.5, k = back ? seg(t, 5.3, 7.7, ease.sine) : seg(t, 1.3, 3.7, ease.sine);
        gl.uniform1i(ua, back ? 1 : 0); gl.uniform1i(ub, back ? 0 : 1); gl.uniform1f(uk, k); gl.drawArrays(gl.TRIANGLES, 0, 3);
        const off = seg(t, back ? 5.9 : 1.9, back ? 6.4 : 2.4, ease.sine), on = seg(t, back ? 6.9 : 2.9, back ? 7.5 : 3.5, ease.sine);
        cap[back ? 1 : 0].style.opacity = 1 - off; cap[back ? 0 : 1].style.opacity = on;
      },
      destroy() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  },
});
