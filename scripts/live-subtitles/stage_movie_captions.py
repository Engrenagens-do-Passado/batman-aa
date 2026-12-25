"""Prepare an Asylum playback catalog without modifying the editor database."""

import argparse
from contextlib import closing
from fnmatch import fnmatchcase
import hashlib
import json
from pathlib import Path
import re
import sqlite3

# Reviewed attributions for the English GOTY scene. Preserve unknown speakers.
STYLES = {
    "Batman": ("Batman", 0x83CEFF),
    "Jim_Gordon": ("Jim Gordon", 0xFFCC76),
    "Joker": ("Joker", 0xB5ED80),
    "Bob_Johnson": ("Bob Johnson", 0xE0B8FF),
    "Frank_Boles": ("Frank Boles", 0xFFAF90),
    "Aaron_Cash": ("Aaron Cash", 0xFFCC76),
    "William_North": ("William North", 0xA0E7EF),
    "Warden": ("Warden Sharp", 0xFFCC76),
    "Harley_Quinn": ("Harley Quinn", 0xFFA3BE),
    "Oracle": ("Oracle", 0xD3B7FF),
    "Riddler": ("Riddler", 0x8DEAC2),
    "Zsasz": ("Zsasz", 0xFFAF90),
    "Penny_Young": ("Dr. Young", 0xFFCC76),
    "Amadeus_Arkham": ("Amadeus Arkham", 0xDAC5FF),
    "Bruce_Wayne": ("Bruce Wayne", 0x83CEFF),
    "Thomas_Wayne": ("Thomas Wayne", 0xAED8FF),
    "Martha_Wayne": ("Martha Wayne", 0xF6BFFF),
    "Scarecrow": ("Scarecrow", 0xFFD67A),
    "Poison_Ivy": ("Poison Ivy", 0xA6E9AD),
    "Bane": ("Bane", 0xFFA485),
    "Killer_Croc": ("Killer Croc", 0xBFE3A2),
    "Guard": ("Guard", 0xA0E7EF),
    "Henchman": ("Henchman", 0xFFB592),
    "Arkham_PA": ("Arkham PA", 0xCFD6E7),
    "Hostage": ("Hostage", 0xFFE0A8),
    "Orderly": ("Orderly", 0xC3DDFF),
    "Janitor": ("Janitor", 0xDBD1FF),
    "Doctor": ("Doctor", 0xD5FFD4),
    "Kellerman": ("Kellerman", 0xD5FFD4),
}
for role in ("Adrian_Chen", "Carl Todd", "Eddie_Burlow", "Gretchen_Whistler", "Henry_Smith",
             "Ian_Kennedy", "Jack_Ryder", "Jordan_Fraser", "Louie_Green", "Robert_Stirling",
             "Sarah_Cassidy", "Zach_Franklin"):
    STYLES[role] = (role.replace("_", " "), 0xC5DDFF)
for number in range(1, 7):
    STYLES[f"Henchman_{number}"] = STYLES["Henchman"]
for number in range(1, 5):
    STYLES[f"Masked_Guard{number}"] = STYLES["Guard"]
for number in range(1, 3):
    STYLES[f"Masked_Orderly{number}"] = STYLES["Orderly"]

