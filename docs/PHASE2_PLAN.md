# Phase 2 開発計画書（Visual & Emotional Experience Enhancement）

**作品タイトル**：それでも僕は、明日の予定を考える ― 暮らしのギルド「つづき」の帳簿より ―  
**対象フェーズ**：Phase 2 — Visual & Emotional Experience Enhancement（ビジュアル・演出・世界観の強化）  
**前提フェーズ**：Phase 1.5.2a（Final Logic Hotfix）完了後に着手  
**原作・監修**：1TOC ／ **構成・執筆協力**：ChatGPT  

---

## 1. 方針とアートスタイル

### 基本方針
- **アートスタイル**：**温かみのあるファンタジーデジタルイラスト × 古書風UI**（現在収録済みの背景WebP・透過立ち絵PNGのトーンを基準として統一し、高精細ドット絵への変更や既存画像の全面作り直しは行わない）。
- **既存素材の再利用**：現在 `assets/` に収録されている13点の完成済みビジュアル素材（背景6点・透過立ち絵5点・アイテム2点）を核として活かし、不足素材と演出表現（表情差分・キャラクターモーション・イベントCG・環境演出・音響・帳簿／スマホUI磨き込み）を段階的に追加する。
- **思想・品格の遵守**：
  - 海へ行く結末（B・C）だけを豪華に演出し、**専門家との相談継続（A）や判断保留（D）を劣った結末・失敗ルートに見せない**。
  - A〜D すべての結末に固有の余韻・光・音響・立ち絵表現を用意し、判断保留 D には「立ち止まって自分で考える尊厳」の余韻を持たせる。
  - 音や動きがなくても快適に遊べるよう、アニメーション削減設定・無音環境でのフォールバック・字幕/状態表示を維持する。

---

## 2. Phase 2 優先開発項目（16項目）

| 優先 | ID | 項目 | 主な内容 |
|---|---|---|---|
| **P2-01** | `ui_title_logo` | タイトルロゴの制作 | 古書・羽根ペン・白い貝殻・運河の灯りをモチーフにした透過タイトルロゴPNG/WebP |
| **P2-02** | `char_expressions` | バルド・受付嬢の表情差分 | 第1話原稿・体験スクリプトから抽出した実使用表情（微笑み・真剣・困惑・悲しみ 等）の透過立ち絵追加 |
| **P2-03** | `char_motion_idle` | キャラクターの瞬き・呼吸 | 立ち絵の自然な呼吸ゆらぎ（CSSアニメーション、animations=off時は停止）・表情切替フェード |
| **P2-04** | `char_speaker_focus` | 話者の自然な強調 | 発話者・非発話者の明度/距離/微細な傾き・`facing`（左右向き合わせ）演出の活用 |
| **P2-05** | `amb_tea_steam` | お茶の湯気 | ギルド室内（机のカップ）上への柔らかな湯気パーティクル・CSSレイヤー強化 |
| **P2-06** | `amb_canal_water` | 運河の水面 | 窓外・運河の街背景での微細な水面光の揺らぎ演出 |
| **P2-07** | `amb_lamp_flicker` | 魔導灯の明滅 | ギルド室内壁面の青い魔導灯・街灯の柔らかな発光パルス |
| **P2-08** | `amb_clock_hands` | ギルド時計の動き | 朝・昼・夕暮れの時間帯切替（`hubTimeOfDay`）と連動する秒針/光彩演出 |
| **P2-09** | `bg_missing_ep01` | 工房などの不足背景 | `bg_workshop`（共同工房内部）・`bg_hospital`（療養院）等の第1話/共通背景追加 |
| **P2-10** | `char_missing_ep01` | 釣り仲間などの不足立ち絵 | `char_fishing_friend`（釣り仲間）・`char_healer`（治癒術師）の透過立ち絵追加 |
| **P2-11** | `cg_event_ep01` | 海辺等のイベントCG | 第1話の核となる一場面（練習場・釣り道具・海辺の釣り・白い貝殻・帳簿記入）の一枚絵CG 5点 |
| **P2-12** | `epilogue_polish` | エピローグA〜Dの演出強化 | A〜D各エンディングに等価値の余韻・CG/立ち絵向き・照明・専用トランジションを実装 |
| **P2-13** | `audio_core` | BGMと環境音・効果音 | ギルド／海辺BGM、運河／波／時計環境音、紙めくり／羽根ペン／扉／お茶効果音 |
| **P2-14** | `ui_ledger_polish` | 帳簿UIの視覚的な改善 | 古書見開きの綴じ影・栞タブ・仮説状態/撤回履歴の視覚的視認性向上（情報量過多の整理） |
| **P2-15** | `ui_mobile_layout` | スマートフォン用の専用レイアウト | 320px/390px 専用の操作バー・帳簿カード折りたたみ・指操作しやすいヒットエリア |
| **P2-16** | `scene_transitions` | 場面転換とフェード演出 | 背景クロスフェード・場所バッジ連動トランジション・幕間タイトルカード演出 |

