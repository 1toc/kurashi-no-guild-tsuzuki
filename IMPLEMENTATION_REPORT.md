# 実装報告書（Phase 1.5.2a — Final Logic Hotfix & Phase 2 Readiness）

**作品タイトル**：それでも僕は、明日の予定を考える ― 暮らしのギルド「つづき」の帳簿より ―  
**ジャンル**：生活再構築アドベンチャー（Life Reframing Adventure）  
**原作・監修**：1TOC ／ **構成・執筆協力**：ChatGPT  
**前バージョン**：Phase 1.5.2（Gitスナップショット `57671b7` にて保存済み）  
**対象バージョン**：Phase 1.5.2a — Final Logic Hotfix  

---

## 1. 修正前の問題と再現結果・原因（P0-A〜P0-E / P1-A〜P1-C）

Phase 1.5.2 の第三者レビュー（88/100点・条件付き合格）で指摘された反例について、ソースコード改修前に回帰テストスイート [tests/test_phase_1_5_2a_regressions.mjs](tests/test_phase_1_5_2a_regressions.mjs)（**T01〜T16**）を作成して Phase 1.5.2 上で実行したところ、**16件中13件で不具合が再現**しました（T13・T15・T16 のみ既存の基準内でパス、`novel-screen.js` 途中全スキップ競合は別途実コード検査で確認）。

### 問題・再現結果・原因の一覧

| 課題ID | 修正前の問題（再現テスト結果） | 根本原因 |
| :--- | :--- | :--- |
| **P0-A** | **T01 / T02 再現失敗**：本人の海への意思を `negative` または `deferred` に更新しても、`syncDerivedFlags()` 実行後に `positive` へ上書きされた | `syncDerivedFlags()` が過去の情報カード履歴 `infoMeta.info_fishing_confirmed` を参照して `res.client_preference` と `confirmedFishingInterest` を強制的に `positive` / `true` に書き換えていた |
| **P0-B** | **T03 / T04 再現失敗**：同行者が `verificationStatus: 'corroborated'` かつ `availability: 'unavailable'` でも海辺提案が成立し、また `conditional` 資源の未達成チェックが存在しなかった | `proposal-screen.js` と `state-manager.js` が確認状態（`corroborated`）と利用可能性（`available` / `unavailable` / `conditional`＋`conditionMet`）を分離せず、`available` 判定のみだった |
| **P0-C** | **T05 / T06 / T07 再現失敗**：合意後に送迎取消や意思変更が起きても未実行の `epilogueAuthorization` が失効せず、海辺へ進入可能だった。また過去の実践記録モデルが独立していなかった | `updateResourceState()` が資源・意思変化後に未実行の認可を再検証しておらず、`canEnterEpilogue()` も `epilogueAuthorization` の存在・静的文字列のみを確認していた |
| **P0-D** | **T08 / T09 / T10 再現失敗**：`proposal_d` と `epilogue_seaside_c` の不整合認可や `responseStatus: null` が `accepted` として受理され、また `stepIndex: 999` や存在しない `epilogue_seaside_c-e999` が検出されなかった | `SaveManager.validateAndNormalize()` が個別IDの存在のみを検証し、提案→結末対応表・回答ステータス・資源前提条件・ステップ上限・イベントID集合の関係検証を行っていなかった |
| **P0-E** | **T11 再現失敗**：認可失効後に `planStatus: 'invalidated'` や `agreementValid: false` の区別がなく、過去の回答と有効合意が画面上でも分離されていなかった | 状態モデルと `proposal-screen.js` の `showReaction()` が過去の保存応答を再検証せず無条件に進行ボタンを描画していた |
| **P1-A** | **T12 再現失敗**：458件中321件（約70.1%）の閲覧のみで `evaluateEpisodeCompletion().eligible === true` が成立していた | `evaluateEpisodeCompletion()` に残っていた `ratio >= 0.7` 条件により、未閲覧文章を残したまま完全読了扱いになっていた |
| **P1-B** | **T14 再現失敗**：構造化仮説の `questionToClient` を自由記述（例：「海に行きたくないのですね？」）へ書き換えても `claim` に応じた `accepted` が返された | 正式な構造化質問と自由質問メモの分離・検証がなく、質問文の一致確認をせずに `claim` 単独で自動応答を返していた |
| **P1-C** | `novel-screen.js` で文字送り途中に全スキップへ切り替えると先行取得済み `isSkippingUnread=false` で未読秘密が解放され得る競合、および `btnSkipRead` が未読行で停止前に全文確定してしまう挙動があった | 非同期画像待機（`isStepPreparing`）・`onComplete` 内の動的モード再判定・画面遷移時のスキップ状態保持が不足していた |

