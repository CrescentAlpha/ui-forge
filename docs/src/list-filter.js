/* ui-forge 部品: 一覧の検索・絞り込み・節の開閉。
   出所: 試作品の共通断片 ui-parts-shared-v1.js（2026-12-16時点）を部品として入れたもの。
   色・文字・間隔・動きの速さは呼び出し側の theme（CSS変数）で決まります。この断片は色の値を直接持ちません。 */
/* 共通断片v1：一覧の検索・絞り込み・節の開閉の復元。
 *
 * 使い方（呼び出し側が渡すもの）:
 *   - 一覧の中身: model（節と項目の配列）で渡す作り方と、すでにある画面の要素に付ける作り方が
 *     あります。どちらも中身は「範囲の識別子・見出し・説明文・種類・項目の文字」を受け取ります。
 *   - 操作する場所の要素: 範囲の選択、種類の選択、検索の入力欄、条件の要約、件数の表示。
 *   - 文面と数え方の決まり: 要約の文、件数の文、無いときの文。
 *   - 見た目の値: 色・文字・間隔・枠線・動きの速さを、設定 theme で CSS 変数として渡します。
 *     この断片は色の値を直接持ちません。
 *
 * 約束:
 *   - 状態（範囲・種類・検索の文字・節の開閉）は、この画面を開いている間だけ持ちます。
 *     保存先はありません。記録にも残しません。
 *   - 検索の文字か種類の指定がある間は、一致した項目がある節を開きます。
 *     両方を外すと、普段の開閉状態に戻します。絞り込んでも、画面の上の数字は計算し直しません。
 *   - 範囲を変えると、種類の指定は自動で外れます（検索の文字は残ります）。
 *   - 節の開閉は、ブラウザの標準の開閉部品を使うので、キーボードでも操作できます。
 *   - 動きを止める設定のときは、動きを付けない表示になります。操作はその場で効きます。
 */
