/* N835 动作剪影清晰定姿 — 确定性离线 Canvas 2D 双联对照样片（支持 16:9 与 9:16） */
AVSLook.sample("N835", {
  duration: 5.0,
  create({ root, w, h, params: p, tall }) {
    const { el, lerp, ease, seg } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const showArc = (p.showArc || "on") === "on";
    const split = (p.layout || "split") === "split";
    const paper = p.paperTone === "ivory" ? "#F4F1E8" : "#EAE6DC";

    // 三个经过精心调校负空间的旅人剑士关键定姿（全部保持四肢与武器远离躯干）
    const poses = [
      {
        name: "① 蓄力收拢",
        hint: "重心下沉，预留爆发势能",
        offsetY: 42,
        torsoAng: -24,
        headAng: 14,
        hipL: -48, kneeL: 78,
        hipR: 34, kneeR: 54,
        shL: -116, elL: -36,
        shR: -18, elR: -76,
        umbrellaAng: -118,
        scarfWave: -0.35,
        scabbardAng: 112,
      },
      {
        name: "② 腾跃挥伞",
        hint: "四肢外展，负空间一眼可读",
        offsetY: -56,
        torsoAng: 36,
        headAng: -18,
        hipL: 58, kneeL: 88,
        hipR: -44, kneeR: 22,
        shL: -102, elL: -18,
        shR: 92, elR: -6,
        umbrellaAng: -36,
        scarfWave: 0.72,
        scabbardAng: 54,
      },
      {
        name: "③ 落地定姿",
        hint: "弓步伸展，收势保持轮廓透气",
        offsetY: 22,
        torsoAng: 18,
        headAng: -10,
        hipL: -52, kneeL: 16,
        hipR: 46, kneeR: 52,
        shL: -72, elL: -32,
        shR: 118, elR: -22,
        umbrellaAng: 10,
        scarfWave: 0.25,
        scabbardAng: 132,
      },
    ];

    function lerpPose(a, b, k) {
      const out = {};
      for (const key of Object.keys(a)) {
        if (typeof a[key] === "number") out[key] = lerp(a[key], b[key], k);
      }
      return out;
    }

    function getPoseState(t) {
      // 0.0-1.15 hold 0 -> 1.15-1.55 snap 0->1 -> 1.55-3.05 hold 1 -> 3.05-3.45 snap 1->2 -> 3.45-4.65 hold 2 -> 4.65-5.0 snap 2->0
      if (t < 1.15) return { pose: poses[0], idx: 0, moving: false };
      if (t < 1.55) return { pose: lerpPose(poses[0], poses[1], seg(t, 1.15, 1.55, ease.out5)), idx: 1, moving: true };
      if (t < 3.05) return { pose: poses[1], idx: 1, moving: false };
      if (t < 3.45) return { pose: lerpPose(poses[1], poses[2], seg(t, 3.05, 3.45, ease.out5)), idx: 2, moving: true };
      if (t < 4.65) return { pose: poses[2], idx: 2, moving: false };
      return { pose: lerpPose(poses[2], poses[0], seg(t, 4.65, 5.0, ease.io)), idx: 0, moving: true };
    }

    function solveFigure(cx, cy, sc, pose) {
      const rad = (d) => (d * Math.PI) / 180;
      const pelvis = { x: cx, y: cy + pose.offsetY * sc };
      const tA = rad(pose.torsoAng);
      const chest = { x: pelvis.x + Math.sin(tA) * 116 * sc, y: pelvis.y - Math.cos(tA) * 116 * sc };
      const head = { x: chest.x + Math.sin(tA + rad(pose.headAng)) * 56 * sc, y: chest.y - Math.cos(tA + rad(pose.headAng)) * 56 * sc };

      const limb = (ox, oy, l1, a1, l2, a2) => {
        const r1 = rad(a1);
        const mid = { x: ox + Math.sin(r1) * l1 * sc, y: oy + Math.cos(r1) * l1 * sc };
        const r2 = r1 + rad(a2);
        const end = { x: mid.x + Math.sin(r2) * l2 * sc, y: mid.y + Math.cos(r2) * l2 * sc };
        return { mid, end };
      };
      const legL = limb(pelvis.x - 10 * sc, pelvis.y, 108, pose.hipL, 102, pose.kneeL);
      const legR = limb(pelvis.x + 10 * sc, pelvis.y, 108, pose.hipR, 102, pose.kneeR);
      const armL = limb(chest.x - 12 * sc, chest.y + 8 * sc, 82, pose.shL, 76, pose.elL);
      const armR = limb(chest.x + 12 * sc, chest.y + 8 * sc, 82, pose.shR, 76, pose.elR);

      return { pelvis, chest, head, legL, legR, armL, armR, tA };
    }

    // 统一矢量形体渲染（isSil=true 渲染纯黑实心剪影，isSil=false 渲染洁净黑线稿）
    function drawCharacter(cx, cy, sc, pose, isSil, t) {
      const f = solveFigure(cx, cy, sc, pose);
      const ink = isSil ? "#0A0A0D" : "#1C1A17";
      const fill = isSil ? "#0A0A0D" : paper;
      const lw = Math.max(2, 3.2 * sc);

      g.save();
      g.lineCap = "round";
      g.lineJoin = "round";

      // 动作弧线（仅左格线稿或提示模式下显示）
      if (!isSil && showArc) {
        g.save();
        g.strokeStyle = "rgba(200,75,49,0.55)";
        g.lineWidth = Math.max(2, 4 * sc);
        g.setLineDash([12 * sc, 9 * sc]);
        g.beginPath();
        g.moveTo(f.legR.end.x - 18 * sc, f.legR.end.y + 18 * sc);
        g.quadraticCurveTo(f.pelvis.x - 42 * sc, f.chest.y + 10 * sc, f.head.x + 56 * sc, f.head.y - 46 * sc);
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }

      // 围巾飘带（远离躯干拉开负空间）
      const flutter = Math.sin(t * 5.2) * 14 * sc;
      g.beginPath();
      g.moveTo(f.chest.x - 6 * sc, f.chest.y - 12 * sc);
      g.bezierCurveTo(
        f.chest.x - 76 * sc, f.chest.y - 48 * sc + flutter,
        f.chest.x - 134 * sc, f.chest.y - 26 * sc - pose.scarfWave * 44 * sc,
        f.chest.x - 186 * sc, f.chest.y - 54 * sc - flutter * 0.8
      );
      g.lineTo(f.chest.x - 172 * sc, f.chest.y - 26 * sc - flutter * 0.5);
      g.bezierCurveTo(
        f.chest.x - 120 * sc, f.chest.y + 4 * sc - pose.scarfWave * 30 * sc,
        f.chest.x - 64 * sc, f.chest.y - 16 * sc + flutter * 0.5,
        f.chest.x + 8 * sc, f.chest.y + 8 * sc
      );
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = lw;
      g.stroke();

      // 腰间长剑剑鞘（斜伸出背部轮廓形成清楚剪影夹角）
      g.save();
      g.translate(f.pelvis.x - 18 * sc, f.pelvis.y - 14 * sc);
      g.rotate((pose.scabbardAng * Math.PI) / 180);
      g.beginPath();
      g.roundRect(-8 * sc, -142 * sc, 16 * sc, 168 * sc, 6 * sc);
      g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      // 剑柄护手
      g.fillRect(-20 * sc, 12 * sc, 40 * sc, 8 * sc);
      g.restore();

      // 肢体描绘辅助
      function drawCapsuleLimb(ox, oy, mid, end, w1, w2) {
        g.strokeStyle = ink;
        g.lineWidth = w1 + (isSil ? 0 : lw * 2);
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(mid.x, mid.y); g.stroke();
        g.lineWidth = w2 + (isSil ? 0 : lw * 2);
        g.beginPath(); g.moveTo(mid.x, mid.y); g.lineTo(end.x, end.y); g.stroke();
        if (!isSil) {
          g.strokeStyle = fill;
          g.lineWidth = w1;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(mid.x, mid.y); g.stroke();
          g.lineWidth = w2;
          g.beginPath(); g.moveTo(mid.x, mid.y); g.lineTo(end.x, end.y); g.stroke();
        }
      }

      // 后侧腿与靴子
      drawCapsuleLimb(f.pelvis.x - 10 * sc, f.pelvis.y, f.legL.mid, f.legL.end, 30 * sc, 21 * sc);
      g.fillStyle = fill; g.strokeStyle = ink; g.lineWidth = lw;
      g.beginPath(); g.roundRect(f.legL.end.x - 10 * sc, f.legL.end.y - 6 * sc, 40 * sc, 18 * sc, 8 * sc); g.fill(); g.stroke();

      // 前侧腿与靴子
      drawCapsuleLimb(f.pelvis.x + 10 * sc, f.pelvis.y, f.legR.mid, f.legR.end, 32 * sc, 22 * sc);
      g.fillStyle = fill; g.strokeStyle = ink; g.lineWidth = lw;
      g.beginPath(); g.roundRect(f.legR.end.x - 10 * sc, f.legR.end.y - 6 * sc, 42 * sc, 18 * sc, 8 * sc); g.fill(); g.stroke();

      // 后展平衡手（张开五指）
      drawCapsuleLimb(f.chest.x - 12 * sc, f.chest.y + 8 * sc, f.armL.mid, f.armL.end, 22 * sc, 17 * sc);
      const lhAng = Math.atan2(f.armL.end.y - f.armL.mid.y, f.armL.end.x - f.armL.mid.x);
      g.save();
      g.translate(f.armL.end.x, f.armL.end.y);
      g.rotate(lhAng);
      for (const fa of [-0.65, -0.3, 0, 0.3, 0.65]) {
        g.strokeStyle = ink;
        g.lineWidth = Math.max(2, 4.5 * sc);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(fa) * 20 * sc, Math.sin(fa) * 20 * sc); g.stroke();
      }
      g.restore();

      // 躯干与武士短摆衣襟
      g.save();
      g.translate((f.pelvis.x + f.chest.x) * 0.5, (f.pelvis.y + f.chest.y) * 0.5);
      g.rotate(f.tA);
      g.beginPath();
      g.moveTo(-28 * sc, -66 * sc);
      g.lineTo(28 * sc, -66 * sc);
      g.lineTo(24 * sc, 62 * sc);
      g.lineTo(-42 * sc, 78 * sc);
      g.lineTo(-32 * sc, 44 * sc);
      g.closePath();
      g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      g.restore();

      // 头部与迎风发梢
      g.save();
      g.translate(f.head.x, f.head.y);
      g.rotate(f.tA * 0.45);
      g.beginPath(); g.arc(0, 0, Math.max(0, 30 * sc), 0, Math.PI * 2);
      g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      // 利落动漫短发剪影
      g.beginPath();
      g.moveTo(-24 * sc, -8 * sc);
      g.lineTo(-44 * sc, -18 * sc);
      g.lineTo(-28 * sc, -26 * sc);
      g.lineTo(-34 * sc, -42 * sc);
      g.lineTo(-8 * sc, -36 * sc);
      g.lineTo(14 * sc, -42 * sc);
      g.lineTo(28 * sc, -20 * sc);
      g.lineTo(18 * sc, -10 * sc);
      g.closePath();
      g.fillStyle = isSil ? "#0A0A0D" : "#1C1A17";
      g.fill();
      if (!isSil) {
        g.strokeStyle = ink; g.lineWidth = lw * 0.8;
        g.beginPath(); g.moveTo(14 * sc, 2 * sc); g.lineTo(22 * sc, 2 * sc); g.stroke();
      }
      g.restore();

      // 前伸持伞手
      drawCapsuleLimb(f.chest.x + 12 * sc, f.chest.y + 8 * sc, f.armR.mid, f.armR.end, 22 * sc, 17 * sc);

      // 合拢长伞（强烈延长剪影方向感）
      g.save();
      g.translate(f.armR.end.x, f.armR.end.y);
      g.rotate((pose.umbrellaAng * Math.PI) / 180);
      g.beginPath();
      g.moveTo(-6 * sc, -26 * sc);
      g.lineTo(0, -210 * sc);
      g.lineTo(16 * sc, -26 * sc);
      g.closePath();
      g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      // 伞柄
      g.strokeStyle = ink; g.lineWidth = Math.max(2.5, 6 * sc);
      g.beginPath(); g.moveTo(5 * sc, -26 * sc); g.lineTo(5 * sc, 34 * sc); g.stroke();
      g.restore();

      g.restore();
    }

    return {
      facts: () => ({ poses: 3, split }),
      seek(t) {
        g.fillStyle = paper;
        g.fillRect(0, 0, w, h);

        const st = getPoseState(t);
        const sc = (tall ? (split ? 0.88 : 1.15) : (split ? 0.96 : 1.16)) * u;

        if (split) {
          if (tall) {
            // 竖屏上下双联
            g.strokeStyle = "rgba(40,36,30,0.22)";
            g.lineWidth = Math.max(1.5, 2.5 * u);
            g.beginPath(); g.moveTo(56 * u, h * 0.5); g.lineTo(w - 56 * u, h * 0.5); g.stroke();
            drawCharacter(w * 0.5, h * 0.27, sc, st.pose, false, t);
            drawCharacter(w * 0.5, h * 0.74, sc, st.pose, true, t);
            g.fillStyle = "#5A5348";
            g.font = `900 ${22 * u}px "Noto Sans SC"`;
            g.textAlign = "left";
            g.fillText("线稿与动作线", 56 * u, h * 0.46);
            g.fillText("纯黑实心剪影", 56 * u, h * 0.92);
          } else {
            // 横屏左右双联
            g.strokeStyle = "rgba(40,36,30,0.22)";
            g.lineWidth = Math.max(1.5, 2.5 * u);
            g.beginPath(); g.moveTo(w * 0.5, 56 * u); g.lineTo(w * 0.5, h - 56 * u); g.stroke();
            drawCharacter(w * 0.26, h * 0.53, sc, st.pose, false, t);
            drawCharacter(w * 0.75, h * 0.53, sc, st.pose, true, t);
            g.fillStyle = "#5A5348";
            g.font = `900 ${24 * u}px "Noto Sans SC"`;
            g.textAlign = "center";
            g.fillText("线稿与动作线", w * 0.25, h - 68 * u);
            g.fillText("纯黑实心剪影（负空间检验）", w * 0.75, h - 68 * u);
          }
        } else {
          drawCharacter(w * 0.5, h * 0.53, sc, st.pose, true, t);
        }

        // 顶部状态条：当前关键姿名称
        const pad = 40 * u;
        const active = poses[st.idx];
        g.fillStyle = "rgba(22,20,18,0.86)";
        g.beginPath(); g.roundRect(pad, pad, 360 * u, 52 * u, 26 * u); g.fill();
        g.fillStyle = "#F5EFE3";
        g.font = `900 ${21 * u}px "Noto Sans SC"`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(active.name, pad + 22 * u, pad + 26 * u);
        g.font = `400 ${18 * u}px "Noto Sans SC"`;
        g.fillStyle = "#E0B973";
        g.textAlign = "right";
        g.fillText(st.moving ? "过渡" : "定姿停顿", pad + 338 * u, pad + 26 * u);
      },
    };
  },
});
