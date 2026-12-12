# 追加画像・音響素材制作リスト（制作プロンプト案）

Phase 1.5 で生成枠（HTTP 429）により未生成となった3点および今後の拡張用プロンプトです。
画風統一基準：高精細2Dドット絵 × 温かいファンタジー × 古書風（基準カラー：`#30261F`, `#79583F`, `#E8DCC2`, `#F5EEDF`, `#526450`, `#6594AA`, `#B49A63`、左上からの柔らかい暖色光）。

## v1.6 立ち絵の画風

受付嬢（assets/characters/receptionist.png）とバルド（assets/characters/baldo.png）を共通の参照画像に使います。暗い焦げ茶の輪郭、大きな毛束、数段階の肌の陰影、瞳の小さなハイライトを揃えます。透過背景・896×1200の胸像で、縮小後に左右の人物と目の高さや輪郭の太さを比較します。

[5人の比較](cast.png) ／ [表情一覧](expressions.png)

魔導技師の原画は tools/portrait-sources/engineer-base.png、表情は同フォルダの engineer.png（3列×3行）です。再出力には sharp を導入した環境で `node tools/expressions.cjs engineer` を使います。旧作画スクリプトは別名で出力します。

## 未生成の優先素材（第1話）

1. **釣り仲間（`assets/characters/fishing_friend.png`）**
   - `3:4 bust-up character portrait in cozy high-detail 2D pixel-art / indie visual novel style matching a warm earthy palette (#30261F, #79583F, #E8DCC2, #526450, #6594AA). Subject: Baldo's longtime fishing friend, a tall weathered older man in his late 60s with sun-tanned face, good-humored easygoing grin, silver-gray hair and short beard, wearing a practical moss-green/brown outdoor fishing vest over a sturdy collared shirt, solid #30261F backdrop, upper-left warm lighting, no text.`
2. **魔導車の起動石（`assets/items/activation_stone.png`）**
   - `1:1 square cozy high-detail 2D pixel-art item illustration. Subject: A worn, smooth blue magic activation stone (#6594AA) with rounded edges and tiny surface scratches resting beside an open leather pouch on dark wood (#30261F, #79583F), calm faint inner glow, no text.`
3. **釣り道具（`assets/items/fishing_gear.png`）**
   - `1:1 square cozy high-detail 2D pixel-art item illustration. Subject: Classic handcrafted wooden fishing rod with brass reel (#79583F, #B49A63) and woven wicker creel resting on warm wood, warm afternoon lighting, no text.`

## 音響素材候補（`assets/audio/`）
- `bgm_guild.mp3`（アコースティックギター・控えめな木管の穏やかな楽曲）
- `amb_clock.mp3`, `amb_canal.mp3`, `amb_rain.mp3`, `amb_waves.mp3`, `amb_magic_vehicle.mp3`
- `se_door.mp3`, `se_tea.mp3`, `se_page.mp3`, `se_quill.mp3`, `se_lamp.mp3`
