# 出所と帰属表示

このリポジトリの部品は、試作品（作業場所 `artifactshare-demo`）から切り出して入れたものです。試作品のファイルは上書きしていません。

| 部品 | ファイル | 出所 |
|---|---|---|
| 一覧の検索・絞り込み・節の開閉 | `src/list-filter.js` / `src/list-filter.css` | 共通断片 `ui-parts-shared-v1.js` / `.css`（2026-12-16 時点） |
| 静的な土台（カード・表・検索欄・開閉の節・絞り込みの置き場） | `src/base.css` | 最小部品ライブラリv1（`dashboard-minimal-parts-library-v1.html`）の部品2〜6の形 |
| 数値の動き（転がる数字・反転する数字・進捗の円弧・横棒） | `src/numeric.js` / `src/numeric.css` | 統合デモv8（`dashboard-integrated-demo-v8.html`）の「共通断片として切り出せる範囲」 |
| 状態表示（考え中・作業中・完了・失敗と光の流れ） | `src/status.js` / `src/status.css` | 統合デモv8 の状態表示の形 |
| 形が変わるアイコン | `src/icons.css` | 統合デモv8 のアイコン変形の試しの形 |

## 参考リポジトリ由来の部品について

最小部品ライブラリv1 の部品7（流れ図の段階送り）と部品8（関係追跡）は、公開リポジトリ `cathrynlavery/diagram-design`（MIT ライセンス、Copyright (c) 2025 Cathryn Lavery）から借りた作り方を含みます。図の描画は `diagram-forge` の担当であるため、この2部品は初期投入には入れていません。帰属表示と MIT ライセンス全文は試作品側に残っています（`dashboard-minimal-parts-library-v1.html` の「出典と帰属表示」）。将来この2部品を取り入れる場合は、元の帰属表示（Copyright (c) 2025 Cathryn Lavery）と MIT ライセンス全文を部品に添えてください。

## ライセンス

このリポジトリ自体は MIT ライセンスです（`LICENSE` 参照）。
