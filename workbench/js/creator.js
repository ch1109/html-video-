/** 配音与原始资料属于当前工程。两版成片的比对只使用相应的导出记录。 */
import { api, escapeHtml as esc } from "./api.js";
import { changeEvidence, clock } from "./words.js";
import { userText } from "./ui.js";

const signed = (ms) => `${ms > 0 ? "+" : ""}${ms} 毫秒`;
const note = (text) => `<p class="wz-muted">${esc(text)}</p>`;
const box = (ctx, title) => {
  ctx.openModal(title, '<section class="creator-panel" aria-live="polite">正在读取本地项目…</section>');
  return document.querySelector(".modal-dialog .creator-panel");
};

export async function voicePanel(ctx, pid) {
  const host = box(ctx, "逐句听配音");
  let data;
  try { data = await api.voiceBook(pid); }
  catch (err) { host.textContent = err.message; return; }
  if (!host.isConnected) return;
  const active = data.tracks.find((t) => t.current);
  if (!active) {
    host.textContent = "还没有配音。可在分镜页导入录音，或在对话中指定配音。";
    return;
  }
  const others = data.tracks.filter((t) => !t.current);
  const name = (t) => {
    const label = t.name.startsWith("voice-tts") ? "合成配音" : t.name.startsWith("voice-norm") ? "响度归一版" : "原始录音";
    return `${label} · ${t.sha256.slice(0, 7)}`;
  };
  const track = (t, role) => `<div class="voice-track">
    <strong>${role}</strong> <span class="wz-muted" data-user-text>${name(t)}</span>
    <audio controls preload="metadata" aria-label="${role}" src="${esc(t.url)}"></audio>
    ${t.alignment === "legacy" ? note("旧录音没有内容校验记录，句子时间仅供参考。") : ""}
    ${t.scriptMatches === false ? note("这是旧稿的录音。") : ""}
    ${t.diffCount ? `<details><summary>识别有 ${t.diffCount} 处差异，建议回听</summary>
      ${t.diffs.map((d) => userText(`原稿「${d.script || "空"}」 · 识别「${d.transcript || "空"}」`, "p")).join("")}
    </details>` : ""}
  </div>`;
  host.innerHTML = `${note("这里播放工程里的配音原声，成片的音乐和音效请在播放器里听。")}
    ${data.warnings.map((w) => `<p class="warn-note">${esc(w)}</p>`).join("")}
    ${others.length ? `<label class="voice-pick">对照录音<select class="select">
      ${others.map((t, i) => `<option value="${i}">${name(t)}</option>`).join("")}</select></label>` : ""}
    <div class="voice-tracks"></div><div class="voice-lines"></div>`;
  function draw(index) {
    const ref = others[index];
    host.querySelectorAll("audio").forEach((el) => el.pause());
    host.querySelector(".voice-tracks").innerHTML = track(active, "当前配音") + (ref ? track(ref, "对照录音") : "");
    const players = [...host.querySelectorAll("audio")];
    const list = host.querySelector(".voice-lines");
    const matched = new Map((ref?.sentences || []).filter((s) => s.currentIndex != null).map((s) => [s.currentIndex, s]));
    const row = (line, i, refOnly = false) => {
      const prior = refOnly ? line : matched.get(i);
      const offset = prior && !refOnly ? `起点 ${signed(prior.startShiftMs)} · 句尾 ${signed(prior.endShiftMs)}` : "";
      return `<div class="voice-line"><div><small>${clock(line.start)}${refOnly ? " · 仅对照录音" : ""}</small>
        ${userText(line.text, "p")}${offset ? `<small>${offset}</small>` : ""}
        ${[line, refOnly ? null : prior].map((s, n) => (s?.differences || []).map((d) =>
          `<small class="voice-check" data-user-text>${n || refOnly ? "对照" : "当前"} · 原稿「${esc(d.script)}」，识别「${esc(d.transcript || "空")}」</small>`).join("")).join("")}</div>
        <div class="voice-buttons">
          ${refOnly ? "" : `<button type="button" class="btn btn-sm" data-clip="0" data-at="${i}">听这句</button>`}
          ${prior ? `<button type="button" class="btn btn-sm" data-clip="1" data-at="${ref.sentences.indexOf(prior)}">听对照</button>` : ""}
        </div></div>`;
    };
    list.innerHTML = active.sentences.map((s, i) => row(s, i)).join("")
      + (ref?.sentences || []).filter((s) => s.currentIndex == null).map((s, i) => row(s, i, true)).join("")
      || note("还没有逐句时间，可在分镜页点击「对齐口播」。");
    let frame = 0;
    function cancel() {
      cancelAnimationFrame(frame);
      list.querySelector(".listening")?.classList.remove("listening");
    }
    players.forEach((player) => {
      player.onplay = () => players.forEach((other) => { if (other !== player) other.pause(); });
      player.onpause = () => { if (players.every((v) => v.paused)) cancel(); };
    });
    list.onclick = (event) => {
      const btn = event.target.closest("[data-clip]");
      if (!btn) return;
      cancel();
      players.forEach((p) => p.pause());
      const which = Number(btn.dataset.clip);
      const line = [active, ref][which].sentences[Number(btn.dataset.at)];
      const player = players[which];
      player.currentTime = Math.max(0, line.start - 0.06);
      btn.closest(".voice-line").classList.add("listening");
      const tick = () => {
        if (!player.isConnected || player.paused || player.currentTime >= line.end + 0.06) {
          player.pause();
          cancel();
        } else frame = requestAnimationFrame(tick);
      };
      player.play().then(() => { frame = requestAnimationFrame(tick); }).catch((err) => {
        if (err.name !== "AbortError") { cancel(); ctx.toast("无法播放这份录音", true); }
      });
    };
  }
  host.querySelector("select")?.addEventListener("change", (e) => draw(Number(e.target.value)));
  draw(0);
}

