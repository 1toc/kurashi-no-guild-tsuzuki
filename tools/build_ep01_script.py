from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]

# 第1話「もう一度、海へ。」各幕ごとの明示的会話・演出マッピング
# 原稿（data/scenes.json）の段落番号 p001.. に対して1対1で定義し、本文は1文字も改変しない。
SPEAKERS = {
    "ep01-s01": {
        "p010": ("receptionist", "normal"),
        "p017": ("baldo", "serious"),
        "p019": ("protagonist", "confused"),
        "p020": ("baldo", "serious"),
        "p021": ("protagonist", "confused"),
        "p023": ("baldo", "serious"),
        "p029": ("baldo", "serious"),
        "p031": ("baldo", "serious"),
        "p035": ("protagonist", "normal"),
    },
    "ep01-s02": {
        "p005": ("engineer", "smile"),
        "p007": ("engineer", "normal"),
        "p011": ("baldo", "smile"),
        "p021": ("protagonist", "anxious"),
        "p023": ("baldo", "confused"),
        "p024": ("protagonist", "serious"),
        "p025": ("baldo", "angry"),
        "p030": ("engineer", "serious"),
        "p032": ("baldo", "angry"),
        "p034": ("baldo", "angry"),
    },
    "ep01-s03": {
        "p008": ("receptionist", "normal"),
        "p009": ("protagonist", "confused"),
        "p010": ("receptionist", "normal"),
        "p020": ("mira", "smile"),
        "p022": ("mira", "smile"),
        "p024": ("protagonist", "normal"),
        "p025": ("mira", "sad"),
        "p028": ("protagonist", "normal"),
        "p029": ("mira", "anxious"),
        "p030": ("protagonist", "confused"),
        "p031": ("mira", "sad"),
        "p033": ("mira", "anxious"),
        "p035": ("mira", "sad"),
        "p037": ("noah", "smile"),
        "p040": ("noah", "normal"),
        "p041": ("protagonist", "smile"),
        "p042": ("noah", "smile"),
        "p045": ("noah", "smile"),
    },
    "ep01-s04": {
        "p006": ("baldo", "serious"),
        "p008": ("baldo", "serious"),
        "p010": ("baldo", "anxious"),
        "p016": ("protagonist", "anxious"),
        "p018": ("baldo", "angry"),
        "p019": ("protagonist", "anxious"),
        "p020": ("baldo", "angry"),
        "p029": ("baldo", "serious"),
        "p033": ("baldo", "surprised"),
        "p035": ("baldo", "sad"),
        "p039": ("baldo", "sad"),
        "p040": ("protagonist", "normal"),
        "p041": ("baldo", "serious"),
        "p043": ("baldo", "sad"),
    },
    "ep01-s05": {
        "p013": ("baldo", "sad"),
        "p014": ("protagonist", "surprised"),
        "p015": ("baldo", "sad"),
        "p016": ("protagonist", "anxious"),
        "p017": ("baldo", "sad"),
        "p019": ("baldo", "sad"),
        "p027": ("receptionist", "normal"),
        "p028": ("baldo", "normal"),
        "p029": ("receptionist", "normal"),
        "p032": ("baldo", "normal"),
        "p033": ("receptionist", "normal"),
        "p034": ("baldo", "normal"),
        "p035": ("receptionist", "smile"),
        "p036": ("baldo", "normal"),
        "p038": ("baldo", "smile"),
        "p040": ("baldo", "smile"),
        "p042": ("baldo", "smile"),
        "p043": ("receptionist", "smile"),
        "p044": ("baldo", "smile"),
        "p047": ("baldo", "sad"),
        "p049": ("baldo", "sad"),
        "p051": ("receptionist", "serious"),
        "p052": ("baldo", "sad"),
        "p053": ("receptionist", "serious"),
        "p056": ("baldo", "serious"),
    },
    "ep01-s06": {
        "p018": ("receptionist", "normal"),
        "p019": ("protagonist", "serious"),
        "p020": ("receptionist", "normal"),
        "p021": ("protagonist", "confused"),
        "p026": ("receptionist", "smile"),
        "p035": ("protagonist", "normal"),
        "p037": ("baldo", "confused"),
        "p038": ("protagonist", "serious"),
        "p039": ("baldo", "confused"),
        "p040": ("protagonist", "normal"),
        "p041": ("baldo", "angry"),
        "p043": ("baldo", "sad"),
        "p046": ("fishing_friend", "smile"),
        "p050": ("baldo", "normal"),
        "p051": ("fishing_friend", "smile"),
        "p052": ("baldo", "smile"),
        "p055": ("fishing_friend", "smile"),
        "p056": ("baldo", "sad"),
        "p057": ("fishing_friend", "normal"),
        "p060": ("fishing_friend", "smile"),
        "p061": ("baldo", "serious"),
        "p063": ("baldo", "confused"),
        "p064": ("fishing_friend", "confused"),
        "p065": ("baldo", "serious"),
        "p067": ("fishing_friend", "normal"),
        "p069": ("fishing_friend", "smile"),
        "p074": ("baldo", "smile"),
        "p077": ("baldo", "smile"),
        "p083": ("mira", "smile"),
        "p085": ("noah", "smile"),
        "p087": ("baldo", "smile"),
        "p088": ("noah", "confused"),
        "p089": ("baldo", "smile"),
    },
    "ep01-s07": {
        "p007": ("fishing_friend", "smile"),
        "p008": ("baldo", "normal"),
        "p009": ("fishing_friend", "smile"),
        "p010": ("baldo", "normal"),
        "p022": ("baldo", "normal"),
        "p023": ("fishing_friend", "smile"),
        "p030": ("noah", "smile"),
        "p032": ("baldo", "smile"),
        "p051": ("noah", "confused"),
        "p052": ("baldo", "normal"),
        "p056": ("baldo", "smile"),
        "p058": ("noah", "surprised"),
        "p059": ("baldo", "smile"),
        "p067": ("noah", "smile"),
        "p068": ("baldo", "normal"),
        "p069": ("noah", "smile"),
        "p076": ("baldo", "smile"),
        "p078": ("baldo", "smile"),
    },
    "ep01-s08": {
        "p002": ("baldo", "smile"),
        "p003": ("protagonist", "smile"),
        "p008": ("baldo", "smile"),
        "p010": ("protagonist", "normal"),
        "p011": ("baldo", "normal"),
        "p012": ("protagonist", "confused"),
        "p013": ("baldo", "smile"),
        "p015": ("baldo", "smile"),
        "p017": ("baldo", "smile"),
        "p018": ("protagonist", "smile"),
        "p019": ("baldo", "serious"),
        "p020": ("protagonist", "normal"),
        "p021": ("baldo", "normal"),
        "p024": ("baldo", "smile"),
        "p026": ("baldo", "smile"),
        "p034": ("receptionist", "normal"),
        "p036": ("protagonist", "confused"),
        "p040": ("receptionist", "smile"),
        "p042": ("receptionist", "smile"),
        "p056": ("visitor", "normal"),
        "p059": ("protagonist", "smile"),
    },
}

