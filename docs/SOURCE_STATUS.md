# 原稿の出所・完成度（統一管理メモ）

`data/series.json` および `data/scenes.json` における `source_status` は **`author_review_pending`** で統一しています。

- **物語本文（第1〜12話・各8幕＝96幕）**:
  - `episodes/ep01.md` ～ `ep12.md`（原作：1TOC による再稿テキスト）を唯一の原稿ソース（Source of Truth）とし、`tools/build_data.py` によって `data/scenes.json` へ一字一句改変なしで変換しています。
  - 一般公開前の最終校正・表現確認（監修）は 1TOC により継続して実施される前提のため、本パッケージ段階のステータスを `author_review_pending` として管理しています（未承認のまま「完全承認済み／author_approved」としては扱いません）。
- **第1話 体験モード追加対話（`data/scripts/ep01_interactive.json`）**:
  - 体験モード向けの面談・調査・帳簿確認・提案・エピローグ対話テキストについても、`supervisionStatus: "author_review_pending"` として原作本文（`episodes/ep01.md`）とはファイルレベルで分離し、最終監修対象として管理しています。
- **クレジット**: 原作：1TOC ／ 監修：1TOC ／ 構成・執筆協力：ChatGPT。

## 原文更新手順

`episodes/epXX.md` を更新する場合は UTF-8 で保存し、見出しを `## Ⅰ　章題` ～ `## Ⅷ　章題` の形式にそろえたうえで以下を実行してください。

```bash
python tools/build_data.py
python tests/verify_ep01_script.py
python tests/verify_references.py
```
