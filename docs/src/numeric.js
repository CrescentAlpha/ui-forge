/* ui-forge 部品: 数値の動き。統合デモv8の切り出し範囲のスクリプトを部品として入れたもの。 */
/* ==== 共通断片として切り出せる範囲（数値の動き）ここから ====
   使い方: window.NumParts.setDrum(el, "1075", "旧側の作業 1075件") のように値を渡します。
   仕組みは旧ダッシュボードの数値の動きに寄せています。
     - 目標までの計画（getAnimationPlan）: 上限時間の中で終わるよう、1回に進む幅を決めます。
     - 転がる数字: 前の桁から目標の桁まで1つずつ並べた列をずらします。
     - 反転する数字: 変わる桁だけを rotateX で裏返します（増える向きと減る向きで同じ裏返しです）。
     - 進捗リング: 割合の変数（--numparts-percent）を conic-gradient の扇形に追従させ、
       中央の数字は上限時間の中で数えます。
   色と速さと緩急はこの断片の中に固定値を持たず、呼び出し側が渡す変数（--numparts-*）と、
   画面のテーマ変数（--uiparts-*-duration / --uiparts-easing など）で決まります。
   文字は親要素のフォント設定に寄せ、外のフォントは使いません。
   動きを止める設定（prefers-reduced-motion）のときは、転がり・反転・弧の移り変わりをせず
   その場で最終形にします。状態はこの画面を開いている間だけ持ち、記録には残しません。 */