---

## 2. 変更ファイルと修正内容

### データ・エンジン
- **[data/scripts/ep01_interactive.json](data/scripts/ep01_interactive.json)**：各提案（`proposal_a`〜`unilateral_give_up`）に単一情報源としての `allowedEpilogueIds`・`allowedResponseStatuses`・`requiredConditions` を追加（既存テキスト・質問・エピローグ・`author_review_pending` は維持）。
- **[src/core/scenario-engine.js](src/core/scenario-engine.js)**：`buildValidationManifest()` を拡張し、`proposalToEpilogues`・`proposalAllowedStatuses`・`proposalRequirements`・`epilogueStepCount`・`epilogueEventIds`・`claimQuestions` を生成。

### コア状態・セーブ検証
- **[src/core/state-manager.js](src/core/state-manager.js)**：
  - `isResourceAvailable()` / `evaluateSeasideReadiness()` を新設し、確認状態と利用可能性（`available` / `unavailable` / `conditional`＋`conditionMet`）を分離。
  - `syncDerivedFlags()` から過去カードによる `positive` 上書きを撤廃し、最新の `resources` / `currentPreference` のみから純粋算出する構造へ変更。意思変更時は `preferenceHistory` へ旧意思を保存し `preferenceRevision` を更新。
  - `updateClientPreference()`、`revalidateUnexecutedEpilogueAuthorization()`、`completedExperiences`（完了済み体験の保護と再閲覧）、`planStatus`・`executionStatus`・`lastInvalidation` を追加し、`canEnterEpilogue()` が提案対応・回答・版・最新資源/意思を実検証するよう強化。
  - `evaluateEpisodeCompletion()` から `ratio >= 0.7` を撤廃し、全必須本文イベント閲覧完了（`readProseEvents >= totalProseEvents && skippedUnreadCount === 0`）＋全幕到達＋終幕到達を完全読了条件とした（`70%` は `readRatio` 参考指標として保持）。
  - `createHypothesis()` / `reviseHypothesis()` / `recordHypothesisClientCheck()` で `CANONICAL_CLAIM_QUESTIONS` による正式質問と `freeQuestionNote` / `hasCustomQuestion` を分離。仮説改訂時、`claim` 変更に伴い質問未指定なら新解釈の正式質問へ自動追従し、自由質問編集時は `deferred` 固定。
- **[src/core/save-manager.js](src/core/save-manager.js)**：
  - `VALID_AVAILABILITIES` に `'conditional'`、`VALID_PREFERENCES` に `'deferred'` を追加し、`conditionMet` / `conditionNote`、および `currentPreference` / `preferenceHistory` / `planStatus` / `executionStatus` / `completedExperiences` / `lastInvalidation` / `freeQuestionNote` / `hasCustomQuestion` を検証正規化。
  - `validateAndNormalize()` に提案→結末対応・回答ステータス（`null`/不明値/拒否系を `accepted` へ補正禁止）・版一致・未実行計画の前提条件・`epilogueProgress` の `stepIndex` 上限および `epilogueEventIds` 所属検証を追加。
  - `migrateFromV3()` で確認可能な提案・回答記録がない場合に `responseStatus: 'accepted'` や `'proposal_c'` を捏造せず、安全な `#proposal` 画面へ戻すよう修正。

