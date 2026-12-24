/* S213 偏振薄膜：近黑物体匀速自转，只有与视线成掠射角的表面出现虹彩；文字区始终无光。首尾相接。 */
AVSLook.sample("S213", {
  duration: 8,
  create({ root, w, h, params: p, wide, tall }) {
    const { el, fit } = AVSLook, X = AVSDraw, T = window.THREE, u = Math.min(w, h) / 1080, TAU = Math.PI * 2, ink = X.luma(p.bg) < 0.35 ? "#efeef3" : "#17171c";
    const edge = X.mix(p.bg, "#ffffff", X.luma(p.bg) < 0.35 ? 0.045 : 0.3);
    root.style.background = `radial-gradient(${wide ? "60% 90% at 32% 50%" : "90% 50% at 50% 38%"}, ${edge}, ${p.bg} 100%)`;
    const gl = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.setPixelRatio(1); gl.setSize(w, h, false); gl.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; gl.toneMapping = T.ACESFilmicToneMapping; root.appendChild(gl.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, w / h, 0.1, 60); cam.position.set(0, 0, 10);
    // 暗房里的两条柔光箱：给黑色表面一点体积
    const env = X.paint(512, 256, (g) => { g.fillStyle = "#030305"; g.fillRect(0, 0, 512, 256); [[60, 30, 120, 26], [330, 70, 22, 120], [420, 150, 60, 14]].forEach(([x, y, a, b]) => { g.filter = "blur(6px)"; g.fillStyle = "#cfd2e0"; g.fillRect(x, y, a, b); }); }), tex = new T.CanvasTexture(env); tex.mapping = T.EquirectangularReflectionMapping; tex.colorSpace = T.SRGBColorSpace; scene.environment = tex;
    const key = new T.DirectionalLight("#ffffff", 0.7); key.position.set(-3, 5, 4); scene.add(key);
    const mat = new T.MeshStandardMaterial({ color: "#0d0d13", roughness: 0.27, metalness: 0.55, side: T.DoubleSide, envMapIntensity: 1.5 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uR: { value: p.range }, uP: { value: p.power }, uH: { value: p.hue } });
      s.fragmentShader = "uniform float uR,uP,uH;\n" + s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>
  float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  float lo = 1.0 - uR; float band = smoothstep(lo - 0.12, lo + 0.14, fr) * (1.0 - smoothstep(0.95, 1.0, fr));
  float pathLen = (fr - lo) / max(uR, 0.05);
  float q = fract(pathLen * 0.8 + uH) * 4.0;
  vec3 c0 = vec3(0.34, 0.16, 0.72), c1 = vec3(0.10, 0.55, 0.70), c2 = vec3(0.95, 0.72, 0.36), c3 = vec3(0.86, 0.28, 0.50);
  vec3 ir = q < 1.0 ? mix(c0, c1, smoothstep(0.0, 1.0, q)) : q < 2.0 ? mix(c1, c2, smoothstep(0.0, 1.0, q - 1.0)) : q < 3.0 ? mix(c2, c3, smoothstep(0.0, 1.0, q - 2.0)) : mix(c3, c0, smoothstep(0.0, 1.0, q - 3.0));
  float sheen = pow(clamp(1.0 - fr, 0.0, 1.0), 3.0) * 0.02;
  gl_FragColor.rgb += ir * band * uP + sheen;`);
    };
    const g = new T.Group(), body = new T.Group(); g.add(body); scene.add(g);
    if (p.shape === "knot") body.add(new T.Mesh(new T.TorusKnotGeometry(1.16, 0.4, 420, 72), mat));
    if (p.shape === "ribbon") { // 扭一整圈的环带，两面都能看见
      const N = 360, M = 24, P = [], I = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = (i / N) * TAU, q = (j / M - 0.5) * 1.5, r = 1.55 + q * Math.cos(a); P.push(r * Math.cos(a), r * Math.sin(a), q * Math.sin(a)); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
      const q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); body.add(new T.Mesh(q, mat)); }
    if (p.shape === "ripple") { const q = new T.SphereGeometry(1.62, 260, 180), a = q.attributes.position, v = new T.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const n = v.clone().normalize(); v.addScaledVector(n, 0.17 * Math.sin(n.y * 9 + Math.sin(n.x * 3.2) * 1.6) * (1 - n.y * n.y * 0.7) + 0.1 * Math.sin(n.x * 5 + n.z * 4)); a.setXYZ(i, v.x, v.y, v.z); } q.computeVertexNormals(); body.add(new T.Mesh(q, mat)); }
    if (p.shape === "discs") for (let i = 0; i < 5; i++) { const q = new T.SphereGeometry(1.35 - Math.abs(i - 2) * 0.13, 120, 60); q.scale(1, 1, 0.16); const m = new T.Mesh(q, mat); m.position.set((i - 2) * 0.17, (i - 2) * 0.1, (i - 2) * 0.62); m.rotation.y = 0.5; body.add(m); }
    const halfH = Math.tan((15 * Math.PI) / 180) * 10, halfW = (halfH * w) / h, size = wide ? 1.02 : tall ? 0.6 : 0.74;
    g.position.set(wide ? -halfW * 0.42 : 0, wide ? 0 : halfH * (tall ? 0.24 : 0.26), 0); g.scale.setScalar(size);
    const box = wide ? { left: w * 0.575, width: w * 0.36 } : { left: 80 * u, width: w - 160 * u }, txt = el(root, { position: "absolute", ...box, color: ink });
    const big = el(txt, { fontWeight: 900, lineHeight: 1.12, letterSpacing: "-.02em", whiteSpace: "nowrap" }, p.title); fit(big, box.width, 999, (wide ? 132 : 150) * u, 40 * u);
    const sub = el(txt, { fontWeight: 400, lineHeight: 1.6, marginTop: 26 * u, color: X.mix(p.bg, ink, 0.62) }, p.sub); fit(sub, box.width, 160 * u, (wide ? 36 : 40) * u, 24 * u);
    txt.style.top = (wide ? (h - txt.offsetHeight) / 2 : h * (tall ? 0.7 : 0.71)) + "px";
    return {
      facts: () => ({ textClear: true }),
      seek(t) { const a = (t / 8) * TAU; body.rotation.y = a * p.turns; g.rotation.set(0.34 + 0.2 * Math.sin(a), 0, 0.1 * Math.cos(a)); gl.render(scene, cam); },
      destroy() { scene.traverse((o) => o.geometry?.dispose()); mat.dispose(); tex.dispose(); gl.dispose(); },
    };
  },
});
