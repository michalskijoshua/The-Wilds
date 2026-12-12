# The Wilds: rules of the house

A Minecraft **Bedrock** add-on: wild creatures, companions, mounts and landmark wonders. Version **0.0.43**.
Companion add-on: **Guilds+** (`michalskijoshua/GuildsPlus`). The Wilds works alone; Guilds+ is detected at runtime.

## Who's who
- **The Director** (owner, Creative Director, **not a coder**) makes every design decision and playtests on Android.
  Plain words, analogies, condensed: headers, then the short report. GitHub as a recipe book (branch = draft copy,
  push = send to GitHub, pull request = ask to copy the draft into the official book, merge = the Director says yes).
- **Codex** makes models, textures and clips from briefs. Never redraw or resize its art; renaming bones is fine.
- **Claude** writes the code and tools and tests on a Linux Bedrock Dedicated Server.
- Design and handoff docs are on the Director's Drive ("THE WILDS ... Phase II ..."). The Director overrode the docs'
  "small patches, keep ids and saves" rule (29-30 Nov 2026): big patches are fine, clean installs on a new world, no
  migration code. Unapproved designs stay pending; don't invent gameplay the docs mark OPEN.

## Rules
- Every id, event, world key, tag and script event starts with `thewilds:`. Never edit Guilds+ or vanilla definitions.
  A needed Guilds+ change becomes a written proposal (`GUILDS_PATCH_PROPOSAL.md`).
- No experimental toggles. Scripts: `@minecraft/server` 2.6.0, `-ui` 2.0.0, min engine 1.26.10.
- **Looks switch on vanilla queries only** (`q.variant`, `q.mark_variant`, `q.skin_id`), never entity properties.
  No `q.attack_time` in client files (Android).
- **Component groups:** removing a group strips its components outright. Groups that swap (e.g. the Kindlesprite
  modes) must each carry the full set of components they touch.
- Records are the truth (`core/store.js` one property per record; Kindlesprite `thewilds:ks:<bond>`): change them first,
  then entities and items; never infer death from an unloaded lookup.

## Build and test
```bash
python3 tools/kindlesprite_build.py      # (and lynx_build, armour_build, landmark_build, egg_build, wildlife_build ...)
python3 tools/set_version.py 0.0.43      # bump for every build handed to the Director
bash tools/package.sh                    # dist/TheWilds_v<ver>.mcaddon (runs tools/check_pack.py first)
bash tools/tests/run.sh                  # unit tests
python3 tools/guilds_compat.py <GuildsPlus>/build    # after Guilds+: NO_PACKAGE=1 python3 tools/combine.py
```
- Every build tool is idempotent: running it twice must change nothing (they share `tools/wilds_common.py`).
- `tools/weapon_build.py` (creature weapons from `assets/weapons/*.bbmodel`), `tools/sound_build.py` (Codex's cue list
  `docs/codex/sound-cues.json` -> sound_definitions + entity sounds); weapon specialties live in `scripts/weapons.js`.
- Generated files: edit the tool, not its output (`kindlesprite`, `frost_lynx`, landmarks, armour, eggs, Tuskbeast looks,
  every Phase II creature: `tools/wildlife_build.py` writes their entities, spawn rules, looks and `scripts/wildlife_data.js`).
- The RP manifest declares `"capabilities": ["pbr"]` (`set_version.py` writes it, `check_pack.py` requires it): one pack without it switches Vibrant Visuals off for the whole world.
- **Geometry lives under `models/entity/` (attachables in `models/entity/attachables/`) or `models/blocks/`**: the game
  ignores other folders (0.0.38 armour and weapons were invisible). Never add `armor_offset.*` locators, and all looks of one entity keep their `body` bone in one place (the game builds that marker from it; Tuskbeast uses `torso`).
- Codex's models face +Z; the tools turn them to Bedrock's -Z (`tools/armour_models.flipped`). Whole-body armour models are
  split into the four pieces by `tools/armour_models.py` (an assignment table per set in `tools/armour_build.py`).
- Fights go through `scripts/core/fight.js` (warning, one hit per attack, cooldowns, leash); new creatures register there.
  Queued hits carry the fight's token and re-check everything at impact; species pace with `gap`; `hold()` keeps one out.
- Every Tuskbeast shot (tower, seated guards' own arrows, bolt bonus) asks `tusk/target.js` `mayShoot` (Howdah mode).
  Guild relations/land come only from Guilds+'s `wilds:guilds_diplomacy` event (`core/diplomacy.js`); unknown = protected.
- **Damage goes through `core/damage.js`** (one before-hurt subscription): `onDamage("gate"|"modify"|"final", ...)` for
  permission, numbers and lethal protection (in that order), `onLanded` for side effects of hits that really landed.
  Never subscribe `world.beforeEvents.entityHurt` directly.
- Unique rewards use `core/txn.js` `giveKept` (never dropped). Saved creature states use real-time deadlines (Colossus).
- Decisions the Director delegated (1 Dec 2026) are logged in `docs/DECISIONS_v<ver>.md`; designs from scratch
  (unapproved armour builds, candidate weapons) need the Director before they are enabled.
- Server: `bash tools/bds_install.sh -s <bds> -g <GuildsPlus>/build -f`, `bash tools/bds_run.sh <bds> 3000` (background),
  `bash tools/bds_send.sh <bds> <wait> "<command>" ...`. Test hooks: `scripts/dev/tests.js` (its header has the tips:
  the world is not flat, test on a platform at y 100; wild sprites need `ks_wild`; Guilds+ guards must be hired
  through the Guilds+ test build, summoned ones turn into pillagers).
- Record results in `AUDIT_TRACKER.md` and `CHANGELOG.md`. "Server-tested" never means "device-tested".