# Only reviewed event namespaces are eligible. A voice preset alone cannot identify an actor.
SPEECH_BANKS = {
    "Batman": "Batman", "Croc": "Killer_Croc", "Harley": "Harley_Quinn", "IVY": "Poison_Ivy",
    "Riddler": "Riddler", "Joker_Predator": "Joker", "Scarecrow_Taunts": "Scarecrow",
    "Enemy_zsasz": "Zsasz", "Bane": "Bane", "Venom_J": "Joker", "Challenge": "Joker",
    "Enemy_H1": "Henchman", "Enemy_H2": "Henchman", "Enemy_H1_Combat": "Henchman",
    "Enemy_H2_Combat": "Henchman", "Venom_H1": "Henchman",
    "Enemy_G1_PI": "Guard", "Enemy_G2_PI": "Guard", "VOA": "Arkham_PA",
}
SPEECH_PATTERNS = {
    "Speech-Max_C1.Max_C1_CH1_J_Quips_*": "Joker",
    "Speech-Max_A1.Max_A1_CH1_BM_G2_02": "Batman",
    "Speech-Max_A1.Max_A1_CH1_BM_G2_01": "Guard",
    "Speech-Max_A1.Max_A1_CH1_G1_G3_G8_Tunnel_intro_07": "Joker",
    "Speech-Generic_guards.Generic_guards_Cash_*": "Aaron_Cash",
    "Speech-Generic_guards.Generic_guards_Ch1_Cash_Post_scan*": "Aaron_Cash",
    "Speech-Generic_guards.Generic_guards_CH1_Warden_Post_Joker*": "Warden",
    "Speech-Generic_guards.Generic_guards_CH1_YOUNG_Post_Joker*": "Penny_Young",
    "Speech-Generic_guards.Generic_guards_sarah_*": "Sarah_Cassidy",
}
for bank, role in SPEECH_BANKS.items():
    SPEECH_PATTERNS[f"Speech-{bank}.{bank}_*"] = role
for bank, role in {"Bane": "Bane", "Croc": "Killer_Croc", "Harley": "Harley_Quinn",
                   "Ivy": "Poison_Ivy", "Joker": "Joker", "Venom_Joker": "Joker",
                   "Scarecrow": "Scarecrow"}.items():
    SPEECH_PATTERNS[f"Speech-Game_over.Game_over_{bank}_*"] = role
ROLES = {
    "Batman": ["01", "03", "12", "16"],
    "Jim_Gordon": ["02", "05", "11", "13"],
    "Bob_Johnson": ["04", "06"],
    "Joker": ["07", "09", "10", "18", "21"],
}