# 場面ごとの初期演出および段落前の背景・立ち絵切り替え
STAGE_CUES = {
    "ep01-s01": {
        "locationId": "guild",
        "init": [
            {"type": "background", "assetId": "bg_guild_interior", "locationId": "guild", "ambient": "guild_dusk"},
            {"type": "character", "characterId": "receptionist", "position": "left", "expression": "normal", "visible": True, "priority": 1},
        ],
        "before": {
            "p012": [{"type": "character", "characterId": "baldo", "position": "right", "expression": "serious", "visible": True, "priority": 2}],
            "p036": [{"type": "expression", "characterId": "baldo", "expression": "smile"}],
            "p037": [{"type": "sound", "assetId": "se_tea"}],
        },
    },
    "ep01-s02": {
        "locationId": "workshop",
        "init": [
            {"type": "background", "assetId": "bg_workshop", "locationId": "workshop", "ambient": None},
            {"type": "character", "characterId": "baldo", "position": "left", "expression": "normal", "visible": True, "priority": 1},
            {"type": "character", "characterId": "engineer", "position": "right", "expression": "normal", "visible": True, "priority": 2},
        ],
        "before": {
            "p013": [{"type": "background", "assetId": "bg_vehicle_course", "locationId": "workshop", "ambient": None}],
        },
    },
    "ep01-s03": {
        "locationId": "guild",
        "init": [
            {"type": "background", "assetId": "bg_guild_interior", "locationId": "guild", "ambient": "guild_dusk"},
            {"type": "character", "characterId": "receptionist", "position": "center", "expression": "normal", "visible": True, "priority": 1},
        ],
        "before": {
            "p012": [
                {"type": "character", "characterId": "receptionist", "visible": False},
                {"type": "background", "assetId": "bg_baldo_home", "locationId": "residential", "ambient": None},
                {"type": "character", "characterId": "mira", "position": "center", "expression": "normal", "visible": True, "priority": 1},
            ],
            "p036": [
                {"type": "character", "characterId": "mira", "position": "left", "expression": "normal", "visible": True, "priority": 1},
                {"type": "character", "characterId": "noah", "position": "right", "expression": "smile", "visible": True, "priority": 2},
            ],
        },
    },
    "ep01-s04": {
        "locationId": "canal_plaza",
        "init": [
            {"type": "background", "assetId": "bg_canal_town", "locationId": "canal_plaza", "ambient": None},
            {"type": "character", "characterId": "baldo", "position": "center", "expression": "serious", "visible": True, "priority": 1},
        ],
        "before": {
            "p022": [
                {"type": "background", "assetId": "bg_vehicle_course", "locationId": "workshop", "ambient": None},
                {"type": "character", "characterId": "baldo", "position": "left", "expression": "serious", "visible": True, "priority": 1},
                {"type": "character", "characterId": "engineer", "position": "right", "expression": "normal", "visible": True, "priority": 2},
            ],
            "p037": [
                {"type": "character", "characterId": "engineer", "visible": False},
                {"type": "background", "assetId": "bg_canal_town", "locationId": "canal_plaza", "ambient": None},
                {"type": "character", "characterId": "baldo", "position": "center", "expression": "sad", "visible": True, "priority": 1},
            ],
        },
    },
    "ep01-s05": {
        "locationId": "guild",
        "init": [
            {"type": "background", "assetId": "bg_guild_interior", "locationId": "guild", "ambient": "rain"},
            {"type": "character", "characterId": "receptionist", "position": "left", "expression": "normal", "visible": True, "priority": 1},
        ],
        "before": {
            "p010": [{"type": "sound", "assetId": "se_door"}],
            "p011": [{"type": "character", "characterId": "baldo", "position": "right", "expression": "sad", "visible": True, "priority": 2}],
            "p026": [{"type": "sound", "assetId": "se_tea"}],
        },
    },
    "ep01-s06": {
        "locationId": "guild",
        "init": [
            {"type": "background", "assetId": "bg_guild_interior", "locationId": "guild", "ambient": "guild_dusk"},
        ],
        "before": {
            "p017": [{"type": "character", "characterId": "receptionist", "position": "center", "expression": "normal", "visible": True, "priority": 1}],
            "p034": [
                {"type": "character", "characterId": "receptionist", "visible": False},
                {"type": "background", "assetId": "bg_baldo_home", "locationId": "residential", "ambient": None},
                {"type": "character", "characterId": "baldo", "position": "center", "expression": "confused", "visible": True, "priority": 1},
            ],
            "p046": [
                {"type": "character", "characterId": "baldo", "position": "left", "expression": "normal", "visible": True, "priority": 1},
                {"type": "character", "characterId": "fishing_friend", "position": "right", "expression": "smile", "visible": True, "priority": 2},
            ],
            "p071": [{"type": "character", "characterId": "fishing_friend", "visible": False}],
            "p082": [
                {"type": "character", "characterId": "mira", "position": "right", "expression": "smile", "visible": True, "priority": 2},
            ],
            "p084": [
                {"type": "character", "characterId": "mira", "visible": False},
                {"type": "character", "characterId": "noah", "position": "right", "expression": "smile", "visible": True, "priority": 2},
            ],
        },
    },
    "ep01-s07": {
        "locationId": "residential",
        "init": [
            {"type": "background", "assetId": "bg_baldo_home", "locationId": "residential", "ambient": None},
            {"type": "character", "characterId": "baldo", "position": "left", "expression": "normal", "visible": True, "priority": 1},
            {"type": "character", "characterId": "noah", "position": "right", "expression": "normal", "visible": True, "priority": 2},
        ],
        "before": {
            "p006": [{"type": "character", "characterId": "fishing_friend", "position": "center", "expression": "smile", "visible": True, "priority": 3}],
            "p018": [{"type": "background", "assetId": "bg_canal_town", "locationId": "canal_plaza", "ambient": None}],
            "p026": [{"type": "background", "assetId": "bg_seaside", "locationId": "sea", "ambient": "seaside"}],
            "p060": [{"type": "character", "characterId": "fishing_friend", "position": "center", "expression": "smile", "visible": True, "priority": 3}],
        },
    },
    "ep01-s08": {
        "locationId": "guild",
        "init": [
            {"type": "background", "assetId": "bg_guild_interior", "locationId": "guild", "ambient": "guild_dusk"},
            {"type": "character", "characterId": "receptionist", "position": "left", "expression": "normal", "visible": True, "priority": 1},
            {"type": "character", "characterId": "baldo", "position": "right", "expression": "smile", "visible": True, "priority": 2},
        ],
        "before": {
            "p027": [
                {"type": "sound", "assetId": "se_door"},
                {"type": "character", "characterId": "baldo", "visible": False},
                {"type": "character", "characterId": "receptionist", "position": "center", "expression": "normal", "visible": True, "priority": 1},
            ],
            "p055": [{"type": "sound", "assetId": "se_door"}],
        },
    },
}


