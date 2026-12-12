# それでも僕は、明日の予定を考える
## ― 暮らしのギルド「つづき」の帳簿より ―

原作・監修：1TOC  
構成・執筆協力：ChatGPT（推奨表記）

## このパッケージについて

全12話・各8幕（計96幕）の本編原稿（`episodes/ep01.md` ～ `ep12.md`）と設定資料・Webブラウザ版ソースコードを収録したプロジェクトです。  
全12話の本編原稿は改変ゼロで読み込まれ、第1話「もう一度、海へ。」については **Phase 1.5.2a（Final Logic Hotfix）** として、本人の最新意思・資源利用可能性・未実行計画認可失効・セーブ意味検証・完全読了条件（全本文イベント閲覧）・再生競合保護を仕上げています。  
全12話の表現・最終文言チェックは 1TOC による最終確認待ち（`source_status: "author_review_pending"`）です。詳細は [docs/SOURCE_STATUS.md](docs/SOURCE_STATUS.md)、[IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md)、および次期計画 [docs/PHASE2_PLAN.md](docs/PHASE2_PLAN.md) を参照してください。

## 起動方法

Windows では [起動.bat](起動.bat) をダブルクリックするだけでローカルサーバー（キャッシュ抑止付き）とブラウザが自動起動します（`index.html` の `file://` 直開きはブラウザ仕様上動作しないため、`file://` で開いた場合は案内画面が表示されます）。

手動で起動する場合：

```powershell
cd tsuzuki_antigravity
# キャッシュ抑止あり（開発・動作確認推奨）
python tools/serve_nocache.py

# または標準 http.server
python -m http.server 8765 --bind 127.0.0.1
```

ブラウザで `http://127.0.0.1:8765/` を開いてください（相対パス構成のためサブディレクトリ配信にも対応しています）。

## 主な実装機能（Phase 1.5.2a）

- **物語モード（全12話・96幕）**：ADV／NVL表示切替、明示的話者／背景／立ち絵制御（第1話）、注入可能タイマー付き `PlaybackController` によるオート・既読スキップ（未読行即時停止）・入れ子モーダル一時停止＆途中復帰・連打保護、バックログ（最大1,500件）、オート／手動セーブ分離、ロード選択モーダル、厳密な完全読了判定（全幕到達＋全必須本文イベント閲覧完了＋終幕到達・未読スキップ除外）、第11・12話秘密情報（ミオ／セオ／小さな木の船）の段階解放とネタバレ防止。
- **第1話 体験モード（Vertical Slice）**：初回面談（`#interactive`）→ バルド自宅・工房記録調査（`#investigation`：情報源・確認状態 `corroborated`/`disputed` と利用可能性 `available`/`conditional`/`unavailable` の分離、最新本人意思の優先維持と変化履歴）→ 暮らしの帳簿（`#ledger/ep01/interactive`：構造化仮説 `claim`・正式質問と自由メモ・自由質問の完全分離、7状態＋撤回履歴、改訂時の再確認リセット）→ 支援計画の提案A〜D（`#proposal`：数値スコアなし・対話式選択・結果永続復元・合意失効時の再確認表示と過去履歴分離）→ 認可ガード付き独立エピローグ画面（`#epilogue/<epilogueId>`：完了済み体験の保護と再閲覧、ステップ毎背景／キャラクター遷移）。
- **セーブv4・アクセシビリティ・レスポンシブ**：v1〜v3非破壊移行＋提案×結末対応・回答ステータス非捏造・資源整合性・エピローグ位置境界検証付きの `save-manager.js`（v4）、文字サイズ4段階・行間・文字速度・一括表示・表情ラベル表示切替・ライト／ダーク／高コントラスト・アニメ削減・キーボード操作・モーダルスタック・全5解像度（320px/390px/768px/1280px/1920px）横スクロール超過ゼロ。

## スクリーンショット（`docs/screenshots/`）

動作確認時に取得した主要画面（`01_title.png` ～ `15_mobile_390.png`）を収録しています：
- [01_title.png](docs/screenshots/01_title.png) / [02_guild_hub.png](docs/screenshots/02_guild_hub.png) / [03_baldo_dialogue.png](docs/screenshots/03_baldo_dialogue.png) / [04_investigation.png](docs/screenshots/04_investigation.png)
- [05_ledger_hypothesis.png](docs/screenshots/05_ledger_hypothesis.png) / [06_hypothesis_revision.png](docs/screenshots/06_hypothesis_revision.png) / [07_client_response.png](docs/screenshots/07_client_response.png) / [08_proposal.png](docs/screenshots/08_proposal.png)
- [09_epilogue_a.png](docs/screenshots/09_epilogue_a.png) / [10_epilogue_b.png](docs/screenshots/10_epilogue_b.png) / [11_epilogue_c.png](docs/screenshots/11_epilogue_c.png) / [12_epilogue_d.png](docs/screenshots/12_epilogue_d.png)
- [13_load_screen.png](docs/screenshots/13_load_screen.png) / [14_mobile_320.png](docs/screenshots/14_mobile_320.png) / [15_mobile_390.png](docs/screenshots/15_mobile_390.png)

## ファイル・ディレクトリ一覧

- `index.html`, `起動.bat`, `src/main.js` — エントリポイント（`importmap ?v=1.5.2a`・`file://` 案内・ルーター）
- `src/core/` — `scenario-engine.js`, `state-manager.js`, `save-manager.js`（v4意味検証・移行）, `playback-controller.js`, `audio-manager.js`, `asset-manager.js`
- `src/screens/` — タイトル、ギルド拠点、会話／ノベル、第1話面談／自宅調査、暮らしの帳簿、支援計画提案、独立エピローグ（`epilogue-screen.js`）、物語一覧、ギルドの棚、街の地図、設定、クレジット
- `src/components/` — `modal.js`, `backlog-modal.js`, `load-modal.js`, `scene-canvas.js`, `text-render.js`, `transition.js`
- `assets/` — WebP背景6点・透過PNG立ち絵5点（受付嬢／バルド／ミラ／ノア／魔導技師）・アイテムPNG2点（未生成素材・第2〜12話素材はSVGフォールバック、`assets/audio/` は未収録のため無音フォールバック）
- `episodes/ep01.md` ～ `ep12.md` — 全12話・各8幕の本編原稿（無改変のSource of Truth）
- `data/` — `series.json`, `scenes.json`, `characters.json`, `locations.json`, `items.json`, `assets.json`, `scripts/ep01.json`, `scripts/ep01_interactive.json`（schema v3）
- `tools/` — `serve_nocache.py`, `build_data.py`, `build_ep01_script.py`, `make_transparent_portraits.py`, `draw_engineer_portrait.py`, `import_chat_export.py`
- `tests/` — `helpers.mjs`, `test_*.mjs`（11ファイル・39ケース：既存23件＋T01〜T16）, `verify_ep01_script.py`, `verify_references.py`
- `docs/` — 設定資料・仕様書・更新手順（[SOURCE_STATUS.md](docs/SOURCE_STATUS.md)）・次期開発計画（[PHASE2_PLAN.md](docs/PHASE2_PLAN.md)）・スクリーンショット（`docs/screenshots/01_title.png` ～ `15_mobile_390.png`）

## テスト・整合性チェック実行方法

```powershell
node --test tests/test_*.mjs
python tools/build_data.py
python tests/verify_ep01_script.py
python tests/verify_references.py
```
