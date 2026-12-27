AVSLook.sample("N1142", {
  duration: 5.0,
  create({ root, w, h, wide, tall }) {
    const { el } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0 }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");

    const cols = wide ? 68 : 46;
    const rows = wide ? 40 : 72;
    const field = new Float32Array((cols + 1) * (rows + 1));

    function heightAt(nx, ny, phase) {
      const c = Math.cos(phase), s = Math.sin(phase);
      return (
        Math.sin(nx * 4.2 + c * 1.4) * Math.cos(ny * 3.6 + s * 1.2) * 0.45 +
        Math.sin((nx * 2.7 - ny * 3.1) + s * 2.0) * 0.30 +
        Math.cos((nx * 5.8 + ny * 4.4) - c * 1.6) * 0.16 +
        Math.sin(Math.hypot(nx - 0.5, ny - 0.5) * 8.5 - phase) * 0.18
      );
    }

    function interp(x1, y1, v1, x2, y2, v2, lv) {
      const dv = v2 - v1;
      const k = Math.abs(dv) < 1e-6 ? 0.5 : (lv - v1) / dv;
      return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
    }

    return {
      duration: 5.0,
      seek(t) {
        g.fillStyle = "#0A101D";
        g.fillRect(0, 0, w, h);

        const phase = (t / 5.0) * Math.PI * 2;
        const cw = w / cols, ch = h / rows;

        for (let r = 0; r <= rows; r++) {
          for (let c = 0; c <= cols; c++) {
            field[r * (cols + 1) + c] = heightAt(c / cols, r / rows, phase);
          }
        }

        const levels = 12;
        for (let li = 0; li < levels; li++) {
          const lv = -0.82 + (li / (levels - 1)) * 1.64;
          const isMajor = li % 3 === 0;
          g.strokeStyle = isMajor ? "rgba(125,211,252,0.78)" : "rgba(56,189,248,0.28)";
          g.lineWidth = isMajor ? 2.1 : 1.05;
          g.beginPath();

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const v0 = field[r * (cols + 1) + c];
              const v1 = field[r * (cols + 1) + c + 1];
              const v2 = field[(r + 1) * (cols + 1) + c + 1];
              const v3 = field[(r + 1) * (cols + 1) + c];
              const x0 = c * cw, y0 = r * ch, x1 = x0 + cw, y1 = y0 + ch;
              const pts = [];
              if ((v0 < lv) !== (v1 < lv)) pts.push(interp(x0, y0, v0, x1, y0, v1, lv));
              if ((v1 < lv) !== (v2 < lv)) pts.push(interp(x1, y0, v1, x1, y1, v2, lv));
              if ((v2 < lv) !== (v3 < lv)) pts.push(interp(x1, y1, v2, x0, y1, v3, lv));
              if ((v3 < lv) !== (v0 < lv)) pts.push(interp(x0, y1, v3, x0, y0, v0, lv));
              if (pts.length === 2) {
                g.moveTo(pts[0][0], pts[0][1]);
                g.lineTo(pts[1][0], pts[1][1]);
              } else if (pts.length === 4) {
                g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]);
                g.moveTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]);
              }
            }
          }
          g.stroke();
        }
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", levels: 12 };
      }
    };
  }
});
