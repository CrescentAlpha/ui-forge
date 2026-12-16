/* ui-forge 部品: 状態表示の動き。
 * 出所: 統合デモv8 の状態表示の形（8マスの点滅・参考の点字形・所要時間の表示）を部品に切り直したもの。
 * 使い方:
 *   UIStatus.createStatus({
 *     line: 要素IDまたは要素, text: 要素IDまたは要素, octant: 省略可, staticGlyph: 省略可,
 *     detail: 省略可, braille: 省略可, brailleWrap: 省略可, refreshButton: 省略可,
 *     texts: { thinking:"考え中", working:"作業中", error:"…" },
 *     steps: [ { phase:"thinking"|"working", label:"…", run:function(ctx){} } ],
 *     doneLine: ["担当の表示","対象の表示"],   // 完了後の1行（所要時間を自動で付けます）
 *     minMs: { thinking:700, working:800 }, frameMs: 100
 *   })
 * 色は持ちません。状態ごとの色と光の速さは、CSS変数（--uiparts-status-* /
 * --uiparts-shimmer-duration）で呼び出し側が渡します。状態は画面を開いている間だけ持ち、
 * 保存しません。動きを止める設定では、点滅も光の流れも止まり、静止文字になります。
 */
(function (global) {
  "use strict";
  var VERSION = "1";
  function byId(id) {
    if (!id) return null;
    return typeof id === "string" ? document.getElementById(id) : id;
  }
  /* 所要時間の書式 */
  function formatDuration(ms) {
    ms = Math.max(0, Math.floor(ms));
    if (ms < 1000) return ms + "ms";
    if (ms < 60000) return (ms / 1000).toFixed(1) + "s";
    if (ms < 3600000) return Math.floor(ms / 60000) + "m " + Math.floor(ms % 60000 / 1000) + "s";
    if (ms < 86400000) return Math.floor(ms / 3600000) + "h " + Math.floor(ms % 3600000 / 60000) + "m";
    return Math.floor(ms / 86400000) + "d " + Math.floor(ms % 86400000 / 3600000) + "h";
  }
  var MASKS = [20, 20, 20, 20, 20, 40, 40, 40, 40, 40];
  var LEVELS = [0.55, 0.85, 1, 0.85, 0.55, 0.55, 0.85, 1, 0.85, 0.55];
  var MASK_ON = { "20": [2, 4], "40": [3, 5] };
  var BRAILLE = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

  function createStatus(config) {
    config = config || {};
    var lineEl = byId(config.line), textEl = byId(config.text);
    var octEl = byId(config.octant), staticEl = byId(config.staticGlyph);
    var detailEl = byId(config.detail), brailleEl = byId(config.braille), brailleWrap = byId(config.brailleWrap);
    var refreshBtn = byId(config.refreshButton);
    if (!lineEl || !textEl) throw new Error("状態表示: 状態の行と文の置き場が必要です");
    var texts = { thinking: "考え中", working: "作業中", error: "うまくできませんでした。もう一度お試しください。" };
    if (config.texts) for (var k in config.texts) texts[k] = config.texts[k];
    var steps = config.steps || [];
    var frameMs = config.frameMs || 100;
    var minMs = config.minMs || { thinking: 700, working: 800 };
    var minMsReduced = config.minMsReduced != null ? config.minMsReduced : 200;
    var doneLine = config.doneLine || [];
    var mq = global.matchMedia ? global.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var reduced = !!(mq && mq.matches);
    var state = { phase: "thinking", running: false, startedAt: 0, finalMs: 0, stepIndex: -1, mask: -1, level: 0, lastError: null };
    var octCells = octEl ? Array.prototype.slice.call(octEl.querySelectorAll("i")) : [];
    var octTimer = null, brailleTimer = null, tickTimer = null, runToken = 0, currentLabel = "";
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function paint() { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }
    function elapsedMs() { return state.running ? (Date.now() - state.startedAt) : state.finalMs; }
    function applyOctant(mask, level) {
      state.mask = mask; state.level = level;
      var on = MASK_ON[String(mask)] || [];
      octCells.forEach(function (c, i) { c.className = on.indexOf(i) >= 0 ? "on" : ""; });
      if (octEl) octEl.style.opacity = String(level);
    }
    function setFragments(parts) { textEl.textContent = parts.filter(function (p) { return p !== ""; }).join(" · "); }
    function liveFragments() {
      var head = state.phase === "thinking" ? texts.thinking : texts.working;
      setFragments([head, currentLabel, formatDuration(elapsedMs())]);
    }
    function showStatus(phase, label) {
      state.phase = phase; currentLabel = label || "";
      lineEl.className = "uistatus-line uistatus-is-" + phase;
      if (brailleWrap) brailleWrap.style.visibility = (phase === "done" || phase === "error") ? "hidden" : "visible";
      if (phase === "thinking" || phase === "working") {
        if (reduced) { if (octEl) octEl.style.display = "none"; if (staticEl) staticEl.hidden = false; }
        else { if (octEl) octEl.style.display = ""; if (staticEl) staticEl.hidden = true; if (phase === "thinking") applyOctant(20, 0.55); }
        liveFragments();
      } else if (phase === "done") {
        if (octEl) octEl.style.display = "none"; if (staticEl) staticEl.hidden = true;
        setFragments(doneLine.concat([formatDuration(state.finalMs)]));
      } else if (phase === "error") {
        if (octEl) octEl.style.display = "none"; if (staticEl) staticEl.hidden = false;
        textEl.textContent = texts.error;
      }
      if (lineEl && lineEl.classList) lineEl.classList.toggle("uistatus-reduced-motion", reduced);
    }
    function stopOctant() { if (octTimer) { clearInterval(octTimer); octTimer = null; } }
    function startOctant() {
      stopOctant(); if (reduced || state.phase !== "working" || !octEl) return;
      var i = 0;
      function applyFrame() { applyOctant(MASKS[i], LEVELS[i]); i = (i + 1) % MASKS.length; }
      applyFrame(); octTimer = setInterval(applyFrame, frameMs);
    }
    function stopBrailleRef() { if (brailleTimer) { clearInterval(brailleTimer); brailleTimer = null; } }
    function startBrailleRef() {
      stopBrailleRef(); if (!brailleEl) return;
      brailleEl.textContent = BRAILLE[0];
      if (reduced || state.phase !== "working") return;
      var i = 0;
      brailleTimer = setInterval(function () { i = (i + 1) % BRAILLE.length; brailleEl.textContent = BRAILLE[i]; }, 80);
    }
    function stopTicker() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }
    function startTicker() { stopTicker(); tickTimer = setInterval(function () { if (state.running) liveFragments(); }, 1000); }
    function setDetail(msg) { if (detailEl) detailEl.textContent = msg; }
    if (mq) {
      var onChange = function (ev) {
        reduced = !!ev.matches;
        if (reduced) { stopOctant(); stopBrailleRef(); }
        showStatus(state.phase, currentLabel);
        if (!reduced && state.phase === "working") startOctant();
        if (!reduced) startBrailleRef();
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
    }
    function runCycle() {
      if (state.running) return Promise.resolve(false);
      var token = ++runToken;
      state.running = true; state.startedAt = Date.now(); state.finalMs = 0; state.lastError = null; state.stepIndex = -1;
      lineEl.setAttribute("aria-busy", "true");
      if (refreshBtn) refreshBtn.disabled = true;
      var ctx = {}, chain = Promise.resolve();
      steps.forEach(function (step, idx) {
        chain = chain.then(function () {
          if (token !== runToken) return;
          state.stepIndex = idx;
          showStatus(step.phase, step.label);
          if (step.phase === "working") startOctant(); else stopOctant();
          startBrailleRef();
          setDetail("段階 " + (idx + 1) + " / " + steps.length + "：" +
            (step.phase === "thinking" ? texts.thinking : texts.working) + " · " + step.label);
          var started = Date.now();
          return paint().then(function () {
            if (token !== runToken) return;
            if (typeof step.run === "function") step.run(ctx);
            var min = reduced ? minMsReduced : (minMs[step.phase] || 600);
            return sleep(Math.max(0, min - (Date.now() - started)));
          });
        });
      });
      startTicker();
      return chain.then(function () {
        if (token !== runToken) return false;
        stopOctant(); stopBrailleRef(); stopTicker();
        state.running = false; state.finalMs = Date.now() - state.startedAt;
        lineEl.setAttribute("aria-busy", "false");
        if (refreshBtn) refreshBtn.disabled = false;
        state.stepIndex = steps.length;
        showStatus("done");
        setDetail("完了しました。上の1行は「" + doneLine.join(" · ") + (doneLine.length ? " · " : "") + "所要時間」の形です。");
        return true;
      }).catch(function (err) {
        if (token !== runToken) return false;
        stopOctant(); stopBrailleRef(); stopTicker();
        state.running = false; state.lastError = String(err && err.message || err);
        lineEl.setAttribute("aria-busy", "false");
        if (refreshBtn) refreshBtn.disabled = false;
        showStatus("error");
        setDetail("記録には何も残していません。画面の文字や絞り込みはそのままです。");
        return false;
      });
    }
    if (refreshBtn) refreshBtn.addEventListener("click", function () { runCycle(); });
    return {
      version: VERSION, config: { texts: texts, steps: steps, frameMs: frameMs, minMs: minMs },
      formatDuration: formatDuration, run: runCycle, showStatus: showStatus,
      getState: function () {
        return { phase: state.phase, running: state.running, stepIndex: state.stepIndex,
          reducedMotion: reduced, durationMs: elapsedMs(), durationText: formatDuration(elapsedMs()),
          octantMask: state.mask, octantLevel: state.level,
          statusText: textEl.textContent, lastError: state.lastError };
      }
    };
  }
  var api = { version: VERSION, createStatus: createStatus, formatDuration: formatDuration };
  global.UIStatus = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