### 画面・エントリー
- **[src/screens/proposal-screen.js](src/screens/proposal-screen.js)**：`evaluateProposalChoice()` で `evaluateSeasideReadiness()` を使い、`negative` / `deferred` / `unavailable` / 未達成 `conditional` を明示フィードバック付きで不成立扱いへ変更。`renderProposalScreen()` で合意失効時に「過去の言葉」と「再確認が必要」バナーを出し、`その後の場面へ進む →` を非表示化。過去の提案履歴および実践済み結末の再閲覧UIを追加。
- **[src/screens/ledger-screen.js](src/screens/ledger-screen.js)**：`evaluateHypothesisAgainstBaldo()` が自由質問（`hasCustomQuestion` / 非一致質問文）へ自動同意せず `deferred` を返すよう修正し、最新意思（`negative` / `deferred`）を反映。編集モーダルで正式質問（読取専用）と自由質問メモを分離表示。
- **[src/screens/investigation-screen.js](src/screens/investigation-screen.js)**：調査カードのバッジに現在の利用可能性（`利用不可` / `条件付き` 等）を反映。
- **[src/screens/novel-screen.js](src/screens/novel-screen.js)**・**[src/screens/epilogue-screen.js](src/screens/epilogue-screen.js)**：文字送り中の一括スキップ切替・未読行での既読スキップ停止・非同期描画中連打防止（`isStepPreparing` / `isRenderingStep`）・`replay` モード保護を実装。
- **[index.html](index.html)**：CSS・`importmap` 全24モジュール・`src/main.js` のクエリを `?v=1.5.2a` へ更新。

### テスト・次期計画資料
- **[tests/test_phase_1_5_2a_regressions.mjs](tests/test_phase_1_5_2a_regressions.mjs)**（新規：T01〜T16）
- **[docs/PHASE2_PLAN.md](docs/PHASE2_PLAN.md)**（新規：Phase 2 開発計画書）

---

## 3. 検証結果（最終編集後に実行・実測値のみ記載）

### 1. Node.js ユニット・回帰テスト（既存23件＋新規T01〜T16）
- コマンド：`node --test tests/test_*.mjs`
- 結果：**39 / 39 パス（fail 0, cancelled 0, skipped 0, 1295.1972ms）**
  - 新規 **T01〜T16**（16件）：**16 / 16 パス**
  - 既存テスト（10ファイル・23件）：**23 / 23 パス**（期待値改変や削除なし）

### 2. データ再構築・原稿一致・参照整合性テスト
- `python tools/build_data.py`：`Validated 12 episodes / 96 scenes`
- `python tests/verify_ep01_script.py`：`Verified ep01.json: 8 scenes, 513 unique events, 148 explicit dialogues, 310 narrations (100% verbatim match)`
- `python tests/verify_references.py`：`References verified: 12 episodes, 96 scenes, 19 characters, 13 Ep1 cards, 58 asset entries`

### 3. 原稿・原作演出スクリプト SHA-256 ハッシュ比較
- 対象：`episodes/ep01.md` ～ `ep12.md`（12ファイル）および `data/scripts/ep01.json`
- 結果：変更前ベースライン（`phase152a_hashes_baseline.txt`）と **13 / 13 バイト単位で完全一致**。