(function (global) {
  "use strict";
  var VERSION = "1";
  function prefersReduced(el) {
    if (el && el.classList && el.classList.contains("numparts-reduced-motion")) return true;
    var root = global.document && global.document.documentElement;
    if (root && root.classList && root.classList.contains("numparts-reduced-motion")) return true;
    return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function durationMs(names, el) {
    var docEl = global.document.documentElement;
    for (var i = 0; i < names.length; i++) {
      var v = "";
      if (el && global.getComputedStyle(el).getPropertyValue(names[i]).trim()) v = global.getComputedStyle(el).getPropertyValue(names[i]).trim();
      if (!v && docEl) v = global.getComputedStyle(docEl).getPropertyValue(names[i]).trim();
      var n = parseFloat(v);
      if (n > 0) return v.indexOf("ms") >= 0 ? n : n * 1000;
    }
    return 0;
  }
  function digitsOf(value) { return String(value == null ? "" : value).replace(/[^0-9]/g, ""); }
  function digitSpan(d) {
    var s = document.createElement("span");
    s.textContent = d;
    return s;
  }
  function clampNumber(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  /* 目標までの計画（純粋な計算）: 増分が大きいときは1回の幅を大きくし、上限時間内に収めます。 */
  function getAnimationPlan(from, to, maxMs) {
    var f = parseInt(from, 10); if (isNaN(f)) f = 0;
    var t = parseInt(to, 10); if (isNaN(t)) t = f;
    var delta = t - f;
    var ad = Math.abs(delta);
    var max = Number(maxMs) || 0;
    var sign = delta < 0 ? -1 : 1;
    if (!ad || !(max > 0)) return { from: f, to: t, delta: delta, duration: 0, ticks: 0, stepMs: 0, increment: 0, sign: sign };
    var maxTicks = Math.max(1, Math.round(max / 55));
    var ticks = Math.min(ad, maxTicks);
    var increment = Math.max(1, Math.ceil(ad / ticks));
    ticks = Math.ceil(ad / increment);
    return { from: f, to: t, delta: delta, duration: max, ticks: ticks, stepMs: max / ticks, increment: increment, sign: sign };
  }
  function cancelAnim(el) {
    if (!el) return;
    if (el._npRaf) { cancelAnimationFrame(el._npRaf); el._npRaf = null; }
  }
  /* 値が変わったときの枠の光り（1.025倍に拡大して戻ります）。止める設定では付けません。 */
  function pulse(el) {
    if (!el || prefersReduced(el)) return;
    var dur = durationMs(["--numparts-pulse-duration", "--uiparts-pulse-duration"], el) ; // テーマから速さが渡されないときは光りを付けません
    el.classList.remove("numparts-pulse");
    void el.offsetWidth;
    el.classList.add("numparts-pulse");
    if (el._npPulseTimer) clearTimeout(el._npPulseTimer);
    el._npPulseTimer = setTimeout(function () { el.classList.remove("numparts-pulse"); el._npPulseTimer = null; }, dur + 60);
  }
  /* 転がる数字の1回分の描画: 桁ごとに、前の数字から今の数字まで1つずつ並べた列をずらします。 */
  function renderDrumValue(el, digits, reduced, tickMs, durMs) {
    var windows = Array.prototype.slice.call(el.querySelectorAll(".numparts-drum-window"));
    function buildStrip(fromDigit, toDigit) {
      var strip = document.createElement("span");
      strip.className = "numparts-drum-strip";
      strip.setAttribute("aria-hidden", "true");
      var seq = [];
      if (reduced) { seq = [toDigit]; }
      else {
        var d = fromDigit;
        seq = [d];
        while (d !== toDigit) { d = String((Number(d) + 1) % 10); seq.push(d); }
      }
      for (var k = 0; k < seq.length; k++) strip.appendChild(digitSpan(seq[k]));
      return strip;
    }
    function placeStrip(win, strip, idx, instant) {
      var last = strip.children.length - 1;
      strip.style.transition = "none";
      strip.style.transitionDelay = "0ms";
      strip.style.transitionDuration = "";
      strip.style.transform = "translateY(0)";
      var old = win.querySelector(".numparts-drum-strip");
      if (old) win.replaceChild(strip, old); else win.appendChild(strip);
      void strip.offsetWidth;
      strip.style.transition = "";
      if (tickMs) strip.style.transitionDuration = clampNumber(tickMs, 16, 220) + "ms";
      strip.style.transitionDelay = (!tickMs && !instant) ? Math.round(idx * durMs * 0.08) + "ms" : "0ms";
      strip.style.transform = "translateY(-" + last + "em)";
    }
    if (windows.length !== digits.length) {
      el.textContent = "";
      windows = [];
      for (var i0 = 0; i0 < digits.length; i0++) {
        var win0 = document.createElement("span");
        win0.className = "numparts-drum-window";
        var strip0 = buildStrip(reduced ? digits[i0] : "0", digits[i0]);
        win0.appendChild(strip0);
        el.appendChild(win0);
        windows.push(win0);
        win0.dataset.digit = digits[i0];
      }
      if (!reduced) windows.forEach(function (win, idx) { placeStrip(win, win.querySelector(".numparts-drum-strip"), idx, false); });
      el.dataset.value = digits;
      return;
    }
    windows.forEach(function (win, idx) {
      var toDigit = digits[idx];
      var fromDigit = win.dataset.digit || toDigit;
      if (reduced || fromDigit === toDigit) {
        var stripI = buildStrip(toDigit, toDigit);
        var oldI = win.querySelector(".numparts-drum-strip");
        stripI.style.transition = "none";
        stripI.style.transform = "translateY(0)";
        if (oldI) win.replaceChild(stripI, oldI); else win.appendChild(stripI);
        win.dataset.digit = toDigit;
        return;
      }
      var strip = buildStrip(fromDigit, toDigit);
      placeStrip(win, strip, idx, false);
      win.dataset.digit = toDigit;
    });
    el.dataset.value = digits;
  }
  function setDrum(el, value, label) {
    if (!el) return false;
    var digits = digitsOf(value);
    if (!digits) return false;
    el.dataset.targetValue = digits;
    cancelAnim(el);
    pulse(el);
    var reduced = prefersReduced(el);
    var durMs = durationMs(["--numparts-roll-duration", "--uiparts-roll-duration"], el);
    var prev = parseInt(el.dataset.value, 10); if (isNaN(prev)) prev = parseInt(digits, 10);
    var target = parseInt(digits, 10);
    var plan = getAnimationPlan(prev, target, durMs);
    if (label) el.setAttribute("aria-label", label);
    el._npPlan = plan;
    if (reduced || !durMs || !plan.delta) { renderDrumValue(el, digits, true, 0, durMs); return true; }
    var start = null, lastTick = -1;
    function step(ts) {
      if (start === null) start = ts;
      var elapsed = ts - start;
      var k = Math.min(plan.ticks, Math.floor(elapsed / plan.stepMs));
      if (k !== lastTick) {
        lastTick = k;
        var v = (k >= plan.ticks) ? target : plan.from + plan.sign * plan.increment * k;
        renderDrumValue(el, String(v), false, plan.stepMs, durMs);
      }
      if (elapsed < plan.duration) { el._npRaf = requestAnimationFrame(step); }
      else { el._npRaf = null; renderDrumValue(el, digits, false, plan.stepMs, durMs); }
    }
    el._npRaf = requestAnimationFrame(step);
    return true;
  }
  /* 反転する数字の1回分の描画: 変わる桁だけを裏返します。 */
  function makeFlipDigit(digit) {
    var box = document.createElement("span");
    box.className = "numparts-flipdigit";
    box.setAttribute("aria-hidden", "true");
    box.dataset.digit = digit;
    var parts = [
      ["numparts-flip-half numparts-flip-top", "top"],
      ["numparts-flip-half numparts-flip-bottom", "bottom"],
      ["numparts-flip-leaf numparts-flip-leaf-old", "leafOld"],
      ["numparts-flip-leaf numparts-flip-leaf-new", "leafNew"]
    ];
    parts.forEach(function (p) {
      var half = document.createElement("span");
      half.className = p[0];
      half.setAttribute("data-part", p[1]);
      var num = document.createElement("span");
      num.className = "numparts-flip-num";
      num.textContent = digit;
      half.appendChild(num);
      box.appendChild(half);
    });
    return box;
  }
  function flipPart(box, name) { return box.querySelector('[data-part="' + name + '"] .numparts-flip-num'); }
  function renderFlipValue(el, digits, reduced, flipMs) {
    var boxes = Array.prototype.slice.call(el.querySelectorAll(".numparts-flipdigit"));
    if (boxes.length !== digits.length) {
      el.textContent = "";
      for (var i0 = 0; i0 < digits.length; i0++) el.appendChild(makeFlipDigit(digits[i0]));
      el.dataset.value = digits;
      return;
    }
    boxes.forEach(function (box, idx) {
      var toDigit = digits[idx];
      var fromDigit = box.dataset.digit || toDigit;
      var top = flipPart(box, "top"), bottom = flipPart(box, "bottom");
      var leafOldNum = flipPart(box, "leafOld"), leafNewNum = flipPart(box, "leafNew");
      var leafOldEl = box.querySelector(".numparts-flip-leaf-old");
      var leafNewEl = box.querySelector(".numparts-flip-leaf-new");
      top.textContent = toDigit;
      leafOldNum.textContent = fromDigit;
      leafNewNum.textContent = toDigit;
      if (flipMs) {
        leafOldEl.style.animationDuration = flipMs + "ms";
        leafNewEl.style.animationDuration = flipMs + "ms";
        leafNewEl.style.animationDelay = Math.round(flipMs / 2) + "ms";
      } else {
        leafOldEl.style.animationDuration = "";
        leafNewEl.style.animationDuration = "";
        leafNewEl.style.animationDelay = "";
      }
      if (box._npFlipTimer) { clearTimeout(box._npFlipTimer); box._npFlipTimer = null; }
      box.classList.remove("is-flipping");
      if (reduced || fromDigit === toDigit || !flipMs) {
        bottom.textContent = toDigit;
        box.dataset.digit = toDigit;
        return;
      }
      bottom.textContent = fromDigit;
      void box.offsetWidth;
      box.classList.add("is-flipping");
      box.dataset.digit = toDigit;
      box._npFlipTimer = setTimeout(function () {
        bottom.textContent = toDigit;
        box.classList.remove("is-flipping");
        leafOldEl.style.animationDuration = "";
        leafNewEl.style.animationDuration = "";
        leafNewEl.style.animationDelay = "";
        box._npFlipTimer = null;
      }, flipMs * 1.5 + 60);
    });
    el.dataset.value = digits;
  }
  function setFlip(el, value, label) {
    if (!el) return false;
    var digits = digitsOf(value);
    if (!digits) return false;
    el.dataset.targetValue = digits;
    cancelAnim(el);
    pulse(el);
    var reduced = prefersReduced(el);
    var durMs = durationMs(["--numparts-flip-duration", "--uiparts-flip-duration"], el);
    var prev = parseInt(el.dataset.value, 10); if (isNaN(prev)) prev = parseInt(digits, 10);
    var target = parseInt(digits, 10);
    var plan = getAnimationPlan(prev, target, durMs);
    if (label) el.setAttribute("aria-label", label);
    el._npPlan = plan;
    if (reduced || !durMs || !plan.delta) { renderFlipValue(el, digits, true, 0); return true; }
    var flipMs = clampNumber(plan.stepMs, 60, 450);
    var start = null, lastTick = -1;
    function step(ts) {
      if (start === null) start = ts;
      var elapsed = ts - start;
      var k = Math.min(plan.ticks, Math.floor(elapsed / plan.stepMs));
      if (k !== lastTick) {
        lastTick = k;
        var v = (k >= plan.ticks) ? target : plan.from + plan.sign * plan.increment * k;
        renderFlipValue(el, String(v), false, flipMs);
      }
      if (elapsed < plan.duration) { el._npRaf = requestAnimationFrame(step); }
      else { el._npRaf = null; renderFlipValue(el, digits, false, flipMs); }
    }
    el._npRaf = requestAnimationFrame(step);
    return true;
  }
  /* 進捗リング: 割合の変数を置くと扇形が追従し、中央の数字は上限時間の中で数えます。 */
  function setRing(wrap, percent, label) {
    if (!wrap) return false;
    var disc = wrap.querySelector(".numparts-ring-disc");
    var center = wrap.querySelector(".numparts-ring-center-value");
    var target = clampNumber(Number(percent) || 0, 0, 100);
    wrap.dataset.targetPercent = String(target);
    if (label) wrap.setAttribute("aria-label", label);
    if (disc) disc.style.setProperty("--numparts-percent", target + "%");
    cancelAnim(wrap);
    pulse(wrap);
    var reduced = prefersReduced(wrap);
    var centerMs = durationMs(["--numparts-center-count-duration", "--uiparts-center-count-duration"], wrap);
    var from = (typeof wrap._npCurrent === "number") ? wrap._npCurrent : (parseFloat(wrap.dataset.percent) || 0);
    function renderCenter(p) {
      if (center) center.textContent = String(Math.round(p)) + "%";
      wrap._npCurrent = p;
    }
    if (reduced || !centerMs || from === target) {
      renderCenter(target);
      wrap.dataset.percent = String(target);
      return true;
    }
    var start = null;
    function step(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / centerMs);
      var e = 1 - Math.pow(1 - t, 3);
      renderCenter(from + (target - from) * e);
      if (t < 1) { wrap._npRaf = requestAnimationFrame(step); }
      else { wrap._npRaf = null; wrap.dataset.percent = String(target); renderCenter(target); }
    }
    wrap._npRaf = requestAnimationFrame(step);
    return true;
  }
  /* 横棒メーター: 幅を百分率で移し変えます。読み上げ用の値も合わせます。 */
  function setMeter(wrap, percent, label) {
    if (!wrap) return false;
    var fill = wrap.querySelector(".numparts-meter-fill");
    var p = clampNumber(Number(percent) || 0, 0, 100);
    if (fill) fill.style.width = p + "%";
    wrap.setAttribute("aria-valuenow", String(Math.round(p)));
    if (label) wrap.setAttribute("aria-label", label);
    wrap.dataset.percent = String(p);
    return true;
  }
  function initOne(el) {
    if (!el || !el.dataset) return;
    if (el.hasAttribute("data-numparts-drum")) setDrum(el, el.dataset.value || "", el.getAttribute("aria-label") || "");
    if (el.hasAttribute("data-numparts-flip")) setFlip(el, el.dataset.value || "", el.getAttribute("aria-label") || "");
    if (el.hasAttribute("data-numparts-ring")) {
      var disc = el.querySelector(".numparts-ring-disc");
      var pct = parseFloat(el.dataset.percent) || 0;
      if (disc) disc.style.setProperty("--numparts-percent", pct + "%");
      el._npCurrent = pct;
    }
    if (el.hasAttribute("data-numparts-meter")) {
      var p = parseFloat(el.dataset.percent || el.getAttribute("aria-valuenow")) || 0;
      setMeter(el, p, el.getAttribute("aria-label") || "");
    }
  }
  function init(root) {
    var scope = root || global.document;
    Array.prototype.forEach.call(scope.querySelectorAll("[data-numparts-drum],[data-numparts-flip],[data-numparts-ring],[data-numparts-meter]"), initOne);
  }
  /* 動きを止める設定に途中で切り替わった場合は、進んでいる動きを最終形で止めます。 */
  if (global.matchMedia) {
    var mq = global.matchMedia("(prefers-reduced-motion: reduce)");
    var onReducedChange = function () {
      if (!mq.matches) return;
      var scope = global.document;
      Array.prototype.forEach.call(scope.querySelectorAll("[data-numparts-drum]"), function (el) { if (el.dataset.targetValue) setDrum(el, el.dataset.targetValue, el.getAttribute("aria-label") || ""); });
      Array.prototype.forEach.call(scope.querySelectorAll("[data-numparts-flip]"), function (el) { if (el.dataset.targetValue) setFlip(el, el.dataset.targetValue, el.getAttribute("aria-label") || ""); });
      Array.prototype.forEach.call(scope.querySelectorAll("[data-numparts-ring]"), function (el) { if (el.dataset.targetPercent) setRing(el, el.dataset.targetPercent, el.getAttribute("aria-label") || ""); });
    };
    if (mq.addEventListener) mq.addEventListener("change", onReducedChange);
    else if (mq.addListener) mq.addListener(onReducedChange);
  }
  global.NumParts = {
    VERSION: VERSION,
    getAnimationPlan: getAnimationPlan,
    setDrum: setDrum,
    setFlip: setFlip,
    setRing: setRing,
    setMeter: setMeter,
    init: init,
    prefersReduced: prefersReduced
  };
})(window);
