AVSLook.sample("N477", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, seg, rng } = AVSLook;
    const cfg = {"kind": "inline-validate", "title": "移动端短视频发布前即时校验", "guide": "逐项输入视频标题、话题标签与定时发布时间，填错时在输入框下方立即给出具体修改建议，按 Esc 清空。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "fields": [{"id": "video-title", "label": "封面标题", "rule": "4 到 18 个汉字", "placeholder": "例：三步搞定室内单灯布光", "example": "三步搞定室内单灯布光", "errorHint": "标题请控制在 4 到 18 字以内，避免竖屏折行遮挡画面"}, {"id": "topic-tag", "label": "主话题标签", "rule": "以 # 开头且不含空格", "placeholder": "例：#剪辑技巧", "example": "#剪辑技巧", "errorHint": "请以 # 开头并去掉标签内空格"}, {"id": "publish-time", "label": "定时发布时间", "rule": "HH:MM 24小时制", "placeholder": "例：19:30", "example": "19:30", "errorHint": "请按 24 小时制填写，例如 19:30"}]};
    const rand = rng(477);
    const pad = Math.round(Math.min(w, h) * 0.048);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.42)
    });

    const header = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    el(header, { fontSize: Math.round(fs * 1.15), fontWeight: 700 }, cfg.title);
    const badge = el(header, {
      padding: "6px 14px", borderRadius: 999, fontSize: Math.round(fs * 0.8),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const formCard = el(stage, {
      flex: 1, minHeight: 0, background: "#151D2B", border: "1.5px solid #263348",
      borderRadius: 16, padding: Math.round(pad * 0.6), boxSizing: "border-box",
      display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12
    });

    const fieldNodes = cfg.fields.map((f) => {
      const wrap = el(formCard, { display: "flex", flexDirection: "column", gap: 5 });
      const lblRow = el(wrap, { display: "flex", justifyContent: "space-between", alignItems: "center" });
      el(lblRow, { fontSize: Math.round(fs * 0.88), fontWeight: 600, color: "#E2E8F0" }, f.label);
      el(lblRow, { fontSize: Math.round(fs * 0.72), color: "#94A3B8" }, f.rule);
      const inp = el(wrap, {
        width: "100%", boxSizing: "border-box", padding: "10px 14px",
        borderRadius: 10, border: "1.5px solid #334155", background: "#0F1622",
        color: "#F8FAFC", fontSize: Math.round(fs * 0.88), outline: "none"
      }, null, "input");
      inp.placeholder = f.placeholder;
      const hint = el(wrap, { fontSize: Math.round(fs * 0.74), color: "#64748B", minHeight: Math.round(fs * 1.1) }, "等待输入");
      return { f, inp, hint };
    });

    const submitBtn = el(formCard, {
      alignSelf: "flex-end", padding: "10px 22px", borderRadius: 10,
      background: "#1E293B", border: "1px solid #334155", color: "#94A3B8",
      fontSize: Math.round(fs * 0.86), fontWeight: 700, cursor: "pointer"
    }, "提交校验");

    const stateColors = {
      idle: ["#1E293B", "#334155", "#CBD5E1"],
      hover: ["#1E3A5F", "#3B82F6", "#93C5FD"],
      dragging: ["#172554", "#60A5FA", "#BFDBFE"],
      dropped: ["#064E3B", "#10B981", "#6EE7B7"],
      error: ["#450A0A", "#EF4444", "#FCA5A5"],
      cancelled: ["#451A03", "#F59E0B", "#FCD34D"]
    };
    let curState = "idle";
    function setState(st) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg; badge.style.borderColor = bd; badge.style.color = fg;
      badge.textContent = "状态：" + st;
    }

    function checkField(fn) {
      const v = fn.inp.value.trim();
      if (!v) return "empty";
      const id = fn.f.id;
      if (id === "file-slug") return /^[a-zA-Z0-9-]+$/.test(v) ? "ok" : "err";
      if (id === "target-fps") return ["24", "30", "60"].includes(v) ? "ok" : "err";
      if (id === "bitrate-mbps") return /^\d+$/.test(v) && Number(v) >= 5 && Number(v) <= 80 ? "ok" : "err";
      if (id === "video-title") return v.length >= 4 && v.length <= 18 ? "ok" : "err";
      if (id === "topic-tag") return /^#[^\s]+$/.test(v) ? "ok" : "err";
      if (id === "publish-time") return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? "ok" : "err";
      return v.length >= 2 ? "ok" : "err";
    }

    function renderValidation() {
      let allOk = true, anyErr = false;
      fieldNodes.forEach((fn) => {
        const st = checkField(fn);
        if (st === "ok") {
          fn.inp.style.borderColor = "#10B981";
          fn.hint.style.color = "#6EE7B7";
          fn.hint.textContent = "校验通过";
        } else if (st === "err") {
          anyErr = true; allOk = false;
          fn.inp.style.borderColor = "#EF4444";
          fn.hint.style.color = "#FCA5A5";
          fn.hint.textContent = fn.f.errorHint;
        } else {
          allOk = false;
          fn.inp.style.borderColor = "#334155";
          fn.hint.style.color = "#64748B";
          fn.hint.textContent = "等待输入";
        }
      });
      submitBtn.style.background = allOk ? "#059669" : "#1E293B";
      submitBtn.style.color = allOk ? "#FFFFFF" : "#94A3B8";
      if (anyErr) setState("error");
      else if (allOk) setState("dropped");
      else setState("dragging");
    }

    fieldNodes.forEach((fn) => {
      fn.inp.addEventListener("input", renderValidation);
      fn.inp.addEventListener("focus", () => { if (curState === "idle") setState("hover"); });
    });
    submitBtn.addEventListener("click", renderValidation);
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        fieldNodes.forEach(fn => { fn.inp.value = ""; });
        renderValidation();
        setState("cancelled");
      }
    };
    window.addEventListener("keydown", onKey);

    const badSamples = ["bad file/01", "45", "120"];
    const badSamplesMob = ["太短", "剪辑 技巧", "25:99"];
    const bads = cfg.fields[0].id === "file-slug" ? badSamples : badSamplesMob;

    function seek(t) {
      if (t < 0.7) {
        fieldNodes.forEach(fn => { fn.inp.value = ""; });
        renderValidation();
        setState("idle");
      } else if (t < 1.6) {
        const k = seg(t, 0.7, 1.6);
        const ex = fieldNodes[0].f.example;
        fieldNodes[0].inp.value = ex.slice(0, Math.max(1, Math.round(ex.length * k)));
        fieldNodes[1].inp.value = "";
        fieldNodes[2].inp.value = "";
        renderValidation();
        setState("hover");
      } else if (t < 2.9) {
        fieldNodes[0].inp.value = fieldNodes[0].f.example;
        fieldNodes[1].inp.value = bads[1];
        fieldNodes[2].inp.value = "";
        renderValidation();
        setState("error");
      } else if (t < 4.0) {
        fieldNodes[0].inp.value = fieldNodes[0].f.example;
        fieldNodes[1].inp.value = fieldNodes[1].f.example;
        const ex2 = fieldNodes[2].f.example;
        const k = seg(t, 2.9, 4.0);
        fieldNodes[2].inp.value = ex2.slice(0, Math.max(1, Math.round(ex2.length * k)));
        renderValidation();
        setState("dragging");
      } else if (t < 5.1) {
        fieldNodes.forEach(fn => { fn.inp.value = fn.f.example; });
        renderValidation();
        setState("dropped");
      } else {
        fieldNodes.forEach(fn => { fn.inp.value = ""; });
        renderValidation();
        setState("cancelled");
      }
    }

    return {
      duration: 6.0,
      seek,
      destroy() { window.removeEventListener("keydown", onKey); },
      facts() { return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", kind: cfg.kind, state: curState, seed: rand() }; }
    };
  }
});
