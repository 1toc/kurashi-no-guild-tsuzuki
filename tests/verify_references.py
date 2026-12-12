from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]


def main():
    series = json.loads((ROOT / "data/series.json").read_text(encoding="utf-8"))
    scenes = json.loads((ROOT / "data/scenes.json").read_text(encoding="utf-8"))
    chars = json.loads((ROOT / "data/characters.json").read_text(encoding="utf-8"))
    locs = json.loads((ROOT / "data/locations.json").read_text(encoding="utf-8"))
    items = json.loads((ROOT / "data/items.json").read_text(encoding="utf-8"))
    assets = json.loads((ROOT / "data/assets.json").read_text(encoding="utf-8"))["assets"]
    ep01_script = json.loads((ROOT / "data/scripts/ep01.json").read_text(encoding="utf-8"))
    ep01_inter = json.loads((ROOT / "data/scripts/ep01_interactive.json").read_text(encoding="utf-8"))

    char_ids = {c["id"] for c in chars["characters"]}
    ep_ids = {e["id"] for e in series["episodes"]}

    # 1. アセットファイルの存在検証（pathが設定されているものは実ファイルが存在すること）
    for aid, entry in assets.items():
        path_str = entry.get("path")
        if path_str and entry.get("available") is not False:
            full = ROOT / path_str
            assert full.exists(), f"Missing asset file on disk for {aid}: {full}"

    # 2. locations.json と items.json の参照検証
    for loc in locs["locations"]:
        assert loc["bgAssetId"] in assets, f"Unknown bgAssetId in locations.json: {loc['bgAssetId']}"
    for it in items["items"]:
        assert it["episodeId"] in ep_ids, f"Unknown episodeId in items.json: {it['episodeId']}"
        assert it["assetId"] in assets, f"Unknown assetId in items.json: {it['assetId']}"

    # 3. characters.json の参照検証
    for c in chars["characters"]:
        if c.get("assetId"):
            assert c["assetId"] in assets, f"Unknown character assetId: {c['assetId']}"

    # 4. ep01.json の話者・キャラ・背景・sourceRef 参照検証
    for sid, sc in ep01_script["scenes"].items():
        for ev in sc["events"]:
            if ev["type"] == "dialogue":
                assert ev["speakerId"] in char_ids, f"Unknown speakerId {ev['speakerId']} in {ev['id']}"
                assert ev.get("sourceRef", "").startswith(sid), f"Invalid sourceRef {ev.get('sourceRef')} in {ev['id']}"
            elif ev["type"] == "character":
                assert ev["characterId"] in char_ids, f"Unknown characterId {ev['characterId']} in {ev['id']}"
            elif ev["type"] == "background":
                assert ev["assetId"] in assets, f"Unknown background assetId {ev['assetId']} in {ev['id']}"

    # 5. ep01_interactive.json の情報カード・テンプレート・エピローグ参照検証
    card_ids = set(ep01_inter["informationCards"].keys())
    for cid, card in ep01_inter["informationCards"].items():
        assert card.get("sourceType"), f"Missing sourceType on {cid}"
        assert card.get("evidenceStatus"), f"Missing evidenceStatus on {cid}"
    for obj in ep01_inter["investigationObjects"]:
        for uid in obj["unlockInfoIds"]:
            assert uid in card_ids, f"Unknown unlockInfoId {uid} in {obj['id']}"
    for epilogue_id, epilogue in ep01_inter["epilogues"].items():
        assert epilogue["backgroundAssetId"] in assets, f"Unknown epilogue bg {epilogue['backgroundAssetId']}"
        for step in epilogue["steps"]:
            if step.get("speakerId"):
                assert step["speakerId"] in char_ids, f"Unknown epilogue speaker {step['speakerId']}"

    print(f"References verified: {len(ep_ids)} episodes, {len(scenes['scenes'])} scenes, {len(char_ids)} characters, {len(card_ids)} Ep1 cards, {len(assets)} asset entries")


if __name__ == "__main__":
    main()
