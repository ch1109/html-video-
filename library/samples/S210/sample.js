/* S210 棱镜排版：背景是一组打好光的几何静物，隔着竖条玻璃；标题印在玻璃最前面，从头到尾不动、不折射。 */
AVSLook.sample("S210", {
  duration: 8,
  create({ root, w, h, params, wide }) {
    const { el, set, seg, ease, lerp, fit } = AVSLook;
    // 静物只在开始时算一次，之后靠取景移动，逐帧开销很小
    const W = 1600, H = Math.round((1600 * h) / w), src = document.createElement("canvas");
    src.width = wide ? W : Math.round((1600 * w) / h); src.height = wide ? H : 1600;
    const g = src.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!g) throw new Error("这台设备不支持 WebGL，棱镜效果无法显示");
    const tones = { ember: ["vec3(.93,.36,.16)", "vec3(.10,.20,.62)", "vec3(.95,.80,.62)", "vec3(.80,.82,.86)"], moss: ["vec3(.93,.72,.18)", "vec3(.06,.33,.27)", "vec3(.93,.90,.80)", "vec3(.83,.80,.74)"] }[params.tone];
    const FS = `precision highp float;uniform vec2 R;uniform float A;
      float torus(vec3 p,vec2 t){return length(vec2(length(p.xy)-t.x,p.z))-t.y;}
      float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.))-.05;}
      vec2 map(vec3 p){vec2 r=vec2(p.y+1.,4.);
        vec3 q=p-vec3(A,0,0);
        float s=length(q-vec3(1.25,-.22,-.35))-.78;if(s<r.x)r=vec2(s,1.);
        vec3 a=q-vec3(-.15,.12,.5);float c=cos(.55),n=sin(.55);a.xz=mat2(c,-n,n,c)*a.xz;s=torus(a,vec2(.82,.28));if(s<r.x)r=vec2(s,2.);
        s=cyl(q-vec3(2.35,-.05,.75),.42,.9);if(s<r.x)r=vec2(s,3.);
        s=length(q-vec3(.52,-.74,-1.15))-.26;if(s<r.x)r=vec2(s,3.);return r;}
      vec3 nor(vec3 p){vec2 e=vec2(.001,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
      float sha(vec3 o,vec3 d){float r=1.,t=.03;for(int i=0;i<48;i++){float k=map(o+d*t).x;r=min(r,7.*k/t);t+=clamp(k,.02,.2);if(r<.01||t>7.)break;}return clamp(r,0.,1.);}
      void main(){vec2 u=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);vec3 o=vec3(.5,.55,-5.2),d=normalize(vec3(u,1.65)+vec3(0,-.1,0));float t=0.;vec2 m;
        for(int i=0;i<110;i++){m=map(o+d*t);if(m.x<.001*t||t>18.)break;t+=m.x*.9;}
        vec3 bg=${tones[3]},col=bg;
        if(t<18.){vec3 p=o+d*t,n=nor(p),l=normalize(vec3(-.65,.95,-.6)),b=m.y<1.5?${tones[0]}:m.y<2.5?${tones[1]}:m.y<3.5?${tones[2]}:bg*1.02;
          float s=sha(p+n*.01,l),k=max(dot(n,l),0.),up=.5+.5*n.y,f=pow(1.-max(dot(n,-d),0.),4.);
          float ao=clamp(map(p+n*.22).x/.22,0.,1.);
          col=b*(k*s*.95+.34*up*(.4+.6*ao)+.12);
          if(m.y<3.5)col+=.5*pow(max(dot(reflect(d,n),l),0.),46.)*s+f*.22;
          if(m.y>3.5)col=mix(col,bg,smoothstep(5.,13.,t));}
        gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.86)),1.);}`;
    const sh = (type, code) => { const o = g.createShader(type); g.shaderSource(o, code); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; };
    const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}")); g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(pr); g.useProgram(pr);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(pr, "p"); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    g.uniform2f(g.getUniformLocation(pr, "R"), src.width, src.height); g.uniform1f(g.getUniformLocation(pr, "A"), wide ? 1.0 : -1.75);
    g.viewport(0, 0, src.width, src.height); g.drawArrays(g.TRIANGLES, 0, 3); g.finish();

    const canvas = el(root, { position: "absolute", inset: 0, width: w, height: h }, null, "canvas"); canvas.width = w; canvas.height = h;
    const fx = AVSLook.effects.E031.create({ canvas, source: src, ribs: wide ? 28 : 16, max: 0.03, from: 0.9, to: 4.1 });
    g.getExtension("WEBGL_lose_context")?.loseContext();

    const m = Math.min(w, h) * 0.075, ink = "#0E0F12";
    const title = el(root, { position: "absolute", left: m, fontWeight: 900, color: ink, letterSpacing: "-.045em", lineHeight: 1.02, whiteSpace: "pre", zIndex: 2 }, params.title.replace(/[/／]/g, "\n"));
    fit(title, wide ? w * 0.6 : w - 2 * m, h * 0.5, wide ? h * 0.27 : w * 0.25, 60);
    title.style.top = wide ? m * 0.8 + "px" : m * 1.6 + "px";
    const sub = el(root, { position: "absolute", left: m, bottom: m, width: wide ? w * 0.27 : w - 2 * m, fontSize: Math.min(w, h) * 0.034, lineHeight: 1.6, color: ink, zIndex: 2 }, params.sub);
    const date = el(root, { position: "absolute", left: m, bottom: m + sub.offsetHeight + m * 0.3, fontWeight: 900, fontSize: Math.min(w, h) * 0.05, color: ink, zIndex: 2 }, params.date);
    return {
      seek(t) {
        const z = lerp(1.16, 1.04, seg(t, 0, 8, ease.sine));
        fx.pan(lerp(-0.035, 0.02, seg(t, 0, 8, ease.sine)), 0, z);
        // 首次扫过让静物显形；结尾再从左到右盖回玻璃，方便接下一镜
        const back = seg(t, 6.9, 8, ease.io);
        if (back > 0) fx.seek(t, { at: lerp(1.3, -0.25, back) }); else fx.seek(t);
        sub.style.clipPath = `inset(0 0 ${100 - 100 * seg(t, 3.3, 3.9, ease.out)}% 0)`;
        date.style.clipPath = `inset(0 0 ${100 - 100 * seg(t, 3.7, 4.2, ease.out)}% 0)`;
      },
      destroy: fx.dispose,
      facts: () => ({ maxShift: fx.max, titleRefracted: false }),
    };
  },
});
