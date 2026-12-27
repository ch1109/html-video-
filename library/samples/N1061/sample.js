AVSLook.sample("N1061", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      // Hard stepped state switching (brutalist, no soft easing)
      const activeRow = Math.floor(p * 4) % 4;
      const btnPressed = (p * 4) % 1 > 0.55;

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(Math.min(w, h) * 0.05);
      const iw = w - pad * 2;
      const ih = h - pad * 2;

      // Outer 3px pure black border
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, pad, iw, ih);

      // Top raw header bar
      const topH = Math.round(ih * 0.16);
      ctx.fillStyle = "#FFFF00";
      ctx.fillRect(pad, pad, iw, topH);
      ctx.strokeRect(pad, pad, iw, topH);

      const fs = Math.max(14, Math.round(Math.min(w, h) * 0.036));
      ctx.fillStyle = "#000000";
      ctx.font = `900 ${Math.round(fs * 1.15)}px "Courier New", Courier, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("INDEX_RAW // BRUTALIST.HTML", pad + 16, pad + topH / 2);

      // Exposed nav row
      const navY = pad + topH;
      const navH = Math.round(ih * 0.10);
      const navItems = ["[ARCHIVE]", "[MANIFEST]", "[LOGS]", "[DOWNLOAD]"];
      const nw = iw / navItems.length;
      navItems.forEach((label, i) => {
        const nx = pad + i * nw;
        ctx.fillStyle = i === 1 ? "#0000FF" : "#FFFFFF";
        ctx.fillRect(nx, navY, nw, navH);
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2;
        ctx.strokeRect(nx, navY, nw, navH);
        ctx.fillStyle = i === 1 ? "#FFFFFF" : "#0000FF";
        ctx.font = `700 ${Math.max(10, Math.round(fs * 0.62))}px "Courier New", monospace`;
        ctx.textAlign = "center";
        ctx.fillText(label, nx + nw / 2, navY + navH / 2);
      });

      // Raw data table (exposed grid lines, zero border-radius)
      const bodyY = navY + navH;
      const bodyH = ih - topH - navH;
      const tableW = wide ? Math.round(iw * 0.66) : iw;
      const tableH = wide ? bodyH : Math.round(bodyH * 0.66);
      const rows = [
        ["01", "RADIUS: 0PX", "RAW_BORDER", "ACTIVE"],
        ["02", "SHADOW: HARD 6PX", "NO_BLUR", "LOCKED"],
        ["03", "FONT: MONOSPACE", "SYSTEM_DEF", "OK"],
        ["04", "LINK: #0000FF", "UNDERLINE", "LIVE"]
      ];
      const rh = tableH / rows.length;
      rows.forEach((r, i) => {
        const ry = bodyY + i * rh;
        const sel = i === activeRow;
        ctx.fillStyle = sel ? "#FFFF00" : "#FFFFFF";
        ctx.fillRect(pad, ry, tableW, rh);
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2;
        ctx.strokeRect(pad, ry, tableW, rh);

        ctx.fillStyle = "#000000";
        ctx.font = `700 ${Math.max(11, Math.round(fs * 0.62))}px "Courier New", monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(`${r[0]}  |  ${r[1]}  |  ${r[2]}`, pad + 14, ry + rh / 2);
        ctx.textAlign = "right";
        ctx.fillStyle = sel ? "#FF0000" : "#000000";
        ctx.fillText(r[3], pad + tableW - 14, ry + rh / 2);
      });

      // Side/bottom hard-shadow CTA panel
      const sideX = wide ? pad + tableW : pad;
      const sideY = wide ? bodyY : bodyY + tableH;
      const sideW = wide ? iw - tableW : iw;
      const sideH = wide ? bodyH : bodyH - tableH;
      ctx.fillStyle = "#F0F0F0";
      ctx.fillRect(sideX, sideY, sideW, sideH);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2;
      ctx.strokeRect(sideX, sideY, sideW, sideH);

      // Hard offset shadow button
      const bw = Math.round(sideW * 0.78);
      const bh = Math.round(Math.min(sideH * 0.36, 56));
      const bx = sideX + Math.round((sideW - bw) / 2);
      const by = sideY + Math.round((sideH - bh) / 2);
      const off = btnPressed ? 2 : 7;
      ctx.fillStyle = "#000000";
      ctx.fillRect(bx + 7, by + 7, bw, bh);
      ctx.fillStyle = btnPressed ? "#FF2200" : "#FFFF00";
      ctx.fillRect(bx + (7 - off), by + (7 - off), bw, bh);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + (7 - off), by + (7 - off), bw, bh);

      ctx.fillStyle = btnPressed ? "#FFFFFF" : "#000000";
      ctx.font = `900 ${Math.max(12, Math.round(fs * 0.7))}px "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("RUN_BUILD.SH ->", bx + (7 - off) + bw / 2, by + (7 - off) + bh / 2);
    }

    draw(0);
    return { seek: draw };
  }
});