export async function evidencePanel(ctx, pid) {
  const host = box(ctx, "核对脚本和素材来源");
  let data;
  try { data = await api.evidence(pid); }
  catch (err) { host.textContent = err.message; return; }
  if (!host.isConnected) return;
  const stats = () => `已登记 ${data.lines.filter((r) => r.source).length} / ${data.lines.length} 句 · ${data.summary.flaggedWithoutSource} 句重点待核对`;
  const label = (row) => row.source ? "已登记" : row.flags.length ? "待核对" : "补来源";
  host.innerHTML = `${note(data.scope)}
    ${data.readonly ? note(data.readonly) : ""}
    <h3 class="wz-h">脚本依据</h3><p class="source-stats">${stats()}</p>
    ${data.lines.map((row, i) => `<details class="source-row" data-row="${i}">
      <summary><span>${userText(row.text)}${row.flags.length ? `<small>建议核对 · ${esc(row.flags.join("、"))}</small>` : ""}</span>
      <span class="source-status">${label(row)}</span></summary>
      ${data.readonly ? userText(row.source || "尚未登记", "p") : `<form>
        <label>来源与位置<textarea class="textarea" rows="2" maxlength="1500" required placeholder="文件名和页码、原始链接，或注明这是虚构示例">${esc(row.source)}</textarea></label>
        <button type="submit" class="btn btn-sm btn-primary">保存来源</button> <span role="status"></span>
      </form>`}</details>`).join("") || note("尚未找到已保存的口播稿。")}
    ${data.unmatched.length ? `<details><summary>已改写或移除的原句（${data.unmatched.length}）</summary>
      ${data.unmatched.map((row) => userText(`${row.text} · ${row.source}`, "p")).join("")}</details>` : ""}
    <h3 class="wz-h">分镜引用的素材</h3>
    ${data.violations.map((row) => `<p class="stuck-note">${esc(row.ref)} · ${esc(row.reason)}</p>`).join("")}
    ${data.assets.map((row) => `<div class="source-asset">${userText(row.ref, "strong")}
      <small>${esc(row.location)} · ${row.license === "commercial-ok" ? "已登记可商用" : "需核对许可 " + esc(row.license)}</small>
      ${userText(row.source || "缺少来源", "p")}${row.notes ? userText(row.notes, "p") : ""}</div>`).join("")
      || note("没有识别到分镜中的素材引用，请另行核对直接嵌入画面和声音的素材。")}`;
  host.onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const parent = form.closest("[data-row]");
    const i = Number(parent.dataset.row);
    const status = form.querySelector("[role=status]");
    const source = form.querySelector("textarea").value.trim();
    if (!source) { status.textContent = "请填写来源"; return; }
    const buttons = host.querySelectorAll("button");
    buttons.forEach((button) => { button.disabled = true; });
    try {
      data = await api.cite(pid, { lineId: data.lines[i].id, source, revision: data.revision, scriptSha256: data.scriptSha256 });
      parent.querySelector(".source-status").textContent = label(data.lines[i]);
      host.querySelector(".source-stats").textContent = stats();
      status.textContent = "已保存到本地项目";
    } catch (err) { status.textContent = err.message; }
    finally { buttons.forEach((button) => { button.disabled = false; }); }
  };
}

