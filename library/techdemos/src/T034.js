/* Curtains.js：把网页里的图片元素变成贴合图框的 WebGL 平面。 */
import { Curtains, Plane } from "curtainsjs";
import { along, cursor, html, scroller, seg } from "./_kit.js";
import { scenery } from "./_art.js";
const VS = (body, extra = "") => `precision highp float;attribute vec3 aVertexPosition;attribute vec2 aTextureCoord;uniform mat4 uMVMatrix,uPMatrix,uTextureMatrix0;uniform float t,k;uniform vec2 m;${extra}varying vec2 vT;varying vec3 vP;void main(){vec3 p=aVertexPosition;${body}gl_Position=uPMatrix*uMVMatrix*vec4(p,1.);vT=(uTextureMatrix0*vec4(aTextureCoord,0,1)).xy;vP=p;}`, FS = `precision highp float;varying vec2 vT;varying vec3 vP;uniform sampler2D uSampler0;uniform float t,k;void main(){vec4 c=texture2D(uSampler0,vT);c.rgb+=vP.z*1.1;gl_FragColor=c;}`;
/** 每个 .pl 元素对应一个平面；canvas 子元素作为贴图 */
async function web(root, make) {
  const box = document.createElement("div"); box.style.cssText = "position:absolute;inset:0;pointer-events:none"; root.append(box); const cu = new Curtains({ container: box, autoRender: false, watchScroll: false, pixelRatio: 1, antialias: true, production: true, preserveDrawingBuffer: true }), P = [...root.querySelectorAll(".pl")].map((el, i) => new Plane(cu, el, make(i))); await new Promise((r) => setTimeout(r, 300)); const draw = (each) => { P.forEach((p, i) => { p.updatePosition(); each(p.uniforms, i, p); p.textures.forEach((x) => x.needUpdate?.()); }); cu.needRender(); cu.render(); }; draw(() => {}); await new Promise((r) => setTimeout(r, 200)); return draw;
}
const U = (o = {}) => Object.fromEntries(Object.entries({ t: ["1f", 0], k: ["1f", 0], m: ["2f", [0, 0]], ...o }).map(([n, [type, value]]) => [n, { name: n, type, value }])), put = (root, kinds) => root.querySelectorAll(".pl").forEach((e, i) => { for (const k of [].concat(kinds[i % kinds.length])) { const c = scenery(k, 640, 400, 7 + i * 3); c.style.display = "none"; if (Array.isArray(kinds[i % kinds.length])) c.setAttribute("data-sampler", ["a", "b", "map"][kinds[i].indexOf(k)]); e.append(c); } });
export const posters = { 1: 1.5, 2: 1.5, 3: 1.5, 4: 2, 5: 2.4 };

// 图片窗帘
export async function d1(root) {
  html(root, `#s{position:absolute;inset:0;background:#e07a5f;color:#fff4e6;font-weight:900}.pl{position:absolute;left:70px;top:36px;width:500px;height:288px}#h{position:absolute;left:0;right:0;top:140px;text-align:center;font-size:44px}`, `<div id="s"><div id="h">掀开看看</div><div class="pl"></div></div>`); put(root, ["dusk"]); const draw = await web(root, () => ({ vertexShader: VS(`float a=(p.x+1.)*.5,q=smoothstep(0.,1.,clamp(k*2.-a*.55,0.,1.));float w=(1.-q);p.x=mix(1.05+a*.12,p.x,q);p.z=sin(a*22.+k*9.)*.13*w*(0.4+q)+sin(a*9.-t*3.)*.035*exp(-t*.35);p.y*=1.-w*.05;`), fragmentShader: FS, widthSegments: 90, heightSegments: 10, uniforms: U() })); return (t) => draw((u) => { u.t.value = t; u.k.value = seg(t, 0.4, 2.8, (x) => x); });
}

// 滚动弯曲
export async function d2(root) {
  const s = scroller(root, `#sc{background:#f2e9e4}.pl{width:380px;height:220px;margin:34px auto}`, `<div class="pl"></div>`.repeat(6)); put(root, ["day", "desert", "dusk", "snow", "night"]); const draw = await web(root, () => ({ vertexShader: VS(`p.y+=k*(1.-p.x*p.x)*.55;p.z=-abs(k)*.55*(p.x*p.x);`), fragmentShader: FS, widthSegments: 40, heightSegments: 20, uniforms: U() })); let o = 0, v = 0; return (t) => { const y = (seg(t, 0.3, 1.9) * 0.62 + seg(t, 2.6, 3.9) * 0.38) * s.max; s.to(y); v += ((y - o) / 60 - v) * 0.45; o = y; draw((u) => { u.k.value = Math.max(-0.7, Math.min(0.7, v)); }); };
}