(function (global) {
  "use strict";

  var VERSION = "1";

  /* 見た目の設定の名前と、渡し先の変数の名前の対応。呼び出し側は短い名前で渡せます。 */
  var THEME_VARS = {
    surface: "--uiparts-surface",
    surfaceAlt: "--uiparts-surface-alt",
    text: "--uiparts-text",
    strong: "--uiparts-strong",
    muted: "--uiparts-muted",
    border: "--uiparts-border",
    inputBorder: "--uiparts-input-border",
    accent: "--uiparts-accent",
    accentBg: "--uiparts-accent-bg",
    accentBorder: "--uiparts-accent-border",
    onAccent: "--uiparts-on-accent",
    warnBg: "--uiparts-warn-bg",
    warnBorder: "--uiparts-warn-border",
    warnText: "--uiparts-warn-text",
    font: "--uiparts-font",
    fontSize: "--uiparts-font-size",
    smallSize: "--uiparts-small-size",
    gap: "--uiparts-gap",
    padding: "--uiparts-padding",
    radius: "--uiparts-radius",
    controlHeight: "--uiparts-control-height",
    motionDuration: "--uiparts-motion-duration",
    motionEasing: "--uiparts-motion-easing"
  };

  function byId(id) {
    if (!id) return null;
    if (typeof id !== "string") return id; /* 要素そのものが渡された場合 */
    return document.getElementById(id);
  }
  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }
  function textOf(el) { return el ? el.textContent : ""; }

  function createListFilter(config) {
    config = config || {};
    var area = byId(config.area);
    var searchInput = byId(config.searchInput);
    var kindSelect = byId(config.kindSelect);
    var kindFieldset = byId(config.kindFieldset);
    var kindNote = byId(config.kindNote);
    var summaryBar = byId(config.summaryBar);
    var countBar = byId(config.countBar);
    var controlsRoot = byId(config.controlsRoot);
    if (!area || !summaryBar) {
      throw new Error("共通断片: 一覧の場所と条件の要約の置き場が必要です");
    }
    var trimQuery = config.trimQuery !== false;
    var texts = {
      kindNone: "この範囲には種類の区分がありません。そのため種類の絞り込みは置きません。",
      kindNote: "範囲を変えると、種類の絞り込みは自動で外れます。検索の文字はそのまま残ります。",
      kindEmpty: "選んでいない（全部の種類）",
      zeroActive: "この種類では条件に合う項目はありません。",
      zeroInactive: "項目はありません。",
      emptyTitle: "条件に合う項目はありませんでした。",
      resetLabel: "条件を初期に戻す",
      clearQueryLabel: "検索の文字だけ消す",
      clearScopeLabel: "範囲の絞りを外す",
      clearKindLabel: "種類の絞りを外す",
      clearQueryChipLabel: "検索の文字を消す"
    };
    if (config.texts) {
      for (var tk in config.texts) {
        if (Object.prototype.hasOwnProperty.call(config.texts, tk)) texts[tk] = config.texts[tk];
      }
    }
    var scopeLabels = config.scopeLabels || {};

    /* 状態は画面を開いている間だけ持ちます。 */
    var state = { scope: "all", kind: "", query: "" };
    var savedOpen = {};
    var lastAppliedOpen = {};
    var sections = [];

    var media = (global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)")) || null;
    function reducedMotion() {
      return !!(media && media.matches);
    }
    function markReducedMotion() {
      var on = reducedMotion();
      [document.documentElement, controlsRoot, area].forEach(function (el) {
        if (el && el.classList) el.classList.toggle("uiparts-reduced-motion", on);
      });
      return on;
    }

    function setTheme(theme) {
      if (!theme) return;
      var targets = [document.documentElement];
      if (controlsRoot) targets.push(controlsRoot);
      if (area) targets.push(area);
      Object.keys(theme).forEach(function (key) {
        var varName = THEME_VARS[key] || key;
        targets.forEach(function (el) {
          if (el && el.style && el.style.setProperty) el.style.setProperty(varName, String(theme[key]));
        });
      });
    }

    function addClass(el, name) {
      if (el && el.classList && !el.classList.contains(name)) el.classList.add(name);
    }

    function initialOpenFor(key, group) {
      if (config.initialOpen && Object.prototype.hasOwnProperty.call(config.initialOpen, key)) {
        return !!config.initialOpen[key];
      }
      if (group) {
        if (typeof group.initialOpen === "boolean") return group.initialOpen;
        if (typeof group.open === "boolean") return group.open;
      }
      return false;
    }

    /* 項目の行を作ります（model で渡された場合） */
    function buildItemEl(item) {
      var li = document.createElement("li");
      li.className = "item uiparts-item";
      var strong = document.createElement("strong");
      strong.textContent = item.name || "";
      li.appendChild(strong);
      if (item.id) {
        li.setAttribute("data-item-id", item.id);
        var idSpan = document.createElement("span");
        idSpan.className = "id uiparts-item-id";
        idSpan.textContent = item.id;
        li.appendChild(idSpan);
      }
      if (item.status) {
        var statusSpan = document.createElement("span");
        statusSpan.className = "pre uiparts-item-pre";
        statusSpan.textContent = "状態：" + item.status + "。";
        li.appendChild(statusSpan);
      }
      if (item.detail) {
        var detailSpan = document.createElement("span");
        detailSpan.className = "pre uiparts-item-pre";
        detailSpan.textContent = item.detail;
        li.appendChild(detailSpan);
      }
      return li;
    }

    function buildEmptyBox() {
      var box = document.createElement("div");
      box.className = "empty uiparts-empty";
      box.setAttribute("data-empty-box", "true");
      box.hidden = true;
      var p1 = document.createElement("p");
      p1.textContent = texts.emptyTitle;
      var p2 = document.createElement("p");
      p2.setAttribute("data-empty-text", "true");
      var p3 = document.createElement("p");
      var rb = document.createElement("button");
      rb.type = "button";
      rb.textContent = texts.resetLabel;
      rb.setAttribute("data-action", "reset");
      var cb = document.createElement("button");
      cb.type = "button";
      cb.textContent = texts.clearQueryLabel;
      cb.setAttribute("data-action", "clear-query");
      cb.style.marginLeft = "8px";
      p3.appendChild(rb);
      p3.appendChild(cb);
      box.appendChild(p1);
      box.appendChild(p2);
      box.appendChild(p3);
      return box;
    }

    /* model で渡された一覧を作ります */
    function buildFromModel(model) {
      area.innerHTML = "";
      model.forEach(function (scope) {
        var sec = document.createElement("section");
        sec.setAttribute("data-scope-section", scope.id);
        if (typeof scope.measuredTotal === "number") {
          sec.setAttribute("data-measured-total", String(scope.measuredTotal));
        }
        var h = document.createElement("h3");
        h.textContent = scope.title || scope.id;
        sec.appendChild(h);
        var cnt = document.createElement("p");
        cnt.className = "countbar uiparts-countbar";
        cnt.setAttribute("data-count-line", "true");
        sec.appendChild(cnt);
        if (scope.note) {
          var noteP = document.createElement("p");
          noteP.className = "small uiparts-note";
          noteP.textContent = scope.note;
          sec.appendChild(noteP);
        }
        sec.appendChild(buildEmptyBox());
        (scope.groups || []).forEach(function (group, groupIndex) {
          var det = document.createElement("details");
          det.className = "list-group uiparts-group";
          det.setAttribute("data-group-key", group.key);
          if (group.kind) det.setAttribute("data-kind", group.kind);
          var firstOpen = initialOpenFor(group.key, group);
          if (firstOpen) det.setAttribute("data-initial-open", "");
          var sum = document.createElement("summary");
          sum.appendChild(document.createTextNode(group.kind || group.groupName || group.title || ""));
          var cspan = document.createElement("span");
          cspan.className = "cnt uiparts-cnt";
          cspan.textContent = group.measured || "";
          sum.appendChild(cspan);
          var mspan = document.createElement("span");
          mspan.className = "small uiparts-note";
          mspan.setAttribute("data-group-count", "true");
          mspan.style.marginLeft = "8px";
          sum.appendChild(mspan);
          det.appendChild(sum);
          var body = document.createElement("div");
          body.className = "body uiparts-group-body";
          var zp = document.createElement("p");
          zp.setAttribute("data-group-zero", "true");
          zp.hidden = true;
          body.appendChild(zp);
          var ul = document.createElement("ul");
          ul.className = "items uiparts-items";
          (group.items || []).forEach(function (item) { ul.appendChild(buildItemEl(item)); });
          body.appendChild(ul);
          det.appendChild(body);
          sec.appendChild(det);
          void groupIndex;
        });
        area.appendChild(sec);
      });
    }

    /* すでにある画面の要素を読み取ります */
    function collectFromDom() {
      toArray(area.querySelectorAll("section[data-scope-section]")).forEach(function (sec) {
        var groups = toArray(sec.querySelectorAll("details[data-group-key]")).map(function (det) {
          addClass(det, "uiparts-group");
          addClass(det.querySelector(":scope > summary"), "uiparts-group-summary");
          var cnt = det.querySelector(".cnt");
          addClass(cnt, "uiparts-cnt");
          addClass(det.querySelector(".body"), "uiparts-group-body");
          addClass(det.querySelector(".items"), "uiparts-items");
          toArray(det.querySelectorAll(".id")).forEach(function (el) { addClass(el, "uiparts-item-id"); });
          toArray(det.querySelectorAll(".pre")).forEach(function (el) { addClass(el, "uiparts-item-pre"); });
          return {
            key: det.getAttribute("data-group-key"),
            kind: det.getAttribute("data-kind") || "",
            el: det,
            countEl: det.querySelector("[data-group-count]"),
            zeroEl: det.querySelector("[data-group-zero]"),
            initialOpen: det.hasAttribute("data-initial-open") || det.open,
            items: toArray(det.querySelectorAll("li.item")).map(function (li, ii) {
              addClass(li, "uiparts-item");
              return { el: li, id: li.getAttribute("data-item-id") || String(ii + 1), searchText: textOf(li) };
            })
          };
        });
        sections.push({
          id: sec.getAttribute("data-scope-section"),
          el: sec,
          measuredTotal: parseInt(sec.getAttribute("data-measured-total") || "0", 10),
          countLineEl: sec.querySelector("[data-count-line]"),
          emptyBoxEl: sec.querySelector("[data-empty-box]"),
          emptyTextEl: sec.querySelector("[data-empty-text]"),
          groups: groups
        });
      });
    }

    function collectFromModel(model) {
      sections = [];
      toArray(area.querySelectorAll("section[data-scope-section]")).forEach(function (sec) {
        var id = sec.getAttribute("data-scope-section");
        var scopeModel = null;
        model.forEach(function (s) { if (s.id === id) scopeModel = s; });
        var groups = toArray(sec.querySelectorAll("details[data-group-key]")).map(function (det, gi) {
          var gModel = scopeModel && scopeModel.groups ? scopeModel.groups[gi] : null;
          return {
            key: det.getAttribute("data-group-key"),
            kind: det.getAttribute("data-kind") || (gModel && gModel.kind) || "",
            el: det,
            countEl: det.querySelector("[data-group-count]"),
            zeroEl: det.querySelector("[data-group-zero]"),
            initialOpen: initialOpenFor(det.getAttribute("data-group-key"), gModel),
            measuredLabel: gModel ? gModel.measured : "",
            items: toArray(det.querySelectorAll("li.item")).map(function (li, ii) {
              var iModel = gModel && gModel.items ? gModel.items[ii] : null;
              var searchText = "";
              if (iModel) {
                searchText = iModel.searchText ||
                  ((iModel.name || "") + " " + (iModel.id || "") + " " + (iModel.status || "") + " " + (iModel.detail || ""));
              } else {
                searchText = textOf(li);
              }
              return { el: li, id: (iModel && iModel.id) || li.getAttribute("data-item-id") || String(ii + 1), searchText: searchText };
            })
          };
        });
        sections.push({
          id: id,
          label: scopeModel ? (scopeModel.title || scopeModel.id) : id,
          title: scopeModel ? scopeModel.title : id,
          totalLabel: scopeModel ? scopeModel.totalLabel : null,
          el: sec,
          measuredTotal: parseInt(sec.getAttribute("data-measured-total") || "0", 10),
          countLineEl: sec.querySelector("[data-count-line]"),
          emptyBoxEl: sec.querySelector("[data-empty-box]"),
          emptyTextEl: sec.querySelector("[data-empty-text]"),
          groups: groups
        });
      });
    }

    function scopeLabel(id) {
      if (id === "all") return "すべて";
      if (scopeLabels[id]) return scopeLabels[id];
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].id === id) return sections[i].label || sections[i].title || id;
      }
      return id;
    }
    function activeFilter() { return state.query !== "" || state.kind !== ""; }

    function summaryText() {
      var parts = ["範囲：" + scopeLabel(state.scope)];
      if (state.kind !== "") parts.push("種類：" + state.kind);
      if (state.query !== "") parts.push("検索の文字：「" + state.query + "」");
      return "今の条件： " + parts.join("／");
    }

    function defaultCountText(visible, listed, measured) {
      if (config.formatCountText) return config.formatCountText(visible, listed, measured);
      if (listed === measured) return "今見えている" + visible + "件／全部" + measured + "件";
      return "今見えている" + visible + "件（表示できる要約は" + listed + "件）／出典の合計は" + measured + "件";
    }
    function countLineFor(section, visible, listed) {
      var info = {
        id: section.id, label: scopeLabel(section.id), title: section.title || null,
        totalLabel: section.totalLabel || null,
        visible: visible, listed: listed, measured: section.measuredTotal
      };
      if (config.formatCountLine) return config.formatCountLine(info);
      return defaultCountText(visible, listed, section.measuredTotal);
    }
    function totalPartFor(section, visible, listed) {
      var info = {
        id: section.id, label: scopeLabel(section.id), title: section.title || null,
        totalLabel: section.totalLabel || null,
        visible: visible, listed: listed, measured: section.measuredTotal
      };
      if (config.formatTotalPart) return config.formatTotalPart(info);
      return scopeLabel(section.id) + "：" + countLineFor(section, visible, listed);
    }
    function emptyTextFor(section, listed) {
      var info = {
        id: section.id, label: scopeLabel(section.id), title: section.title || null,
        totalLabel: section.totalLabel || null,
        visible: 0, listed: listed, measured: section.measuredTotal,
        summary: summaryText()
      };
      if (config.formatEmptyText) return config.formatEmptyText(info);
      return summaryText() + "　／　" + defaultCountText(0, listed, section.measuredTotal) +
        "。データが無いわけではありません。条件が厳しすぎるだけです。";
    }

    function itemMatches(item, kind) {
      if (state.kind !== "" && kind !== state.kind) return false;
      if (state.query !== "") {
        if (item.searchText.toLowerCase().indexOf(state.query.toLowerCase()) === -1) return false;
      }
      return true;
    }

    function visibleSections() {
      if (state.scope === "all") return sections;
      return sections.filter(function (s) { return s.id === state.scope; });
    }

    function buildKindOptions() {
      if (!kindSelect) return;
      var kinds = [];
      visibleSections().forEach(function (sec) {
        sec.groups.forEach(function (g) {
          if (g.kind && kinds.indexOf(g.kind) === -1) kinds.push(g.kind);
        });
      });
      kindSelect.innerHTML = "";
      if (kinds.length === 0) {
        kindSelect.style.display = "none";
        if (kindFieldset) kindFieldset.setAttribute("aria-hidden", "true");
        if (kindNote) kindNote.textContent = texts.kindNone;
        state.kind = "";
        return;
      }
      kindSelect.style.display = "";
      if (kindFieldset) kindFieldset.removeAttribute("aria-hidden");
      if (kindNote) kindNote.textContent = texts.kindNote;
      var opt0 = document.createElement("option");
      opt0.value = "";
      opt0.textContent = texts.kindEmpty;
      kindSelect.appendChild(opt0);
      kinds.forEach(function (k) {
        var o = document.createElement("option");
        o.value = k;
        o.textContent = k;
        kindSelect.appendChild(o);
      });
      if (kinds.indexOf(state.kind) === -1) state.kind = "";
      kindSelect.value = state.kind;
    }

    function renderSummaryBar() {
      summaryBar.textContent = "";
      addClass(summaryBar, "uiparts-summarybar");
      var span = document.createElement("span");
      span.textContent = summaryText() + "　";
      summaryBar.appendChild(span);
      function chip(label, what) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chip uiparts-chip";
        b.textContent = label;
        b.setAttribute("data-clear", what);
        summaryBar.appendChild(b);
      }
      if (state.scope !== "all") chip(texts.clearScopeLabel, "scope");
      if (state.kind !== "") chip(texts.clearKindLabel, "kind");
      if (state.query !== "") chip(texts.clearQueryChipLabel, "query");
    }

    function apply() {
      buildKindOptions();
      renderSummaryBar();
      var totals = [];
      var grandVisible = 0;
      var grandListed = 0;
      sections.forEach(function (sec) {
        var inScope = (state.scope === "all" || state.scope === sec.id);
        sec.el.style.display = inScope ? "" : "none";
        var scopeVisible = 0;
        var scopeListed = 0;
        sec.groups.forEach(function (g) {
          var match = 0;
          g.items.forEach(function (item) {
            var ok = inScope && itemMatches(item, g.kind);
            item.el.style.display = ok ? "" : "none";
            if (ok) match++;
          });
          scopeVisible += match;
          scopeListed += g.items.length;
          if (g.countEl) {
            g.countEl.textContent = activeFilter()
              ? (g.items.length + "件中" + match + "件が一致")
              : (g.items.length + "件");
          }
          if (g.zeroEl) {
            var showZero = activeFilter() && match === 0 && inScope;
            g.zeroEl.hidden = !showZero;
            g.zeroEl.style.display = showZero ? "" : "none";
            if (showZero) g.zeroEl.textContent = texts.zeroActive;
            else if (g.items.length === 0) g.zeroEl.textContent = texts.zeroInactive;
          }
          var effOpen;
          if (!inScope) effOpen = !!savedOpen[g.key];
          else if (activeFilter()) effOpen = match > 0;
          else effOpen = !!savedOpen[g.key];
          g.el.open = effOpen;
          lastAppliedOpen[g.key] = effOpen;
        });
        if (inScope) {
          grandVisible += scopeVisible;
          grandListed += scopeListed;
          totals.push(totalPartFor(sec, scopeVisible, scopeListed));
        }
        if (sec.countLineEl) sec.countLineEl.textContent = countLineFor(sec, scopeVisible, scopeListed);
        if (sec.emptyBoxEl) {
          var showEmpty = inScope && activeFilter() && scopeVisible === 0 && scopeListed > 0;
          sec.emptyBoxEl.hidden = !showEmpty;
          sec.emptyBoxEl.style.display = showEmpty ? "" : "none";
          if (showEmpty && sec.emptyTextEl) sec.emptyTextEl.textContent = emptyTextFor(sec, scopeListed);
        }
      });
      if (countBar) {
        countBar.textContent = "表示の合計（分母ではありません）：" + totals.join("　／　") +
          "　｜　今見えている項目は全部で" + grandVisible + "件／表示できる項目は全部で" + grandListed + "件";
      }
      markReducedMotion();
      if (typeof config.onChange === "function") {
        try { config.onChange(getState()); } catch (e) { /* 呼び出し側の都合で止めない */ }
      }
    }

    function setRadioScope(v) {
      if (!config.scopeRadioName) return;
      toArray(document.querySelectorAll('input[name="' + config.scopeRadioName + '"]')).forEach(function (r) {
        r.checked = (r.value === v);
      });
    }

    function resetSavedOpen() {
      sections.forEach(function (sec) {
        sec.groups.forEach(function (g) { savedOpen[g.key] = g.initialOpen; });
      });
    }

    function resetAll() {
      state.scope = "all";
      state.kind = "";
      state.query = "";
      if (searchInput) searchInput.value = "";
      resetSavedOpen();
      setRadioScope("all");
      apply();
    }

    function clearOne(what) {
      if (what === "scope") { state.scope = "all"; state.kind = ""; setRadioScope("all"); }
      if (what === "kind") { state.kind = ""; }
      if (what === "query") {
        state.query = "";
        if (searchInput) searchInput.value = "";
      }
      apply();
      if (what === "query" && searchInput) searchInput.focus();
    }

    function getState() {
      var visible = 0;
      var listed = 0;
      var openGroups = [];
      sections.forEach(function (sec) {
        sec.groups.forEach(function (g) {
          if (g.el.open) openGroups.push(g.key);
          if (sec.el.style.display === "none") return;
          g.items.forEach(function (item) {
            listed++;
            if (item.el.style.display !== "none") visible++;
          });
        });
      });
      var savedCopy = {};
      Object.keys(savedOpen).forEach(function (k) { savedCopy[k] = savedOpen[k]; });
      return {
        scope: state.scope,
        kind: state.kind,
        query: state.query,
        reducedMotion: reducedMotion(),
        visibleItems: visible,
        listedItems: listed,
        openGroups: openGroups,
        savedOpen: savedCopy,
        summaryText: summaryText(),
        countText: countBar ? countBar.textContent : ""
      };
    }

    /* 操作の受け取り */
    if (config.scopeRadioName) {
      toArray(document.querySelectorAll('input[name="' + config.scopeRadioName + '"]')).forEach(function (r) {
        r.addEventListener("change", function () {
          if (!r.checked) return;
          state.scope = r.value;
          state.kind = "";
          apply();
        });
      });
    }
    if (kindSelect) {
      kindSelect.addEventListener("change", function (e) {
        state.kind = e.target.value;
        apply();
      });
    }
    if (searchInput) {
      searchInput.addEventListener("input", function (e) {
        var v = e.target.value;
        state.query = trimQuery ? v.trim() : v;
        apply();
      });
    }
    var resetBtn = byId(config.resetButton);
    if (resetBtn) resetBtn.addEventListener("click", function () { resetAll(); });

    function withinScope(el) {
      if (!el) return false;
      if (summaryBar && (el === summaryBar || summaryBar.contains(el))) return true;
      if (area && area.contains(el)) return true;
      if (controlsRoot && controlsRoot.contains(el)) return true;
      return false;
    }
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (!withinScope(t)) return;
      var act = t.getAttribute("data-action");
      if (act === "reset") { resetAll(); return; }
      if (act === "clear-query") { clearOne("query"); return; }
      var clr = t.getAttribute("data-clear");
      if (clr) clearOne(clr);
    });

    /* 節の開閉を覚えます。絞り込み中の手での開閉は覚え直さず、条件を外すと元の状態に戻ります。 */
    area.addEventListener("toggle", function (e) {
      var det = e.target;
      if (!det || !det.getAttribute) return;
      var key = det.getAttribute("data-group-key");
      if (!key) return;
      if (det.open === lastAppliedOpen[key]) return;
      lastAppliedOpen[key] = det.open;
      if (!activeFilter()) savedOpen[key] = det.open;
    }, true);

    if (media) {
      if (typeof media.addEventListener === "function") {
        media.addEventListener("change", function () { markReducedMotion(); apply(); });
      } else if (typeof media.addListener === "function") {
        media.addListener(function () { markReducedMotion(); apply(); });
      }
    }

    /* 初期化 */
    addClass(controlsRoot, "uiparts-controls");
    addClass(area, "uiparts-list");
    addClass(summaryBar, "uiparts-summarybar");
    addClass(countBar, "uiparts-countbar");
    if (config.model) {
      buildFromModel(config.model);
      collectFromModel(config.model);
    } else {
      collectFromDom();
    }
    resetSavedOpen();
    if (config.theme) setTheme(config.theme);
    markReducedMotion();
    apply();

    return {
      version: VERSION,
      apply: apply,
      reset: resetAll,
      clearOne: clearOne,
      getState: getState,
      setTheme: setTheme,
      /* 選択結果は識別子で返します（呼び出し側が業務の名前を解釈します） */
      visibleItemKeys: function () {
        var keys = [];
        sections.forEach(function (sec) {
          if (sec.el.style.display === "none") return;
          sec.groups.forEach(function (g) {
            g.items.forEach(function (item) {
              if (item.el.style.display !== "none") {
                keys.push(g.key + ":" + (item.id || item.el.getAttribute("data-item-id") || ""));
              }
            });
          });
        });
        return keys;
      }
    };
  }

  var api = { version: VERSION, createListFilter: createListFilter };
  global.UIPartsSharedV1 = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