const diffs = new Map(); // 同一对版本只比一次；逐条确认时会重画页面
function versionDiff(pid, a, b) {
  const key = [pid, a.version, a.sha256, b.version, b.sha256].join("|");
  if (!diffs.has(key)) {
    const job = api.versionDiff(pid, a.version, b.version);
    diffs.set(key, job);
    job.catch(() => diffs.delete(key));
  }
  return diffs.get(key);
}

/** change：制作端申报的改动区间。有它就自动在后台核对，不挡住播放。 */
export function bindImpact(host, pid, a, b, seek, focusSec, change = null) {
  if (!a || !b) return;
  host.innerHTML = '<button class="btn btn-sm" type="button">检查改动范围</button>';
  const btn = host.querySelector("button");
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = "正在比对画面、声音和台词…";
    try {
      const report = await versionDiff(pid, a, b);
      if (!host.isConnected) return;
      const parts = [["画面", report.headline, report.ranges], ["声音", report.audio.text, report.audio.ranges],
        ["台词", report.speech.text, report.speech.ranges]];
      const affected = report.affectedShots.map((s) => s.title || s.shotId).join("、");
      const outside = focusSec == null || change ? [] : report.affectedShots.filter((s) =>
        focusSec < s.startSec || focusSec >= s.endSec);
      const [said, warn] = change ? changeEvidence(change, report) : [];
      host.innerHTML = `${said ? `<p class="${warn ? "warn-note" : "wz-muted"} cf-evidence" role="status">自动对比：${esc(said)}</p>` : ""}
        ${said ? '<details class="wz-qc-more"><summary>看对比明细</summary>' : ""}<div class="impact-report">
        ${affected ? `<strong>涉及镜头 · ${esc(affected)}</strong>` : ""}
        ${outside.length ? `<p class="warn-note">按新版时间，另有 ${outside.length} 个镜头在批注所在时刻之外也发生变化，请核对是否符合预期。</p>` : ""}
        ${!report.shotsMatched ? note("缺少可核对的镜头记录，按时间查找变化。") : ""}
        ${!report.videoVerified.every(Boolean) ? note("有旧版缺少文件校验记录。") : ""}
        ${parts.map(([title, text, ranges]) => `<div class="impact-part"><b>${title}</b><div>${esc(text)}
          <div class="impact-ranges">${ranges.map((r) => `<button type="button" class="wz-tc" data-impact="${Number(r.startSec)}">
            ${clock(r.startSec)}–${clock(r.endSec)} ${esc(r.kind === "timing" ? r.text + " · 句尾 " + signed(r.endShiftMs)
              : r.kind ? (r.before || "空") + " → " + (r.after || "空") : "")}</button>`).join("")}</div></div></div>`).join("")}
        ${note(report.note)}</div>${said ? "</details>" : ""}`;
      host.querySelectorAll("[data-impact]").forEach((el) => el.onclick = () => seek(Number(el.dataset.impact)));
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "重新比对";
      host.querySelector("p")?.remove();
      host.insertAdjacentHTML("beforeend", note(err.message));
    }
  };
  if (change) btn.click();
}
