# THE WILDS | Marketplace Readiness & Release Tracker (started 12 Dec 2026)

Base: branch ccr-26a6c58e-7awxik (0.0.42). Handoff: Drive "Claude Handoff, Marketplace Readiness & Armour Fix (2026-12-12)".
Rules: feature freeze; fix only release blockers; no push, publish or payment without the Director.

## Decisions
| # | Decision | Who | Status |
|---|---|---|---|
| D1 | Namespace becomes `thewilds:` (matches Guilds+'s single `guildsplus:`) | Claude's call, Director delegated 12 Dec | Decided; rename pass NOT done yet |
| D2 | Shrink big textures | Director | Pending (nothing shrunk) |

## P1: armour arms and legs did not move
- Cause: arm/leg parts hung under `body` (via `wilds_chestplate`), so they followed the chest only. 28 geometries (27 pieces + Grave Sentinel glow layer).
- Fix: `tools/armour_models.py`: a bone with its own player-bone assignment hangs from that bone (pivots are absolute, so parts keep their place; the tool asserts no rotated ancestor is skipped). Art untouched.
- Guard: `tools/check_pack.py` check 5 stops the build if a helmet lacks head, a chestplate body/rightArm/leftArm, leggings/boots rightLeg/leftLeg. Against the 0.0.42 files it reports 28 problems; now 0.
- Status: **fixed in files, device test pending.** Director to wear each set (walk, sprint, swing, sneak, ride; 1st/3rd person; phone, Switch 2) and check Guilds+ guards in Wilds armour.

## Audit (Marketplace) - measured on 0.0.42
| Item | Result | Class | Status |
|---|---|---|---|
| Size | RP 43 MB + BP 3 MB unpacked (guideline under 25 MB) | public recommendation | open: compact JSON, then list big textures |
| Files | 1,212 | public recommendation | OK |
| Biggest files | animation JSON up to 1.9 MB each | | compact JSON should help most |
| Longest pack path | 79 chars (limit 80, Switch) | field-found by Guilds+ | OK but no margin; add a build stop |
| RP pack_scope | missing | public recommendation | open |
| RP depends on BP | missing | public recommendation | open |
| PBR capability | present | keep | OK |
| Namespace | `wilds:` generic | public recommendation | D1, rename pending |
| No experiments / beta APIs / vanilla overrides | not yet checked | official | open |
| Item icons, crafting tabs | not yet checked | official | open |
| Creator Tools validator | not yet run | official | open |
| Marketplace partner facts | partner page unreachable for Guilds+ | | Unknown |

## Guilds+ 0.9.46 compatibility (accept old and new ids): open
Guard types, `guilds:stop`, crop blocks/age. Update `tools/guilds_compat.py` check 6; test against Guilds+ master.

## Automated results
- `tools/tests/run.sh`: pass. `tools/check_pack.py`: 0 problems. BDS run: not yet.

## Verdict so far: Not Ready (audit and compat work open)