---

## 3. 既存素材の再利用と必要素材一覧

### A. 既存収録素材（そのまま再利用・変更なし）
- **背景 WebP（6点）**：
  - `bg_guild_interior` (`assets/backgrounds/guild_interior.webp`)
  - `bg_guild_exterior` (`assets/backgrounds/guild_exterior.webp`)
  - `bg_canal_town` (`assets/backgrounds/canal_town.webp`)
  - `bg_baldo_home` (`assets/backgrounds/baldo_home.webp`)
  - `bg_vehicle_course` (`assets/backgrounds/vehicle_course.webp`)
  - `bg_seaside` / `bg_sea` (`assets/backgrounds/seaside.webp`)
- **透過立ち絵 PNG（5点）**：
  - `char_receptionist` (`assets/characters/receptionist.png` — normal)
  - `char_baldo` (`assets/characters/baldo.png` — normal)
  - `char_mira` (`assets/characters/mira.png` — normal)
  - `char_noah` (`assets/characters/noah.png` — normal)
  - `char_engineer` (`assets/characters/engineer.png` — normal)
- **アイテム PNG（2点）**：
  - `item_old_ledger` (`assets/items/old_ledger.png`)
  - `item_white_shell` (`assets/items/white_shell.png`)

### B. Phase 2 新規追加予定アセット一覧・推奨解像度

| 種別 | アセットID | 配置パス | 推奨解像度・形式 | 優先 |
|---|---|---|---|---|
| タイトルロゴ | `ui_title_logo` | `assets/ui/title_logo.png` | 1200×420 RGBA透過PNG | P2-01 |
| 受付嬢 表情差分 | `char_receptionist_smile`, `char_receptionist_serious` | `assets/characters/receptionist_{expr}.png` | 1024×1024 RGBA透過PNG | P2-02 |
| バルド 表情差分 | `char_baldo_smile`, `char_baldo_serious`, `char_baldo_confused`, `char_baldo_sad` | `assets/characters/baldo_{expr}.png` | 1024×1024 RGBA透過PNG | P2-02 |
| 立ち絵（釣り仲間） | `char_fishing_friend` | `assets/characters/fishing_friend.png` | 1024×1024 RGBA透過PNG | P2-10 |
| 立ち絵（治癒術師） | `char_healer` | `assets/characters/healer.png` | 1024×1024 RGBA透過PNG | P2-10 |
| 背景（共同工房） | `bg_workshop` | `assets/backgrounds/workshop.webp` | 1600×900 WebP (q=84) | P2-09 |
| 背景（療養院） | `bg_hospital` | `assets/backgrounds/hospital.webp` | 1600×900 WebP (q=84) | P2-09 |
| アイテム（起動石・釣竿） | `item_activation_stone`, `item_fishing_gear` | `assets/items/{name}.png` | 768×768 RGBA透過PNG | P2-09 |
| CG① 魔導車訓練後 | `cg_ep01_vehicle_pause` | `assets/cgs/ep01_vehicle_pause.webp` | 1600×900 WebP (q=88) | P2-11 |
| CG② 釣り道具とバルド | `cg_ep01_fishing_rods` | `assets/cgs/ep01_fishing_rods.webp` | 1600×900 WebP (q=88) | P2-11 |
| CG③ ノアと海辺 | `cg_ep01_seaside_noah` | `assets/cgs/ep01_seaside_noah.webp` | 1600×900 WebP (q=88) | P2-11 |
| CG④ 白い貝殻 | `cg_ep01_white_shell` | `assets/cgs/ep01_white_shell.webp` | 1600×900 WebP (q=88) | P2-11 |
| CG⑤ 帳簿への記帳 | `cg_ep01_next_schedule` | `assets/cgs/ep01_next_schedule.webp` | 1600×900 WebP (q=88) | P2-11 |