def main():
    scenes_data = json.loads((ROOT / "data/scenes.json").read_text(encoding="utf-8"))
    ep01_scenes = [s for s in scenes_data["scenes"] if s["episode_id"] == "ep01"]
    assert len(ep01_scenes) == 8, f"Expected 8 scenes for ep01, found {len(ep01_scenes)}"

    out_scenes = {}
    for sc in ep01_scenes:
        sid = sc["id"]
        cues = STAGE_CUES[sid]
        spk_map = SPEAKERS[sid]
        blocks = [b.strip() for b in sc["body_markdown"].replace("\r\n", "\n").split("\n\n") if b.strip()]

        events = []
        ev_counter = 0

        def next_id():
            nonlocal ev_counter
            ev_counter += 1
            return f"{sid}-e{ev_counter:03d}"

        for init_ev in cues["init"]:
            events.append({"id": next_id(), **init_ev})

        for p_idx, text in enumerate(blocks, 1):
            p_ref = f"p{p_idx:03d}"
            full_ref = f"{sid}-{p_ref}"

            for pre_ev in cues.get("before", {}).get(p_ref, []):
                events.append({"id": next_id(), **pre_ev})

            is_dialogue = text.startswith("「") and text.endswith("」")
            if is_dialogue:
                assert p_ref in spk_map, f"Missing explicit speaker mapping for {full_ref}: {text}"
                speaker_id, expr = spk_map[p_ref]
                events.append({
                    "id": next_id(),
                    "type": "dialogue",
                    "speakerId": speaker_id,
                    "expression": expr,
                    "text": text,
                    "sourceRef": full_ref,
                })
            elif (text.startswith("『") and text.endswith("』")) or text.startswith("――"):
                events.append({
                    "id": next_id(),
                    "type": "narration",
                    "style": "inscription",
                    "text": text,
                    "sourceRef": full_ref,
                })
            else:
                events.append({
                    "id": next_id(),
                    "type": "narration",
                    "style": "prose",
                    "text": text,
                    "sourceRef": full_ref,
                })

        if sc["number"] == 8:
            events.append({"id": next_id(), "type": "episodeEnd", "episodeId": "ep01"})

        out_scenes[sid] = {
            "sceneId": sid,
            "episodeId": "ep01",
            "locationId": cues["locationId"],
            "events": events,
        }

    output = {
        "schema_version": 1,
        "episodeId": "ep01",
        "title": "もう一度、海へ。",
        "scenes": out_scenes,
    }
    dest = ROOT / "data/scripts/ep01.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Built {dest} ({len(out_scenes)} scenes, {sum(len(v['events']) for v in out_scenes.values())} events)")


if __name__ == "__main__":
    main()
