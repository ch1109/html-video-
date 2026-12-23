// S15-T1.1：用语表单测（node 直接跑，由 tests/test_words_js.py 纳入 pytest）
import assert from "node:assert/strict";
import {
  CODE_RE, aspectName, blockerSentence, clock, etaText, fbState, jobName, projectState, qcSentence, renderSpanText, sceneName, spanText,
  changeEvidence, taskState, timingText, ver, verNum,
} from "../workbench/js/words.js";

assert.equal(ver("v002"), "第 2 版");
assert.equal(verNum("v010"), 10);
assert.equal(sceneName("SC02"), "第 2 幕");
assert.equal(sceneName("开场"), "开场");
assert.equal(aspectName(1080, 1920), "竖屏 9:16");
assert.equal(aspectName(1920, 1080), "横屏 16:9");
assert.equal(clock(65.3), "1:05.3");
assert.deepEqual(projectState({ status: "awaiting_review" }), ["做好了，等你看", "review"]);
assert.equal(projectState({ status: "awaiting_review", fixedFeedbackCount: 2 })[1], "confirm");
assert.equal(projectState({ status: "awaiting_review", sentFeedbackCount: 1 })[1], "making");
assert.equal(taskState({ status: "delivered", progress: { waitingFor: "agent" } })[0], "已提交，等待返修");
assert.equal(taskState({ status: "delivered", progress: { waitingFor: "agent", inProgressFeedbackCount: 1 } })[0], "AI 修改中");
assert.equal(projectState({ status: "awaiting_review", sentFeedbackCount: 2, inProgressFeedbackCount: 1 })[0], "AI 修改中");
assert.equal(taskState({ status: "delivered", progress: { waitingFor: "user" } })[1], "review");
assert.equal(fbState({ draft: true, status: "open" })[0], "草稿 · 待提交");
assert.equal(fbState({ status: "open" })[0], "已提交，等待接手");
assert.equal(fbState({ status: "in_progress" })[0], "AI 修改中");
assert.equal(fbState({ status: "fixed" })[1], "confirm");
assert.equal(jobName("render"), "生成视频");
assert.equal(blockerSentence({ code: "OUTPUT_CHECK_MISSING", text: "…（checks/output.json）…" }), "最新一版还没做自动检查");
assert.equal(blockerSentence({ code: "SOMETHING_NEW" }), "有一项检查没通过");
assert.match(qcSentence({ name: "edge-silence", raw: { headSec: 0.2, tailSec: 2.5 } })[0], /结尾有 2.5 秒没有声音/);
assert.ok(!/按 ?C/.test(qcSentence({ name: "first-frame", hint: "建议在播放器里按 C 设置封面" })[1]));
// 术语扫描：代号、命令、路径要能抓到；大白话不误报
for (const bad of ["STYLE-002", "SC03", "v002", "AT-30", "L5", "render", "checks/output.json", "html-director", "@1.0.0"]) {
  assert.ok(CODE_RE.test(bad), `应识别为术语：${bad}`);
}
for (const ok of ["第 2 版做好了，等你看", "竖屏 9:16 · 26 秒", "把 1 条意见交给 Agent 改", "生成视频"]) {
  assert.ok(!CODE_RE.test(ok), `不应误报：${ok}`);
}
// S16 用时与「大约还要」
assert.equal(spanText(30), "不到 1 分钟");
assert.equal(spanText(720), "12 分钟");
assert.equal(spanText(12430), "3 小时 27 分钟");
assert.equal(spanText(null), "");
assert.equal(renderSpanText(40.4), "40 秒");
assert.equal(renderSpanText(645), "11 分钟");
assert.equal(renderSpanText(0), "");
assert.equal(etaText(24), "大约还要 25 秒");
assert.equal(etaText(2), "大约还要 5 秒");
assert.equal(etaText(198), "大约还要 3 分钟");
assert.equal(timingText({ sec: 720, renderSec: 40 }), "用了 12 分钟，其中生成视频 40 秒");
assert.equal(timingText({ sec: 480, renderSec: 0 }), "用了 8 分钟");
assert.equal(timingText(null), "");
assert.equal(timingText({ sec: 20, renderSec: 0 }), "用了不到 1 分钟");
// S29-AC2.3：申报区间与逐帧对比
const part = { startSec: 0, endSec: 3 };
const rep = (o) => ({ state: "changed", frames: 300, changedFrames: 60, ranges: [{ startSec: 0, endSec: 2 }], audio: { ranges: [] },
  speech: { ranges: [] }, affectedShots: [{ title: "开场", startSec: 0, endSec: 3 }], shotsMatched: true, ...o });
assert.deepEqual(changeEvidence(part, rep()), ["这一段测到了变化，其他地方没测到。", false]);
assert.match(changeEvidence(part, rep({ ranges: [{ startSec: 5, endSec: 6 }] }))[0], /没有测到变化，请留意/);
assert.match(changeEvidence(part, rep({ changedFrames: 300 }))[0], /整片都有细微变化/);
assert.match(changeEvidence(part, rep({ affectedShots: [{ title: "结尾", startSec: 8, endSec: 10 }] }))[0], /另外还有 1 个镜头也变了：结尾/);
assert.match(changeEvidence(part, rep({ ranges: [], changedFrames: 0, audio: { ranges: [{ startSec: 1, endSec: 2 }] }, affectedShots: [] }))[0], /测到了变化/);
assert.match(changeEvidence(part, { state: "unknown", frames: null, ranges: [] })[0], /请自己对照/);
for (const ok of [timingText({ sec: 720, renderSec: 40 }), etaText(24)]) assert.ok(!CODE_RE.test(ok), ok);
console.log("words.js ok");