---

## 4. 画像生成プロンプト（統一テイスト準拠）

共通スタイル指定：  
`Warm fantasy digital illustration, painterly painterly-storybook brushwork, soft warm amber and parchment lighting, grounded everyday life atmosphere, no anime gloss, no sci-fi neon, consistent with existing Baldo / guild_interior illustrations.`

### タイトルロゴ（`ui_title_logo`）
- `Elegant vintage book-cover title emblem design without background (transparent), ornate brass bookmark accents, quill pen silhouette and small white seashell motif in warm gold (#C8A96E) and deep sepia ink (#2C241E), clean vector-like illustration framing for Japanese typography.`

### 表情差分（シナリオ実使用分の抽出）
第1話原作スクリプト（`data/scripts/ep01.json`）および体験モード（`ep01_interactive.json`）で使用されている表情タグを抽出した上で、以下を優先生成する。
- **受付嬢（`char_receptionist_smile`, `char_receptionist_serious`）**：
  - `smile`：`Bust-up portrait of the guild receptionist woman in her dark green apron over cream blouse, gentle welcoming smile, slightly softened eyes, same face and outfit as receptionist.png, transparent background.`
  - `serious`：`Same receptionist woman, calm attentive listening expression, composed brow and steady gaze, same face and outfit as receptionist.png, transparent background.`
- **バルド（`char_baldo_smile`, `char_baldo_serious`, `char_baldo_confused`, `char_baldo_sad`）**：
  - `smile`：`Bust-up portrait of Baldo (68-year-old silver-bearded former driver in brown work jacket leaning on wooden cane), warm heartfelt laugh and relaxed wrinkled smile, matching baldo.png, transparent background.`
  - `serious`：`Same Baldo portrait, firm resolved jaw and focused serious eyes looking forward, matching baldo.png, transparent background.`
  - `confused`：`Same Baldo portrait, conflicted brow, hesitant look looking slightly aside as he weighs pride and family, matching baldo.png, transparent background.`
  - `sad`：`Same Baldo portrait, quiet wistful sorrow looking down toward his cane/hands, matching baldo.png, transparent background.`

### 不足背景・不足人物
- **`bg_workshop`**：`Interior of a quiet artisan magitech workshop by day, wooden workbenches with brass gauges, blue activation crystals, leather straps, stone walls and sunlight through high windows, warm fantasy digital illustration, 16:9.`
- **`bg_hospital`**：`Calm sunlit riverside infirmary consultation room, wooden desk, herbal jars, clean linen curtain and courtyard view outside the window, warm fantasy digital illustration, 16:9.`
- **`char_fishing_friend`**：`Bust-up portrait of a weathered cheerful man in his 60s, Baldo's longtime fishing friend, wearing canvas fishing vest and cap, friendly approachable grin, matching baldo.png painterly style, transparent background.`
- **`char_healer`**：`Bust-up portrait of a calm middle-aged town healer wearing muted sage coat with leather satchel strap, attentive gentle expression, warm painterly storybook illustration, transparent background.`

### イベントCG 5点（第1話原稿・体験ルート整合）
- **`cg_ep01_vehicle_pause`**：`Wide illustration of Baldo seated quietly inside the magitech vehicle cockpit on the outdoor training ground at dusk, hands resting near the steering ring, dusk sky reflecting on dark green bodywork, contemplative dignified mood, no defeatism.`
- **`cg_ep01_fishing_rods`**：`Wide interior illustration of Baldo standing in his warm rustic home looking at wooden fishing rods mounted on the stone wall and framed seaside photos on the shelf, afternoon window light.`
- **`cg_ep01_seaside_noah`**：`Wide illustration of morning sunlight at the white-lighthouse cape seaside, Baldo smiling beside his young grandson Noah holding an adapted one-handed fishing rod with a metal brace, gentle waves and fishing friend nearby.`
- **`cg_ep01_white_shell`**：`Close-up warm tabletop illustration of a small white seashell placed carefully beside an open leather-bound guild ledger and a steaming teacup on a wooden desk at dusk.`
- **`cg_ep01_next_schedule`**：`Wide over-the-shoulder perspective inside the guild at dusk, quill pen writing a single neat line on the parchment page of the open ledger beside the glowing blue magic lamp, calm continuity.`

