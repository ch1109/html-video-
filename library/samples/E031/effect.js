/* E031 柱镜扫移：竖向玻璃条分条偏移背景的取样位置，光带扫过后偏移归零。只处理背景，前景文字不要放进来。
 * create({canvas, source: 图像或画布, ribs, max, ahead}) → {seek(t), pan(x, y, zoom), dispose()}
 * max 为最大位移占画宽的比例，上限 0.03；ahead=1 表示光带未到之处保持折射，0 表示只有光带附近折射。 */
AVSLook.effect("E031", {
  duration: 3,
  create({ canvas, source, ribs = 26, max = 0.03, ahead = 1, from = 0, to = 3 }) {
    const { seg, ease, lerp } = AVSLook;
    max = Math.min(0.03, max);
    const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error("这台设备不支持 WebGL，棱镜效果无法显示");
    const VS = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
    const FS = `precision highp float;varying vec2 v;uniform sampler2D s;uniform float n,mx,c,ah,on;uniform vec3 pan;uniform vec2 px;
      vec3 bg(vec2 q){q=(q-.5)/pan.z+.5+pan.xy;return texture2D(s,vec2(q.x,1.-q.y)).rgb;}
      void main(){
        float cell=v.x*n,id=floor(cell),f=fract(cell);
        float x=(id+.5)/n;
        float band=exp(-pow((x-c)/.1,2.));
        float a=on*clamp(max(band,ah*smoothstep(c-.02,c+.08,x)),0.,1.);
        float lens=(f-.5)*2.;                       // 柱面：条内左右两侧向相反方向取样
        float d=-lens*(.55+.45*lens*lens)*mx*a;     // |d| ≤ mx
        vec3 col;float ca=.12*d;                    // 轻微色散
        col.r=bg(v+vec2(d-ca,0.)).r;col.g=bg(v+vec2(d,0.)).g;col.b=bg(v+vec2(d+ca,0.)).b;
        float edge=smoothstep(0.,.06,f)*smoothstep(1.,.94,f);
        col*=mix(1.,mix(.74,1.03,edge),a);
        col+=a*.16*pow(max(0.,1.-abs(f-.2)*7.),2.); // 每条玻璃左侧一线高光
        col+=on*band*vec3(.16,.15,.13)*(1.-.5*abs(lens));
        gl_FragColor=vec4(col,1.);}`;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "p"), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    const U = Object.fromEntries(["n", "mx", "c", "ah", "on", "pan"].map((k) => [k, gl.getUniformLocation(pr, k)]));
    gl.uniform1f(U.n, ribs); gl.uniform1f(U.mx, max); gl.viewport(0, 0, canvas.width, canvas.height);
    let P = [0, 0, 1];
    return {
      max, pan(x, y, z) { P = [x, y, z]; },
      seek(t, over = {}) {
        gl.uniform1f(U.ah, over.ahead ?? ahead); gl.uniform1f(U.on, over.on ?? 1);
        gl.uniform1f(U.c, over.at ?? lerp(-0.25, 1.3, seg(t, from, to, ease.sine)));
        gl.uniform3f(U.pan, ...P);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  },
});
