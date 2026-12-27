/* N834 球窝骨架偶动画 — 确定性离线 Canvas 2D FK 联动样片（支持 16:9 与 9:16） */
AVSLook.sample("N834", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const poseMode = p.poseMode || "walk";
    const showHud = (p.showHud || "on") === "on";
    const brass = (p.armatureStyle || "brass") !== "titanium";
    const jointHi = brass ? "#F3D37E" : "#C5D2DE";
    const jointMid = brass ? "#B88E38" : "#788898";
    const jointDk = brass ? "#6B4E16" : "#3E4A56";
    const rodCol = brass ? "#C6CFD8" : "#9AA8B6";

    // 预渲染工作室背景与带均匀螺孔的铝质定格台板
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bg = bgCanvas.getContext("2d");
    const wallGrad = bg.createLinearGradient(0, 0, 0, h * 0.72);
    wallGrad.addColorStop(0, "#E4E8EC");
    wallGrad.addColorStop(1, "#C9D0D7");
    bg.fillStyle = wallGrad;
    bg.fillRect(0, 0, w, h);

    // 工作室木桌
    const deskY = tall ? h * 0.68 : h * 0.72;
    const woodGrad = bg.createLinearGradient(0, deskY, 0, h);
    woodGrad.addColorStop(0, "#B8916A");
    woodGrad.addColorStop(1, "#7F5F40");
    bg.fillStyle = woodGrad;
    bg.fillRect(0, deskY, w, h - deskY);

    // 铝质定格台板（透视梯形 + 均匀螺孔矩阵）
    const pTopY = deskY - 20 * u;
    const pBotY = h - (tall ? 140 : 62) * u;
    const topHalf = w * (tall ? 0.36 : 0.36);
    const botHalf = w * (tall ? 0.45 : 0.43);
    const plateGrad = bg.createLinearGradient(0, pTopY, 0, pBotY);
    plateGrad.addColorStop(0, "#DDE2E6");
    plateGrad.addColorStop(1, "#AEB6BE");
    bg.fillStyle = plateGrad;
    bg.beginPath();
    bg.moveTo(w * 0.5 - topHalf, pTopY);
    bg.lineTo(w * 0.5 + topHalf, pTopY);
    bg.lineTo(w * 0.5 + botHalf, pBotY);
    bg.lineTo(w * 0.5 - botHalf, pBotY);
    bg.closePath();
    bg.fill();
    bg.strokeStyle = "#7D8790";
    bg.lineWidth = Math.max(1.5, 2.5 * u);
    bg.stroke();

    // 螺孔阵列
    for (let r = 0; r < 5; r++) {
      const fr = (r + 0.65) / 5.2;
      const ry = lerp(pTopY, pBotY, fr);
      const half = lerp(topHalf, botHalf, fr) * 0.88;
      const cols = 11;
      for (let c = 0; c < cols; c++) {
        const fx = (c / (cols - 1)) * 2 - 1;
        const hx = w * 0.5 + fx * half;
        bg.fillStyle = "#525A62";
        bg.beginPath();
        bg.ellipse(hx, ry, (5.5 + fr * 2) * u, (3.2 + fr * 1.2) * u, 0, 0, Math.PI * 2);
        bg.fill();
      }
    }

    // 金属球窝与连杆基础构件
    function drawBallJoint(x, y, r) {
      const rad = Math.max(1, r);
      const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
      gr.addColorStop(0, jointHi);
      gr.addColorStop(0.55, jointMid);
      gr.addColorStop(1, jointDk);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(38,30,18,0.45)";
      g.lineWidth = Math.max(1, 1.5 * u);
      g.stroke();
    }

    function drawRod(x1, y1, x2, y2, thick, twin = false) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      if (twin) {
        for (const s of [-thick * 0.42, thick * 0.42]) {
          g.strokeStyle = "#48515B";
          g.lineWidth = Math.max(2, thick * 0.55 + 2 * u);
          g.lineCap = "round";
          g.beginPath(); g.moveTo(x1 + nx * s, y1 + ny * s); g.lineTo(x2 + nx * s, y2 + ny * s); g.stroke();
          g.strokeStyle = rodCol;
          g.lineWidth = Math.max(1.5, thick * 0.55);
          g.beginPath(); g.moveTo(x1 + nx * s, y1 + ny * s); g.lineTo(x2 + nx * s, y2 + ny * s); g.stroke();
        }
      } else {
        g.strokeStyle = "#454E58";
        g.lineWidth = thick + 3 * u;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.strokeStyle = rodCol;
        g.lineWidth = thick;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    }

    // FK 计算整套人形关节坐标
    function solveFK(rootX, rootY, sc, a) {
      const rad = (deg) => (deg * Math.PI) / 180;
      const spA = rad(a.spine);
      const pelvis = { x: rootX, y: rootY };
      const chest = { x: pelvis.x + Math.sin(spA) * 145 * sc, y: pelvis.y - Math.cos(spA) * 145 * sc };
      const neck = { x: chest.x + Math.sin(spA) * 34 * sc, y: chest.y - Math.cos(spA) * 34 * sc };
      const head = { x: neck.x + Math.sin(spA + rad(a.head)) * 42 * sc, y: neck.y - Math.cos(spA + rad(a.head)) * 42 * sc };

      const limb = (ox, oy, l1, a1, l2, a2) => {
        const t1 = rad(a1);
        const mid = { x: ox + Math.sin(t1) * l1 * sc, y: oy + Math.cos(t1) * l1 * sc };
        const t2 = t1 + rad(a2);
        const end = { x: mid.x + Math.sin(t2) * l2 * sc, y: mid.y + Math.cos(t2) * l2 * sc };
        return { mid, end };
      };

      const armL = limb(chest.x - 10 * sc, chest.y + 8 * sc, 94, a.shL, 84, a.elL);
      const armR = limb(chest.x + 10 * sc, chest.y + 8 * sc, 94, a.shR, 84, a.elR);
      const legL = limb(pelvis.x - 10 * sc, pelvis.y + 12 * sc, 118, a.hipL, 112, a.kneeL);
      const legR = limb(pelvis.x + 10 * sc, pelvis.y + 12 * sc, 118, a.hipR, 112, a.kneeR);

      return { pelvis, chest, neck, head, armL, armR, legL, legR };
    }

    // 绘制精密金属球窝骨架
    function drawArmature(fk, sc) {
      // 后侧手臂与腿
      drawRod(fk.chest.x - 10 * sc, fk.chest.y + 8 * sc, fk.armL.mid.x, fk.armL.mid.y, 8 * sc, true);
      drawRod(fk.armL.mid.x, fk.armL.mid.y, fk.armL.end.x, fk.armL.end.y, 7 * sc);
      drawRod(fk.pelvis.x - 10 * sc, fk.pelvis.y + 12 * sc, fk.legL.mid.x, fk.legL.mid.y, 10 * sc, true);
      drawRod(fk.legL.mid.x, fk.legL.mid.y, fk.legL.end.x, fk.legL.end.y, 9 * sc);

      // 脊柱与肋骨金属卡块
      drawRod(fk.pelvis.x, fk.pelvis.y, fk.chest.x, fk.chest.y, 14 * sc, true);
      drawRod(fk.chest.x, fk.chest.y, fk.neck.x, fk.neck.y, 9 * sc);
      g.fillStyle = "#8C98A4";
      g.strokeStyle = "#48525C";
      g.lineWidth = Math.max(1.2, 2 * u);
      const chestAng = Math.atan2(fk.chest.x - fk.pelvis.x, -(fk.chest.y - fk.pelvis.y));
      g.save();
      g.translate(fk.chest.x, fk.chest.y + 12 * sc);
      g.rotate(chestAng);
      g.beginPath();
      g.roundRect(-24 * sc, -22 * sc, 48 * sc, 44 * sc, 8 * sc);
      g.fill();
      g.stroke();
      g.restore();

      // 骨架头颅
      g.save();
      g.translate(fk.head.x, fk.head.y);
      g.rotate(chestAng);
      g.fillStyle = "#C3CCD4";
      g.strokeStyle = "#4D5762";
      g.lineWidth = Math.max(1.5, 2.2 * u);
      g.beginPath();
      g.ellipse(0, 0, 26 * sc, 31 * sc, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = "#3E464E";
      g.beginPath(); g.arc(10 * sc, -4 * sc, Math.max(0, 6.5 * sc), 0, Math.PI * 2); g.fill();
      g.restore();

      // 前侧腿与可锁螺丝脚掌
      drawRod(fk.pelvis.x + 10 * sc, fk.pelvis.y + 12 * sc, fk.legR.mid.x, fk.legR.mid.y, 10 * sc, true);
      drawRod(fk.legR.mid.x, fk.legR.mid.y, fk.legR.end.x, fk.legR.end.y, 9 * sc);
      for (const foot of [fk.legL.end, fk.legR.end]) {
        g.fillStyle = "#95A1AD";
        g.strokeStyle = "#3F4952";
        g.lineWidth = Math.max(1.5, 2.2 * u);
        g.beginPath();
        g.roundRect(foot.x - 16 * sc, foot.y - 4 * sc, 52 * sc, 13 * sc, 4 * sc);
        g.fill();
        g.stroke();
        // 脚底定格螺钉帽
        g.fillStyle = jointMid;
        g.fillRect(foot.x + 22 * sc, foot.y - 12 * sc, 8 * sc, 8 * sc);
      }

      // 前侧手臂
      drawRod(fk.chest.x + 10 * sc, fk.chest.y + 8 * sc, fk.armR.mid.x, fk.armR.mid.y, 8 * sc, true);
      drawRod(fk.armR.mid.x, fk.armR.mid.y, fk.armR.end.x, fk.armR.end.y, 7 * sc);

      // 所有可见精密球窝关节
      drawBallJoint(fk.pelvis.x, fk.pelvis.y, 16 * sc);
      drawBallJoint(fk.chest.x, fk.chest.y, 13 * sc);
      drawBallJoint(fk.neck.x, fk.neck.y, 10 * sc);
      drawBallJoint(fk.armL.mid.x, fk.armL.mid.y, 10 * sc);
      drawBallJoint(fk.armR.mid.x, fk.armR.mid.y, 11 * sc);
      drawBallJoint(fk.legL.mid.x, fk.legL.mid.y, 12 * sc);
      drawBallJoint(fk.legR.mid.x, fk.legR.mid.y, 13 * sc);
      drawBallJoint(fk.legL.end.x, fk.legL.end.y, 10 * sc);
      drawBallJoint(fk.legR.end.x, fk.legR.end.y, 10 * sc);
      drawBallJoint(fk.armR.end.x, fk.armR.end.y, 7.5 * sc);
    }

    // 同步布艺外包人偶（镜像显示骨架外装后的稳固姿态）
    function drawClothedPuppet(fk, sc) {
      // 后腿深棕灯芯绒裤
      g.lineCap = "round";
      g.strokeStyle = "#5B4634";
      g.lineWidth = 30 * sc;
      g.beginPath();
      g.moveTo(fk.pelvis.x - 6 * sc, fk.pelvis.y + 8 * sc);
      g.lineTo(fk.legL.mid.x, fk.legL.mid.y);
      g.lineTo(fk.legL.end.x, fk.legL.end.y);
      g.stroke();

      // 后臂毛呢大衣袖
      g.strokeStyle = "#625B43";
      g.lineWidth = 26 * sc;
      g.beginPath();
      g.moveTo(fk.chest.x - 6 * sc, fk.chest.y + 10 * sc);
      g.lineTo(fk.armL.mid.x, fk.armL.mid.y);
      g.lineTo(fk.armL.end.x, fk.armL.end.y);
      g.stroke();

      // 前腿裤管与靴
      g.strokeStyle = "#70563F";
      g.lineWidth = 32 * sc;
      g.beginPath();
      g.moveTo(fk.pelvis.x + 6 * sc, fk.pelvis.y + 8 * sc);
      g.lineTo(fk.legR.mid.x, fk.legR.mid.y);
      g.lineTo(fk.legR.end.x, fk.legR.end.y);
      g.stroke();
      for (const foot of [fk.legL.end, fk.legR.end]) {
        g.fillStyle = "#483020";
        g.beginPath();
        g.roundRect(foot.x - 16 * sc, foot.y - 10 * sc, 54 * sc, 20 * sc, 8 * sc);
        g.fill();
      }

      // 人字纹毛呢大衣躯干
      const ang = Math.atan2(fk.chest.x - fk.pelvis.x, -(fk.chest.y - fk.pelvis.y));
      g.save();
      g.translate((fk.pelvis.x + fk.chest.x) * 0.5, (fk.pelvis.y + fk.chest.y) * 0.5);
      g.rotate(ang);
      g.fillStyle = "#797151";
      g.beginPath();
      g.roundRect(-36 * sc, -82 * sc, 72 * sc, 174 * sc, 20 * sc);
      g.fill();
      // 围巾
      g.fillStyle = "#9C7B5C";
      g.beginPath();
      g.roundRect(-32 * sc, -88 * sc, 64 * sc, 26 * sc, 12 * sc);
      g.fill();
      g.restore();

      // 探险家毛毡头部与护目镜
      g.save();
      g.translate(fk.head.x, fk.head.y);
      g.rotate(ang);
      g.fillStyle = "#D6A888";
      g.beginPath(); g.ellipse(0, 2 * sc, 28 * sc, 33 * sc, 0, 0, Math.PI * 2); g.fill();
      // 羊毛乱发
      g.fillStyle = "#6F533D";
      g.beginPath(); g.arc(-2 * sc, -18 * sc, Math.max(0, 30 * sc), Math.PI * 0.9, Math.PI * 2.15); g.fill();
      // 黄铜护目镜
      g.fillStyle = "#B88E38";
      g.beginPath(); g.roundRect(2 * sc, -26 * sc, 28 * sc, 18 * sc, 6 * sc); g.fill();
      g.fillStyle = "#88B4C6";
      g.beginPath(); g.arc(16 * sc, -17 * sc, Math.max(0, 6.2 * sc), 0, Math.PI * 2); g.fill();
      g.restore();

      // 前臂袖口与手套
      g.strokeStyle = "#847C5B";
      g.lineWidth = 26 * sc;
      g.beginPath();
      g.moveTo(fk.chest.x + 6 * sc, fk.chest.y + 10 * sc);
      g.lineTo(fk.armR.mid.x, fk.armR.mid.y);
      g.lineTo(fk.armR.end.x, fk.armR.end.y);
      g.stroke();
      g.fillStyle = "#D6A888";
      g.beginPath();
      g.arc(fk.armR.end.x, fk.armR.end.y, Math.max(0, 12 * sc), 0, Math.PI * 2);
      g.fill();
    }

    function computeAngles(t) {
      const k = Math.floor(t * 12 + 1e-6);
      const qt = k / 12;
      if (poseMode === "balance") {
        const s = Math.sin(qt * Math.PI * 0.8);
        return {
          spine: 10 + s * 6,
          head: -6 - s * 4,
          hipL: -6, kneeL: 4,
          hipR: 48 + s * 14, kneeR: -78 + s * 12,
          shL: -48 - s * 10, elL: -24,
          shR: 62 + s * 12, elR: -44,
        };
      }
      if (poseMode === "salute") {
        const s = 0.5 - 0.5 * Math.cos(qt * Math.PI * 0.8);
        return {
          spine: 4 + s * 6,
          head: -4 + s * 8,
          hipL: -8, kneeL: 6,
          hipR: 12, kneeR: -8,
          shL: -18 - s * 6, elL: -18,
          shR: lerp(18, 92, s), elR: lerp(-22, -108, s),
        };
      }
      // 行进摆步周期
      const wP = qt * Math.PI * 1.6;
      const stride = Math.sin(wP);
      const opp = Math.sin(wP + Math.PI);
      return {
        spine: 8 + Math.abs(stride) * 4,
        head: -4 + stride * 4,
        hipL: stride * 28,
        kneeL: stride > 0 ? -Math.abs(stride) * 14 : -Math.abs(stride) * 44,
        hipR: opp * 28,
        kneeR: opp > 0 ? -Math.abs(opp) * 14 : -Math.abs(opp) * 44,
        shL: opp * 34,
        elL: -28 - Math.max(0, opp) * 26,
        shR: stride * 34,
        elR: -28 - Math.max(0, stride) * 26,
      };
    }

    return {
      facts: () => ({ poseMode, fkJoints: 10 }),
      seek(t) {
        g.drawImage(bgCanvas, 0, 0);
        const a = computeAngles(t);
        const sc = (tall ? 1.15 : 1.24) * u;
        const baseY = pBotY - (tall ? 115 : 88) * u;

        const leftX = w * (tall ? 0.31 : 0.35);
        const rightX = w * (tall ? 0.69 : 0.65);

        // 地面投影
        g.fillStyle = "rgba(40,48,56,0.22)";
        g.beginPath(); g.ellipse(leftX + 10 * u, baseY + 6 * u, 88 * u, 16 * u, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(rightX + 10 * u, baseY + 6 * u, 88 * u, 16 * u, 0, 0, Math.PI * 2); g.fill();

        const fkL = solveFK(leftX, baseY - 224 * sc, sc, a);
        const fkR = solveFK(rightX, baseY - 224 * sc, sc, a);

        drawClothedPuppet(fkL, sc);
        drawArmature(fkR, sc);

        // 底部清晰铭牌
        g.fillStyle = "rgba(32,38,44,0.78)";
        g.beginPath(); g.roundRect(leftX - 88 * u, baseY + 26 * u, 176 * u, 36 * u, 18 * u); g.fill();
        g.beginPath(); g.roundRect(rightX - 96 * u, baseY + 26 * u, 192 * u, 36 * u, 18 * u); g.fill();
        g.fillStyle = "#F4F6F8";
        g.font = `900 ${18 * u}px "Noto Sans SC"`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("外包毛呢偶体", leftX, baseY + 44 * u);
        g.fillText("内藏球窝骨架", rightX, baseY + 44 * u);

        // 实时正运动学角度 HUD
        if (showHud) {
          const pad = 38 * u;
          g.fillStyle = "rgba(28,34,40,0.82)";
          g.beginPath();
          g.roundRect(pad, pad, 316 * u, 96 * u, 14 * u);
          g.fill();
          g.fillStyle = jointHi;
          g.font = `900 ${20 * u}px "Noto Sans SC"`;
          g.textAlign = "left";
          g.textBaseline = "top";
          g.fillText("FK 球窝关节实时锁角", pad + 18 * u, pad + 14 * u);
          g.font = `400 ${18 * u}px "Noto Sans SC"`;
          g.fillStyle = "#E6ECF0";
          g.fillText(`髋 ${Math.round(a.hipR)}°  ·  膝 ${Math.round(a.kneeR)}°  ·  肘 ${Math.round(a.elR)}°`, pad + 18 * u, pad + 52 * u);
        }
      },
    };
  },
});