---

## 5. 表情差分・モーション・演出イベント・音響の管理設計

### 1. 表情差分の管理方法
- `data/characters.json` の既存 `expressionAssets` マップ（例：`baldo.expressionAssets.smile = "char_baldo_smile"`）に実アセットIDを設定する。
- `scene-canvas.js` の `renderCharacterSlot()` はすでに `char.expressionAssets[st.expression]` を優先解決し、未設定・読込失敗時は `char.assetId`（`normal`）へフォールバックする仕組みを持っているため、アセット差し替えのみで動作する。
- 表情切替時のチラつきを防ぐため、立ち絵要素に世代識別子付きクロスフェード（`opacity` トランジション、`[data-animations="off"]` 時は即時切替）を追加する。

### 2. 立ち絵の向き・動き・環境演出の管理
- `data/scripts/ep01.json` / `ep01_interactive.json` のキャラクターイベントに既存の `facing`（`'front' | 'left' | 'right'`）と新規 `motion`（`'enter' | 'nod' | 'lean_back' | 'breath'`）プロパティを追加する方針とする。
- CSSクラス `.is-breathing`、`.motion-nod` 等はすべて `html[data-animations="on"]` 時のみ有効とし、設定で「アニメーション削減（`animations: false`）」が選ばれた場合は即座に静止させる。
- イベントCGは `epilogue` や `novel` のイベント種別 `cg`（または背景オーバーレイ）として管理し、`data/assets.json` に登録して一括整合性検証（`tests/verify_references.py`）対象に含める。

### 3. エピローグ A〜D の均等な演出品質保証
- **A（工房での相談継続）**：`bg_workshop` / `bg_vehicle_course` と `cg_ep01_vehicle_pause` を活用し、「安全を置き去りにせず願いに向き合う重みと誠実さ」を暖色光で描く。
- **B（代替移動手段での参加）・C（両立）**：`bg_seaside` と `cg_ep01_seaside_noah`・`cg_ep01_white_shell` により潮風と人との繋がりを描く。
- **D（判断保留）**：`bg_guild_interior` → 夕暮れの `bg_guild_exterior`（運河の灯りと商店街）の明滅、`amb_canal` + `se_door` により、「無理に答えを出さず自分で持ち帰る静かな余韻」を丁寧に演出する。

### 4. 音響（`assets/audio/`）の管理方法
- 対象9+2音源（すべて `data/assets.json` にID定義済み）：
  - **BGM（2）**：`bgm_guild`（ギルドの午後）、新規 `bgm_seaside`（海辺の朝）
  - **環境音（3優先＋既存）**：`amb_canal`（運河の水音）、`amb_waves`（波の音）、`amb_clock`（時計の音）、`amb_rain`（雨音）
  - **効果音（5）**：`se_door`（扉）、`se_page`（紙めくり）、`se_quill`（羽根ペン）、`se_tea`（お茶を注ぐ音）、`se_lamp`（魔導灯）
- 形式は Web 互換性の高い `.mp3`（または `.ogg` フォールバック）とし、ファイルが存在してテスト済みになったものから `data/assets.json` の `"available": true` へ切り替える。未配置・ブラウザ自動再生ブロック時も無音フォールバックでエラーを出さない `AudioManager` 設計を維持する。

---

## 6. Phase 2 完成条件

- [ ] タイトルロゴ、受付嬢・バルド表情差分、釣り仲間・治癒術師立ち絵、不足背景2点、イベントCG 5点が `data/assets.json` に登録され `verify_references.py` を 100% パスすること。
- [ ] `ep01.json` および `ep01_interactive.json` で表情・向き（`facing`）・軽いモーション・場面転換フェードが動作し、`animations: false` 時は一切の動きが停止すること。
- [ ] エピローグ A / B / C / D いずれのルートも視覚的・聴覚的な丁寧さに格差がなく、特定の選択肢だけを誇張しないこと。
- [ ] BGM・環境音・主要効果音が音量設定（`bgmVolume` / `seVolume`）に連動し、音声無し環境・自動再生制限下でもコンソールエラー 0 で動作すること。
- [ ] モバイル（320px / 390px）・タブレット（768px）・デスクトップ（1280px / 1920px）すべてで横スクロール超過 0・UI重なり 0 を達成し、一般プレイヤー・作業療法士による試遊レビューへ進める状態であること。