// 悬停涟漪
export async function d3(root) {
  html(root, `#s{position:absolute;inset:0;background:#fff;color:#1d3557;font-weight:900}.pl{position:absolute;left:30px;top:32px;width:380px;height:296px}#x{position:absolute;left:434px;top:60px;font-size:34px;line-height:1.5}`, `<div id="s"><div class="pl"></div><div id="x">湖面<br>会动<br>文字<br>不动</div></div>`); put(root, ["day"]); const draw = await web(root, () => ({ vertexShader: VS(`vec2 d=(p.xy-m)*vec2(1.28,1.);float r=length(d),f=k*2.6;p.z=sin((r-f)*17.)*.12*exp(-pow((r-f)*2.4,2.))*exp(-k*.9)*step(.001,k);`), fragmentShader: FS.replace("vP.z*1.1", "vP.z*3.2"), widthSegments: 90, heightSegments: 70, uniforms: U() })), hand = cursor(root), path = [[0, 520, 320], [0.7, 150, 120, 1], [1, 150, 120], [2.3, 310, 240, 1], [2.6, 310, 240], [4, 540, 320]]; return (t) => { hand(...along(path, t)); const b = t >= 2.35; draw((u) => { u.k.value = b ? t - 2.35 : Math.max(0, t - 0.75); u.m.value = b ? [(310 - 220) / 190, (180 - 240) / 148] : [(150 - 220) / 190, (180 - 120) / 148]; }); };
}

// 视频布面：画面内容逐帧更新
export async function d4(root) {
  html(root, `#s{position:absolute;inset:0;background:#3d405b}.pl{position:absolute;left:80px;top:40px;width:480px;height:270px}`, `<div id="s"><div class="pl"></div></div>`); const c = Object.assign(document.createElement("canvas"), { width: 480, height: 270 }), x = c.getContext("2d"), back = scenery("dusk", 960, 270); c.style.display = "none"; root.querySelector(".pl").append(c); const paint = (t) => { x.drawImage(back, -((t * 90) % 480), 0); x.fillStyle = "#14213d"; const by = 206 + Math.sin(t * 9) * 3; x.fillRect(180, by, 110, 30); x.fillRect(200, by - 20, 60, 22); for (const q of [205, 268]) { x.beginPath(); x.arc(q, by + 32, 13, 0, 7); x.fill(); } x.fillStyle = "#fff"; x.font = '900 20px "Noto Sans SC"'; x.fillText(`00:0${Math.floor(t)}`, 400, 30); }; paint(0); const draw = await web(root, () => ({ vertexShader: VS(`float a=(p.y-1.)*-.5;p.z=(sin(p.x*4.2-t*4.)*.085+sin(p.x*7.+p.y*3.-t*5.5)*.035)*a;p.x+=sin(p.y*3.+t*2.4)*.02*a;`), fragmentShader: FS.replace("vP.z*1.1", "vP.z*2.6"), widthSegments: 60, heightSegments: 40, uniforms: U() })); return (t) => { paint(t); draw((u, _, p) => { u.t.value = t; p.textures[0].shouldUpdate = true; p.textures[0].needUpdate(); }); };
}

// 幻灯置换
export async function d5(root) {
  html(root, `#s{position:absolute;inset:0;background:#f6bd60}.pl{position:absolute;left:60px;top:30px;width:520px;height:268px}#n{position:absolute;left:60px;bottom:14px;font-size:26px;font-weight:900;color:#3d2b1f}`, `<div id="s"><div class="pl"></div><div id="n"></div></div>`); put(root, [["night", "desert"]]); const n = root.querySelector("#n"), draw = await web(root, () => ({ vertexShader: VS("").replace("uTextureMatrix0;", "aMatrix;").replace("uTextureMatrix0*", "aMatrix*"), fragmentShader: `precision highp float;varying vec2 vT;uniform sampler2D a,b;uniform float k;float h(float x){return fract(sin(x*91.7)*437.5);}void main(){float y=floor(vT.y*22.),d=(h(y)*.7+sin(vT.y*30.)*.3)*.9+.25,e=k*(1.-k)*4.;vec2 p=vT+vec2(d*k*1.0,0),q=vT-vec2(d*(1.-k)*1.0,0);float c=smoothstep(.42,.58,k+(h(y+3.)-.5)*.55*e);gl_FragColor=mix(texture2D(a,fract(p)),texture2D(b,fract(q)),c);}`, widthSegments: 1, heightSegments: 1, uniforms: U() })); return (t) => { const k = seg(t, 0.7, 2) - seg(t, 3, 4.3); n.textContent = k > 0.5 ? "02　沙漠" : "01　夜湖"; draw((u) => { u.k.value = k; }); };
}