def label_speech(db: sqlite3.Connection) -> None:
    """Apply bounded path rules to missing credits, refusing competing claims on a single wave."""
    # Keep wildcard credits limited to the reviewed script. A speaker correction in the editor
    # does not change this fingerprint, but a new path or changed wording requires review.
    script = db.execute(
        "SELECT DISTINCT path, body FROM event e JOIN localized_cue c ON e.id=c.event_id "
        "WHERE e.id LIKE 'wave:%' ORDER BY path,body"
    ).fetchall()
    encoded = json.dumps(script, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if hashlib.sha256(encoded).hexdigest() != "1dbdb5a26c445986736a02241e8145f2f9709d970e8cbdf4af8a06b7ba44abab":
        raise ValueError("Review speech labels for this localization first")
    banks = json.loads(Path(__file__).with_name("asylum_speech.json").read_text(encoding="utf-8"))
    updates = []
    for path, in db.execute(
        "SELECT DISTINCT path FROM event e JOIN cue c ON e.id=c.event_id "
        "WHERE e.id LIKE 'wave:%' AND c.speaker_id IS NULL"
    ):
        roles = {role for pattern, role in SPEECH_PATTERNS.items() if fnmatchcase(path, pattern)}
        bank, _, cue = path.removeprefix("Speech-").partition(".")
        prefix = bank + "_"
        if cue.startswith(prefix):
            key = re.sub(r"^ch[0-9]+_", "", cue[len(prefix):].lower())
            for role, patterns in banks.get(bank, {}).items():
                if any(fnmatchcase(key, pattern.lower()) for pattern in patterns):
                    roles.add(role)
        if len(roles) > 1 or not roles.issubset(STYLES):
            raise ValueError(f"Conflicting or undefined credits for {path}: {sorted(roles)}")
        if roles:
            updates.append((roles.pop(), path))
    db.executemany(
        "UPDATE cue SET speaker_id=? WHERE speaker_id IS NULL AND "
        "event_id IN (SELECT id FROM event WHERE id LIKE 'wave:%' AND path=?)", updates,
    )


def label_movie(db: sqlite3.Connection, event: str, roles: dict[str, list[str]]) -> None:
    """Apply the editorial labels only to the reviewed English script and preserve existing credits."""
    evidence = db.execute("SELECT provenance FROM source WHERE id=?", (event,)).fetchone()
    if not evidence or json.loads(evidence[0])["localizationHash"] != (
        "1f953b287ce1ab6dea5163b780f44ad5e3ea4227508f751c5e863d9b2e9d90a3"
    ):
        raise ValueError("Review movie labels for this localization first")
    # The defeat film is numbered 707 on disk but uses scene 708 in localization.
    scene = "708" if event == "movie:707_JokerDefeat" else event[6:9]
    claimed = set()
    for speaker, keys in roles.items():
        if speaker not in STYLES:
            raise ValueError("Undefined movie credit " + speaker)
        for key in keys:
            cue = "CH" + scene[0] + "_" + scene + (key if key.startswith("A.") else "." + key)
            if cue in claimed:
                raise ValueError("Duplicate movie credit " + cue)
            claimed.add(cue)
            updated = db.execute(
                "UPDATE cue SET speaker_id=coalesce(speaker_id, ?) WHERE event_id=? AND id=?",
                (speaker, event, cue),
            )
            if updated.rowcount != 1:
                raise ValueError("Unexpected scene key " + cue)


def coverage(db: sqlite3.Connection, original: sqlite3.Connection) -> dict:
    """Count only labels that survive the game's whitespace and shared-wording checks."""
    groups = {}
    source_credits = original.execute(
        "SELECT count(speaker_id) FROM localized_cue WHERE event_id LIKE 'wave:%'"
    ).fetchone()[0]
    speech = db.execute(
        "SELECT event_id, body, name, rgb FROM localized_cue WHERE event_id LIKE 'wave:%' ORDER BY event_id"
    ).fetchall()
    for event, body, name, rgb in speech:
        key = re.sub(r"[ \t\r\n]+", " ", body).strip(" ")
        groups.setdefault(key, {})[event] = (name, rgb)
    roles = {"Henchman", "Guard", "Orderly", "Doctor", "Arkham PA", "Hostage", "Janitor"}
    named = generic = 0
    pending = []
    for entries in groups.values():
        credits = set(entries.values())
        name, _ = next(iter(credits))
        if len(credits) > 1 or name is None:
            pending.append({"reason": "ambiguous" if len(credits) > 1 else "unknown", "events": list(entries)})
        elif name in roles:
            generic += 1
        else:
            named += 1
    movies, timed, labeled = db.execute(
        "SELECT count(DISTINCT event_id), count(*), count(name) FROM localized_cue "
        "WHERE event_id LIKE 'movie:%' AND end_ms IS NOT NULL"
    ).fetchone()
    return {
        "movies": {"tracks": movies, "timed": timed, "credited": labeled},
        "speech": {"events": len(speech), "sourceCredits": source_credits,
                   "addedCredits": sum(row[2] is not None for row in speech) - source_credits,
                   "distinct": len(groups), "character": named, "role": generic, "uncredited": len(pending)},
        "review": pending,
    }


def stage_gameplay_draw(folder: Path) -> None:
    """Stage an optional draw binding for the exact Steam GOTY build alongside the database."""
    template = Path(__file__).parent / "pack/builds/steam-goty-1.0/hooks.json"
    hooks = json.loads(template.read_text(encoding="utf-8"))
    # Read the chosen UE3 subtitle array once. Preserve the group in EBX and let the
    # existing loop decrement the returned native row count in ESI, including zero.
    stage_binding(folder, hooks, "asylum-caption", "0x0095DD4D", "8BD88B7310",
                  "8BD8 FF7310 FF730C", "HelenAsylumSpeechRows", "83C408 8BF0")
    # Every exit, including silence, runs this epilogue. Publish before restoring registers.
    stage_binding(folder, hooks, "asylum-caption-end", "0x0095DDDB", "5F5E5D5B83C410",
                  "", "HelenAsylumSpeechEnd", "5F5E5D5B83C410")
    with (folder / "hooks.json").open("x", encoding="utf-8") as stream:
        json.dump(hooks, stream, indent=2)


def stage_binding(folder: Path, hooks: dict, name: str, rva: str, original: str,
                  before: str, export: str, after: str) -> None:
    """Bind a game-specific display callback through HelenHook's verified pack relocations."""
    prefix = bytes.fromhex(before + " B8")
    bridge = prefix + bytes.fromhex("00000000 FFD0 " + after + " E900000000")
    size = len(bytes.fromhex(original))
    hooks["hooks"].append({
        "id": name,
        "module": "ShippingPC-BmGame.exe",
        "rva": rva,
        "expectedBytes": original,
        "action": "inline-jump-to-pack-blob",
        "overwriteLength": size, "resumeOffsetFromTarget": size,
        "blob": {
            "assetPath": "assets/native/" + name + ".bin", "entryOffset": 0,
            "relocations": [
                {"offset": len(prefix), "encoding": "abs32", "source": {
                    "kind": "module-export", "module": "HelenGameHook.dll", "export": export
                }},
                {"offset": len(bridge) - 4, "encoding": "rel32", "source": {"kind": "hook-resume"}},
            ],
        },
    })
    with (folder / (name + ".bin")).open("xb") as stream:
        stream.write(bridge)


def stage(source: Path, destination: Path, gameplay: bool = False) -> None:
    """Build a standalone pack, optionally retaining event-driven speech alongside timed movies."""
    with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as original:
        if original.execute("PRAGMA application_id").fetchone()[0] != 1212371024 or original.execute(
            "PRAGMA user_version"
        ).fetchone()[0] != 1:
            raise ValueError("Unsupported HelenCaptions schema")
        if original.execute("SELECT title_id,build_id FROM game").fetchall() != [
            ("batman-arkham-asylum", "GOTY-PC-576-21-INT")
        ]:
            raise ValueError("Incorrect game or edition")
        with closing(sqlite3.connect(":memory:")) as output:
            original.backup(output)
            output.execute("PRAGMA foreign_keys=ON")
            with output:
                if gameplay:
                    # Keep the audit trail in the editor. The player only needs IDs and localized lines.
                    output.execute(
                        "UPDATE source SET provenance='{}' WHERE id IN "
                        "(SELECT source_id FROM event WHERE id LIKE 'wave:%')"
                    )
                    label_speech(output)
                else:
                    output.execute("DELETE FROM wording WHERE event_id NOT LIKE 'movie:%'")
                    output.execute("DELETE FROM cue WHERE event_id NOT LIKE 'movie:%'")
                    output.execute("DELETE FROM event WHERE id NOT LIKE 'movie:%'")
                    output.execute("DELETE FROM source WHERE id NOT IN (SELECT source_id FROM event)")
                for speaker, (name, rgb) in STYLES.items():
                    if not gameplay and speaker not in ROLES:
                        continue
                    output.execute(
                        "INSERT INTO speaker VALUES(?, 'en', ?, ?) ON CONFLICT(id,locale) DO NOTHING",
                        (speaker, name, rgb),
                    )
                label_movie(output, "movie:106_Joker_escapes", ROLES)
                if gameplay:
                    movies = Path(__file__).with_name("asylum_movies.json")
                    for event, roles in json.loads(movies.read_text(encoding="utf-8")).items():
                        label_movie(output, event, roles)
            output.execute("VACUUM")
            if output.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or output.execute(
                "PRAGMA foreign_key_check"
            ).fetchall():
                raise ValueError("Invalid movie pack")
            with destination.open("xb") as stream:
                stream.write(output.serialize())
            if gameplay:
                with (destination.parent / "coverage.json").open("x", encoding="utf-8") as report:
                    json.dump(coverage(output, original), report, indent=2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--gameplay", action="store_true", help="Include localized wave events")
    options = parser.parse_args()
    stage(options.source, options.destination, options.gameplay)
    if options.gameplay:
        stage_gameplay_draw(options.destination.parent)
