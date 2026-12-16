import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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
  for (const page of ["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons"]) {
    assert.ok(index.includes(`samples/${page}.html`), `一覧に ${page} がありません`);
    const body = read(`docs/samples/${page}.html`);
    assert.ok(body.includes("blob/main/src/"), `${page} から部品コードへ辿れません`);
    assert.ok(body.includes("../index.html"), `${page} から一覧へ戻れません`);
  }
  const tutorial = read("docs/tutorial.html");
  for (const page of ["status", "list-filter", "cards", "table", "numeric-drum", "numeric-flip", "numeric-ring", "numeric-meter", "theme-palette", "icons"]) {
    assert.ok(tutorial.includes(`samples/${page}.html`), `チュートリアルから ${page} へ辿れません`);
  }
});
