import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("部品に固定色の値が無いこと", () => {
  const srcDir = join(ROOT, "src");
  for (const name of readdirSync(srcDir)) {
    const text = readFileSync(join(srcDir, name), "utf8");
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(text), `${name} に固定色が含まれています`);
    assert.ok(!/rgb\(|rgba\(|hsl\(/.test(text), `${name} に固定色が含まれています`);
  }
});

test("すべてのJSが文法として正しいこと", () => {
  for (const name of ["src/list-filter.js", "src/numeric.js", "src/status.js"]) {
    assert.doesNotThrow(() => new vm.Script(read(name)), name);
  }
});

test("数値の動き: 目標までの計画", () => {
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.document = { documentElement: { classList: { contains: () => false } } };
  vm.createContext(sandbox);
  vm.runInContext(read("src/numeric.js"), sandbox);
  const plan = sandbox.NumParts.getAnimationPlan(23, 1075, 650);
  assert.equal(plan.from, 23);
  assert.equal(plan.to, 1075);
  assert.equal(plan.duration, 650);
  assert.ok(plan.ticks >= 1 && plan.increment >= 1);
  assert.equal(plan.from + plan.sign * plan.increment * plan.ticks >= 1075, true);
  const zero = sandbox.NumParts.getAnimationPlan(10, 10, 600);
  assert.equal(zero.delta, 0);
  assert.equal(zero.ticks, 0);
});

test("状態表示: 所要時間の書式", () => {
  const sandbox = { module: { exports: {} } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("src/status.js"), sandbox);
  const api = sandbox.module.exports;
  assert.equal(api.formatDuration(500), "500ms");
  assert.equal(api.formatDuration(1500), "1.5s");
  assert.equal(api.formatDuration(65000), "1m 5s");
  assert.equal(api.formatDuration(3661000), "1h 1m");
});

test("サンプルとチュートリアルが部品へ結び付いていること", () => {
  const index = read("docs/index.html");
  for (const page of ["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons", "decision-pending"]) {
    assert.ok(index.includes(`samples/${page}.html`), `一覧に ${page} がありません`);
    const body = read(`docs/samples/${page}.html`);
    assert.ok(body.includes("blob/main/src/"), `${page} から部品コードへ辿れません`);
    assert.ok(body.includes("../index.html"), `${page} から一覧へ戻れません`);
  }
  const tutorial = read("docs/tutorial.html");
  for (const page of ["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons", "decision-pending"]) {
    assert.ok(tutorial.includes(`samples/${page}.html`), `チュートリアルから ${page} へ辿れません`);
  }
});

test("印刷時と無効時の見た目が部品にあること", () => {
  for (const name of ["src/base.css", "src/list-filter.css", "src/status.css", "src/numeric.css", "src/icons.css", "src/decision-pending.css"]) {
    assert.ok(read(name).includes("@media print"), `${name} に印刷時の指定がありません`);
  }
  for (const name of ["src/base.css", "src/list-filter.css", "src/icons.css", "src/decision-pending.css"]) {
    assert.ok(read(name).includes(":disabled"), `${name} に押せない状態の指定がありません`);
  }
  assert.ok(read("src/status.css").includes("@media print") && read("src/status.css").includes("-webkit-text-fill-color:currentColor"),
    "状態表示の印刷時に文字が戻る指定がありません");
});

test("見本に失敗・読み込み中・空の区別・数値の端の値があること", () => {
  assert.ok(read("docs/samples/status.html").includes("失敗する例"), "状態表示に失敗する例がありません");
  assert.ok(read("docs/samples/status.html").includes("stFailBtn"), "状態表示に失敗を実行する操作がありません");
  const lf = read("docs/samples/list-filter.html");
  assert.ok(lf.includes("データが無い場合") && lf.includes("検索結果が無い場合"), "一覧でデータが無い場合と検索結果が無い場合が区別されていません");
  assert.ok(lf.includes("合わない文字で探す"), "一覧で検索結果が無い状態を実際に作る操作がありません");
  for (const page of ["cards", "table", "list-filter", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter"]) {
    assert.ok(read(`docs/samples/${page}.html`).includes("読み込んでいます") || read(`docs/samples/${page}.html`).includes("読み込み中の例"),
      `${page} に読み込み中の例がありません`);
  }
  assert.ok(read("docs/samples/cards.html").includes("uibase-error"), "カードに失敗の表示がありません");
  assert.ok(read("docs/samples/numeric-drum.html").includes('v:"0"'), "転がる数字に0の端の値がありません");
  assert.ok(read("docs/samples/numeric-flip.html").includes('v:"0"'), "反転する数字に0の端の値がありません");
  assert.ok(read("docs/samples/numeric-ring.html").includes("p:100"), "進捗リングに100%の端の値がありません");
  assert.ok(read("docs/samples/numeric-meter.html").includes("p:100") && read("docs/samples/numeric-meter.html").includes("p:0"),
    "横棒メーターに端の値がありません");
  const tutorial = read("docs/tutorial.html");
  for (const word of ["データが無い場合", "検索結果が無い場合", "読み込み中", "失敗した場合", "印刷時", "押せない状態"]) {
    assert.ok(tutorial.includes(word), `チュートリアルに ${word} の案内がありません`);
  }
});

test("公開用複製 docs/src/ が原本 src/ と一致すること", () => {
  const srcNames = readdirSync(join(ROOT, "src")).sort();
  const docNames = readdirSync(join(ROOT, "docs", "src")).sort();
  assert.deepEqual(docNames, srcNames, "docs/src/ のファイル一覧が src/ と一致しません（npm run sync:docs-parts を実行してください）");
  for (const name of srcNames) {
    assert.equal(read(`docs/src/${name}`), read(`src/${name}`), `docs/src/${name} が src/${name} と一致しません`);
  }
});

test("サンプルの読み込み参照が公開範囲（docs/）内に収まること", () => {
  const docsDir = join(ROOT, "docs");
  for (const page of ["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons"]) {
    const body = read(`docs/samples/${page}.html`);
    const refs = [...body.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, `${page} が部品を読み込んでいません`);
    for (const ref of refs) {
      const target = join(ROOT, "docs", "samples", ref);
      assert.ok(target.startsWith(docsDir), `${page} の参照 ${ref} が公開範囲（docs/）の外を指しています`);
      assert.ok(existsSync(target), `${page} の参照 ${ref} の実体がありません`);
    }
  }
});

test("サンプルが外部の資源を読み込まないこと", () => {
  const pages = ["docs/index.html", "docs/tutorial.html",
    ...["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons", "decision-pending"]
      .map((p) => `docs/samples/${p}.html`)];
  for (const page of pages) {
    const body = read(page);
    assert.ok(!/<(?:script|link|img)[^>]+(?:src|href)\s*=\s*["']https?:\/\//i.test(body), `${page} が外部の資源を読み込んでいます`);
    assert.ok(!/url\(\s*["']?https?:\/\//i.test(body), `${page} が外部の資源を参照しています`);
  }
});

test("判断待ちの一覧: 区分・内容・理由・状態・出典と、欠けた値の見せ方があること", () => {
  const body = read("docs/samples/decision-pending.html");
  const css = read("src/decision-pending.css");
  for (const word of ["区分1．利用者本人が答える必要があるもの", "区分2．作業を担当する側で決められるもの", "区分3．本人の判定そのものが測定の対象になるもの"]) {
    assert.ok(body.includes(word), `区分の見出し ${word} がありません`);
  }
  for (const word of ["内容", "なぜ判断が要るのか", "現在の状態", "出典", "判断待ち（未回答）", "回答あり・決める側の確認待ち", "保留中", "測定として記録済み", "番号付けだけ（問い未設定）"]) {
    assert.ok(body.includes(word), `判断待ちの一覧に ${word} がありません`);
  }
  // 欠けた値は「0件」や「完了」ではなく言葉で示すこと
  for (const word of ["期限の設定なし", "まだありません", "未照合"]) {
    assert.ok(body.includes(word), `欠けた値の見せ方 ${word} がありません`);
    assert.ok(css.includes("uipending-missing"), "欠けた値の印の指定が部品にありません");
  }
  assert.ok(body.includes("合成データ"), "見本が合成データであることが書かれていません");
  assert.ok(body.includes("判断待ちの件数には含みません") || body.includes("判断待ちの件数には数えません"), "番号付けだけの項目を件数から分ける説明がありません");
  // 本番の識別子や社内向けの言い回しを合成データの見本に持ち込まないこと
  for (const word of ["tower", "D-2026", "C5-0", "司令塔", "委任", "台帳"]) {
    assert.ok(!body.includes(word), `見本に固有名詞 ${word} が含まれています`);
    assert.ok(!css.includes(word), `部品に固有名詞 ${word} が含まれています`);
  }
  // 空・読み込み中・失敗と、押せない状態の例があること
  for (const word of ["項目はありません。まだ登録されていません。", "読み込んでいます。値はまだ表示されていません。", "読み込みできませんでした。もう一度お試しください。"]) {
    assert.ok(body.includes(word), `判断待ちの一覧に ${word} の例がありません`);
  }
  assert.ok(body.includes("disabled"), "押せない状態の例がありません");
  assert.ok(css.includes(":disabled"), "部品に押せない状態の指定がありません");
});
