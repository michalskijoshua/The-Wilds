# THE WILDS | Marketplace Readiness & Release Tracker (started 12 Dec 2026)

Base: branch ccr-26a6c58e-7awxik (0.0.42). Handoff: Drive "Claude Handoff, Marketplace Readiness & Armour Fix (2026-12-12)".
Rules: feature freeze; fix only release blockers; no push, publish or payment without the Director.

## Decisions
| # | Decision | Who | Status |
|---|---|---|---|
| D1 | Namespace `thewilds:` (matches Guilds+'s single `guildsplus:`) | Claude's call, Director delegated 12 Dec | **Done** (`tools/wilds_remap.py`). Old worlds lose Wilds content; tag `pre-thewilds-rename` rebuilds the old build |
| D2 | Shrink textures | Director | **Not needed for size** (PNGs are 4.6 of 19.2 MB). 25 textures (512/1024 px) exceed the validator's 256 KB per-texture memory budget: Director's call, nothing shrunk |

## P1: armour arms and legs did not move
- Cause: arm/leg parts hung under `body`; 28 geometries (27 pieces + Grave Sentinel glow layer).
- Fix: `tools/armour_models.py` hangs assigned arm/leg bones from their player bone (parts keep their place; art untouched; asserts no rotated skipped ancestor).
- Guard: `tools/check_pack.py` rule 5 (old files: 28 problems, new: 0).
- Status: **fixed in files, device test pending** (walk, sprint, swing, sneak, ride; 1st/3rd person; phone, Switch 2; Guilds+ guards in Wilds armour).

## Audit (Marketplace)
| Item | Result | Class | Status |
|---|---|---|---|
| Size | 46 MB -> **19.2 MB** unpacked (compact JSON in the package), under 25 MB | public recommendation | Done |
| Files | 1,212 | public recommendation | OK |
| Longest path | 79 chars (limit 80, Switch); build stops over 80 | field-found (Guilds+) | Done |
| RP pack_scope / RP depends on BP | added (`set_version.py`), checked by `check_pack.py` | public recommendation | Done |
| PBR capability | present | keep | OK |
| Namespace | `thewilds:` | public recommendation | Done |
| Experiments / beta APIs / vanilla overrides | none: `@minecraft/server` 2.6.0 + `-ui` 2.0.0 stable, no beta formats, no non-own identifiers | official | OK |
| Item icons, crafting tabs | all 0 missing (34/34 items registered on the server) | official | OK |
| Creator Tools validator (`mct validate all`) | **0 errors**, 222 warnings, 324 suggestions | official tool | see below |
| `pack_icon.png` | added to both packs (256x256), built by `tools/pack_icon_build.py` from Codex's existing icons (lit lantern, Lynx helm, Thorn Druid hood); validator warning gone | listing art | **Done, interim art: Director may swap in Codex's key art** |
| Texture memory | 25 textures over 256 KB each in memory; total 184 MB vs a skin-pack budget of 157 MB (budget meant for skin packs) | internal target / unknown for add-ons | Director |
| Validator warnings | 187 icon-list format nits (string vs array), 5 entity-field type nits, 1 block over 50 cubes | format nits | not changed (feature freeze) |
| Marketplace partner facts | partner page unreachable for Guilds+ | | Unknown |

## Guilds+ 0.9.46 compatibility: done
Both spellings accepted (guard types, stop event, crop blocks and `age`). `guilds_compat.py` against Guilds+ master (0.9.46) build: 0 problems.

## Automated results (12 Dec 2026)
- `tools/tests/run.sh`: pass. `check_pack.py`: 0 problems. `wilds_remap.py --check`: 0 left. Every build tool re-run: no change (bloomling_build needs a source argument, as before).
- BDS 1.26.65.1 with Guilds+ 0.9.46 (test build) + The Wilds 0.0.43, fresh world: both packs load, no script errors; 34/34 items; 18 of 18 creatures summon (+ internal seat_keeper); field guide loads; `caps` all true, `guildsVersion` 0.9.46 via the kept `wilds:guilds_hello`; tamed beast + Howdah built; 2 `guildsplus:` guards seated; `guildsplus:crop_corn` stage read 0 and 2.
- Not run: companions Recall/Companions-button round trip, Autumn Kindlesprite growing corn, guard crew stop firing over time, any rendering. Device test: all pending.

## Verdict: Conditionally Ready
Blocking before an upload: the Director's device test of the armour fix, and the Director's namespace consequence (old worlds). Texture memory is the Director's call.
