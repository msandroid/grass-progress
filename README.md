# grass-progress

プロジェクトに依存せず、あらゆるリポジトリのタスク・成果物・Git履歴を **2段のGitHub芝（ヒートマップ）** として視覚化し、同時に AI コーディングエージェント向けの省トークン進捗ダイジェスト（`PROGRESS_AI.md`）を生成する軽量ツールです。

Project-agnostic visual task & progress cockpit rendered as a **2-tier GitHub contribution grass heatmap**, paired with an AI read-token-saving delta digest (`PROGRESS_AI.md`), standalone `file:///` HTML export, and an auto-recovering local server.

---

## 特長 / Features

1. **文章を読まずに一目でわかる2段ヒートマップ / Zero-Prose 2-Tier Heatmap**
   - **上段1（工程マトリクス）**: 複数プロジェクト × 各工程の完了率を5段階の芝カラー（`#161b22` 〜 `#39d353`）で一覧表示。
   - **上段2（タスク充足グリッド）**: 1タスク＝1マスのタイルで内訳をドリルダウン。確認待ち（アンバー枠）や停止・ブロック（レッド枠）を即座に識別。
   - **下段（53週×7日 GitHub芝カレンダー）**: Git コミット・ファイル更新履歴から「すべて / コード / アセット / タスク」の4指標で日々の推進力を可視化。
2. **AI の Read トークンを 95% 削減する `PROGRESS_AI.md` / AI Read-Token Saver**
   - 完了済みの大量項目を比率に圧縮し、未完了ボトルネック差分（定義ファイル・行番号付き）と直近7日モメンタムだけを約30行に凝縮して出力します。
3. **ゼロ設定スキャン ＋ `grass-progress.json` 拡張 / Zero-Config + Declarative Slots**
   - 設定ファイルなしでも `TASKS.md` / `TODO.md` / `ROADMAP.md` / `tasks/*.md` のチェックボックス（`- [ ]` / `- [x]` / `- [/]` / `- [?]` / `- [!]`）や YAML Frontmatter を自動抽出。
   - `grass-progress.json` を配置すれば、複数プロジェクトの優先度管理や、成果物ファイルの実在チェック（glob スロット充足判定）・プレビュー画像紐付けまで宣言的に定義できます。
4. **単一HTMLサーバーレス出力 ＆ 自動復旧サーバー / Serverless HTML & Keepalive Server**
   - `build`: Web サーバー不要でダブルクリック（`file:///`）だけで開ける単一ファイル `progress-dashboard.html` を出力。
   - `serve --keepalive`: ファイル更新の自動反映に加え、サーバー異常終了や応答停止時に5秒周期で自動再起動するウォッチドッグを内蔵。
5. **完全分離の日本語 / 英語モード / Strict Pure `ja` & `en` Modes**
   - 同一画面内の日英混在を排除し、100%純日本語モード（`ja`）と100%純英語モード（`en`）をワンクリックまたは `--lang` で切り替え可能。

---

## クイックスタート / Quick Start

```bash
# クローンとビルド / Clone & build
git clone https://github.com/msandroid/grass-progress.git
cd grass-progress
npm install
npm run build

# 1. 任意のリポジトリで単一HTMLとAI用ダイジェストを生成（ゼロ設定）
#    Build standalone progress-dashboard.html + PROGRESS_AI.md on any repo
node ./dist/cli/index.js build --dir /path/to/your-project

# 2. 自動復旧付きのローカルWebコックピットを起動
#    Start live auto-recovering local server on port 5180
node ./dist/cli/index.js serve --dir /path/to/your-project --port 5180 --keepalive

# 3. 設定テンプレート（grass-progress.json）の作成（任意）
#    Optional: generate starter grass-progress.json
node ./dist/cli/index.js init --dir /path/to/your-project
```

---

## Markdown タスク記法 / Supported Markdown Syntax

特別な設定なしで、既存の Markdown チェックリストをそのまま芝タイル化します。