### 4. 実機ブラウザ動作検証（再現可能条件・実測結果）
- **起動環境**：`http://127.0.0.1:8765/`（`python tools/serve_nocache.py`、`Cache-Control: no-store`）
- **検証セッションエラー計測**：コンソールエラー **0件**、Uncaught `pageerror` **0件**、HTTP 400以上のリクエスト失敗 **0件**（初回リロード49件／最終リセット後50件すべて HTTP 200）。
- **実施・パス項目**：
  1. **`?v=1.5.2a` 読み込み確認（`1280x720`）**：4 CSS と 25 JS モジュールすべて `?v=1.5.2a` で HTTP 200 ロード。
  2. **第1話 体験モード通し操作（第16項 1〜13 & P1-B）**：初回面談（`q_purpose`/`q_safety`/`q_family`）→ 自宅・工房・資源調査（6対象）→ `#ledger/ep01/interactive` で仮説形成・同意確認 → `修正・根拠編集` モーダルで読取専用正式質問と編集可能質問メモの分離を確認 → 修正による `revised` 失効と再同意 → `#proposal` で提案C選択＋リロード復元 → `#epilogue/epilogue_seaside_c` で `3 / 7` 地点のリロード再開と `次へ →` 連続押下での完結カード到達を確認。
  3. **P0-C 不正アクセス遮断**：未許可 `#epilogue/epilogue_seaside_b` へのURL直指定がトースト表示とともに拒否・リダイレクトされることを確認（認可別ルート時・初期化後の双方）。
  4. **物語モード・P1-C**：全12話未読リスト表示、未読文文字送り中の `既読スキップ` 即時停止、`メニュー`→`バックログ` 入れ子モーダル開閉後の全文表示（文字欠落ゼロ）、連打耐性（4回連続進みで破綻なし）、および `#novel/ep11/ep11-s01` での `全スキップ`（ステップ36まで通過後、拠点・話者ともに `受付嬢` のままで `ミオ` 未開放）を確認。
  5. **5解像度レスポンシブ確認**：`320x640`、`390x844`、`768x1024`、`1280x720`、`1920x1080` の5解像度 × 4主要画面（`#hub`, `#novel/ep01/ep01-s02`, `#ledger/ep01/interactive`, `#proposal`）の全20ケースで横スクロール超過 **0px** を確認。

### 5. 未実施の検証（正直な現状）
- **P0-E 合意失効バナーの実機ブラウザ上 `localStorage` フィクスチャ表示検証**：本環境で使用したブラウザ検証ツール（`webview_browser`）がセキュリティ制約により `page.evaluate` / `localStorage` 直接書換を禁止しており、また第16項の制約「本番用ゲーム画面へ不要なデバッグ操作を追加しない」を遵守したため、実機ブラウザへの外部 `tsuzuki_game_save_v4` JSON注入テストのみ未実施です。同ロジック・データ保持・再進入拒否・再ロード維持はユニットテスト **T05・T06・T11** および [proposal-screen.js](src/screens/proposal-screen.js) のコード照合にて検証済みです。

---

## 4. 旧セーブ互換性・残存課題・Phase 2 移行可否

### 旧セーブ互換性（v1〜v4）
- v1 / v2 / v3 セーブからの非破壊移行（`SAVE_VERSION = 4`）を維持しています。特に v3 からの移行では、確認可能な提案・回答記録が無い場合に曖昧な `'accepted'` や `'proposal_c'` を捏造せず安全な `#proposal` へ戻し、既取得情報・仮説履歴・読了記録を保護します。旧バージョンや不正フィールドを含む v4 セーブ読み込み時は補正内容に応じた日本語通知メッセージを返します。

### 残存する課題（第2フェーズ以降のスコープ）
- タイトルロゴ・表情差分PNG・不足背景・釣り仲間等の不足立ち絵・イベントCG・`assets/audio/` 実音源の未収録（プレースホルダー／無音フォールバック継続、詳細は [docs/PHASE2_PLAN.md](docs/PHASE2_PLAN.md) 参照）。
- 第2〜12話の本編原稿・体験スクリプトの 1TOC 最終確認待ち（`source_status: "author_review_pending"` 維持）。

### Phase 2 への移行可否判定
- **移行可能（Phase 1.5.2a 完了条件を充足）**。本人の意思変更（`negative` / `deferred`）、資源の利用可能性分離（`unavailable` / `conditional`）、未実行認可の自動失効と過去実践の保持、セーブ意味整合性検証、70%ルールの完全撤廃、自由質問の安全分離、および再生制御レース対策のすべてが完了し、回帰テスト39件・原稿不変チェックともにパスしています。次は [docs/PHASE2_PLAN.md](docs/PHASE2_PLAN.md) に基づき Phase 2（ビジュアル・演出・世界観の強化）へ進行可能な状態です。
