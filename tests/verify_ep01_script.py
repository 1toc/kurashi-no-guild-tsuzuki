from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]


def main():
    scenes_data = json.loads((ROOT / "data/scenes.json").read_text(encoding="utf-8"))
    ep01_script = json.loads((ROOT / "data/scripts/ep01.json").read_text(encoding="utf-8"))
    assets_data = json.loads((ROOT / "data/assets.json").read_text(encoding="utf-8"))["assets"]

    ep01_source = [s for s in scenes_data["scenes"] if s["episode_id"] == "ep01"]
    assert len(ep01_source) == 8, "ep01 must have 8 source scenes"

    seen_ids = set()
    total_dialogues = 0
    total_narrations = 0

    for sc in ep01_source:
        sid = sc["id"]
        assert sid in ep01_script["scenes"], f"Missing scene {sid} in ep01.json"
        script_scene = ep01_script["scenes"][sid]
        events = script_scene["events"]

        src_blocks = [b.strip() for b in sc["body_markdown"].replace("\r\n", "\n").split("\n\n") if b.strip()]
        prose_events = [e for e in events if e["type"] in ("narration", "dialogue")]

        # 100% 原文段落一致チェック（省略・改変ゼロ）
        assert [e["text"] for e in prose_events] == src_blocks, f"Text mismatch in {sid}"

        for ev in events:
            eid = ev["id"]
            assert eid not in seen_ids, f"Duplicate event ID: {eid}"
            seen_ids.add(eid)

            if ev["type"] == "dialogue":
                total_dialogues += 1
                assert ev.get("speakerId"), f"Missing speakerId in {eid}"
                assert ev.get("sourceRef"), f"Missing sourceRef in {eid}"
            elif ev["type"] == "narration":
                total_narrations += 1
                assert ev.get("sourceRef"), f"Missing sourceRef in {eid}"
            elif ev["type"] == "background":
                assert ev["assetId"] in assets_data, f"Unknown assetId {ev['assetId']} in {eid}"

    print(f"Verified ep01.json: {len(ep01_source)} scenes, {len(seen_ids)} unique events, {total_dialogues} explicit dialogues, {total_narrations} narrations (100% verbatim match)")


if __name__ == "__main__":
    main()
