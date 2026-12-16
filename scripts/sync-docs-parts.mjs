// docs/src/ は公開範囲（GitHub Pages の出所 /docs）から読むための複製です。
// 原本は src/ です。docs/src/ を直接編集せず、src/ を変えたらこのスクリプトで同期してください。
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DEST = join(ROOT, "docs", "src");
const checkOnly = process.argv.includes("--check");

const srcFiles = readdirSync(SRC, { withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => e.name)
  .sort();

if (checkOnly) {
  const problems = [];
  const destFiles = existsSync(DEST)
    ? readdirSync(DEST, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => e.name)
        .sort()
    : [];
  for (const name of srcFiles) {
    if (!destFiles.includes(name)) {
      problems.push(`docs/src/${name} がありません（npm run sync:docs-parts を実行してください）`);
    } else if (!readFileSync(join(SRC, name)).equals(readFileSync(join(DEST, name)))) {
      problems.push(`docs/src/${name} が src/${name} と一致しません（npm run sync:docs-parts を実行してください）`);
    }
  }
  for (const name of destFiles) {
    if (!srcFiles.includes(name)) problems.push(`docs/src/${name} は src/ に無い複製です`);
  }
  if (problems.length > 0) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log(`docs/src/ は src/ の ${srcFiles.length} ファイルと一致しています`);
} else {
  mkdirSync(DEST, { recursive: true });
  const destFiles = readdirSync(DEST, { withFileTypes: true }).filter((e) => e.isFile());
  for (const e of destFiles) {
    if (!srcFiles.includes(e.name)) rmSync(join(DEST, e.name));
  }
  for (const name of srcFiles) copyFileSync(join(SRC, name), join(DEST, name));
  console.log(`src/ の ${srcFiles.length} ファイルを docs/src/ へ複製しました`);
}
