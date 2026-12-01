# The Wilds (Minecraft Bedrock add-on)

Creatures, companions and wonders. Build **0.0.33**. Works alone; Guilds+ support is optional and detected at runtime.
Owner and Creative Director: michalskijoshua. Start with `CLAUDE.md` (rules), then `CHANGELOG.md` and `AUDIT_TRACKER.md`.

## Layout

| Path | What |
|---|---|
| `TheWilds_BP/` | Behaviour pack: entities, items, blocks, recipes, spawn rules, scripts (`@minecraft/server` 2.6.0, `-ui` 2.0.0) |
| `TheWilds_BP/scripts/main.js` | Entry point: loads every feature module, player commands, debug log switch |
| `TheWilds_BP/scripts/dev/tests.js` | Server test hooks (`/scriptevent wilds:test <cmd> x y z ...`) and tips for the headless server |
| `TheWilds_RP/` | Resource pack: client entities, render/animation controllers, geometry, textures, sounds |
| `assets/` | Sources the build tools read: Codex's models (`*.bbmodel`), Phase II clips and lantern art, armour models and icons |
| `assets/phase_ii/` | Codex's Phase II delivery notes: README, asset mapping, clip timings, emissive masks, contact sheet |
| `tools/*_build.py` | Generators: `kindlesprite_build`, `lynx_build`, `landmark_build`, `armour_build`, `egg_build`, `bloomling_build`, `tusk_looks`, `wilds_models` (share `wilds_common.py`) |
| `tools/guilds_compat.py` | Checks The Wilds against a Guilds+ build (shared ids, hidden files, identical recipes, hooks) |
| `tools/set_version.py`, `tools/package.sh` / `package.ps1` | Version bump; build `dist/TheWilds_v<ver>.mcaddon` |
| `tools/bds_install`, `bds_run`, `bds_send` (`.sh` / `.ps1`) | Headless Bedrock Dedicated Server tests |
| `tools/tests/run.sh` | Script unit tests against a small `@minecraft/server` mock |
| `CHANGELOG.md`, `AUDIT_TRACKER.md` | What changed per version; every QA ticket and Phase II item with its test status |
| `HANDOFF.md`, `PHASE0_REPORT.md`, `CODEX_HANDOFF_*.md`, `GUILDS_PATCH_PROPOSAL.md` | Earlier handoffs and reports (history) |

The current design and handoff documents live on the Director's Google Drive ("THE WILDS ... Phase II ...").