```markdown
## バックエンド基盤
- [x] API-01 認証ミドルウェア実装        <!-- 完了 (Level 4) -->
- [/] API-02 キャッシュ層統合            <!-- 進行中: 子タスク比率で Level 1〜3 -->
  - [x] Redis アダプタ実装
  - [ ] フォールバック検証
- [?] API-03 負荷テスト結果確認          <!-- 確認待ち (アンバー枠) -->
- [!] API-04 外部決済ゲートウェイ接続    <!-- 停止・ブロック (レッド枠) -->
- [ ] API-05 監査ログ出力                <!-- 未着手 (Level 0) -->
```

また、`tasks/*.md` の YAML Frontmatter（`status: done | in_progress | review | blocked | todo`、`stage`、`title`）も自動で認識します。

---

## 設定ファイル例 / Declarative `grass-progress.json` (Optional)

複数プロジェクトの優先順位付けや、実ファイル存在によるスロット充足判定を行う場合は `grass-progress.json` を配置します。

```json
{
  "workspaceName": "My Product Suite",
  "defaultLocale": "ja",
  "projects": [
    {
      "id": "core",
      "name": "コアエンジン",
      "root": "./packages/core",
      "priority": 1,
      "taskFiles": ["TASKS.md"],
      "stages": [
        {
          "id": "impl",
          "label": "実装モジュール",
          "units": [
            {
              "id": "MOD-01",
              "title": "レンダラー基盤",
              "requiredFiles": ["src/renderer.ts", "tests/renderer.test.ts"],
              "previewFile": "docs/architecture.svg"
            }
          ]
        }
      ]
    }
  ]
}
```

---

## 作業の偏りを見る / Workload Balance

タスクが特定の作品・担当（席）・レーンに積み上がっていないかを数え、上限超えと偏りを出し、次に手を付けるとよい未着手タスクを挙げます。
Counts open work per project, seat and lane, reports caps and skew, and suggests queued tasks that spread the load.

```bash
node dist/cli/index.js balance --dir ./my-workspace            # 日本語の報告 / report
node dist/cli/index.js balance --dir ./my-workspace --json     # 機械向け / JSON
node dist/cli/index.js balance --dir ./my-workspace --strict   # 上限超えで終了コード 2 / exit 2 on overload
```

タグはタスクの行末の `[lane: code | seat: claude + agy]` と、カードの Frontmatter（`worker`、`area`、`tags: [product/x]` など）から読みます。番号付きの `1. **[完了] ID タイトル**` 形式は `orderedStatusItems: true` で読みます。
Tags come from inline `[key: value | key: a + b]` segments and from frontmatter fields and `tags: [key/value]` lists. Numbered `1. **[done] ID title**` items are read when `orderedStatusItems` is true.

```json
{
  "balance": {
    "count": "open",
    "suggestLimit": 5,
    "dimensions": {
      "seat": {
        "tagKeys": ["seat", "worker"],
        "aliases": { "antigravity": "agy" },
        "maxOpen": { "agy": 3, "*": 2 },
        "maxShare": 0.6
      },
      "lane": { "tagKeys": ["lane", "area"] }
    }
  },
  "projects": [
    {
      "id": "alpha",
      "root": "./alpha",
      "priority": 1,
      "taskFiles": ["TASKS.md"],
      "orderedStatusItems": true,
      "balance": {
        "maxOpen": 5,
        "dimensions": { "lane": { "maxOpen": { "code": 2, "asset": 1 } } }
      }
    },
    {
      "id": "beta",
      "root": "./shared-cards",
      "taskFiles": ["*.md"],
      "include": ["product:beta"],
      "balance": { "minShare": 0.3 }
    }
  ]
}
```

- `count`: `open`（未完了すべて）か `active`（着手中・確認待ち・停止だけ）。/ count all open work or only started work.
- 作品ごとの `balance` は全体の設定に上書きで重なります。/ Per-project `balance` overrides the workspace dimensions.
- `include` / `exclude` はタグで台帳を作品に分けます（`key:value`、`key:*`、`key`）。/ Split a shared ledger into projects by tag selectors.
- 動く例: `examples/balance-workspace`。/ Working example: `examples/balance-workspace`.

---

## ライセンス / License

MIT License - Copyright (c) 2026 msandroid
