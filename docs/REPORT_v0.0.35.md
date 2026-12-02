# THE WILDS v0.0.35 | Claude Implementation Report — QA TW34

2 December 2026. Build: `dist/TheWilds_v0.0.35.mcaddon`, branch `ccr-26a6c58e-7awxik`. Answers "THE WILDS v0.0.34 | Claude
Handoff — Phase II Stabilization & Regression QA" (TW34-01 to 30, the universal-attribute direction, the Howdah modes).
Tested on Bedrock Dedicated Server 1.26.65.1, alone and next to Guilds+ 0.9.41 (test build). Server-tested is not
device-tested: no real players, nothing looked at on a screen.

## Done
| Area | Tickets | Server result |
|---|---|---|
| Companions | 21 (owner/name lost: the release blocker), 24, 29, 03, 17, 28 | 21, 24, 29 tested and passing; 03, 17, 28 need a device |
| Fights | 14, 04, 05, 06, 18 | All tested: stale blow voided, cooldowns kept, Broodling runs home, air choice at start |
| Meadow Colossus | 01, 16 | Tested: no stuck states, lost blows dropped, wall blocks the blow |
| Oni Cairn | 02, 10, 15, 23 | 15 and offline heart tested; arena bows and full inventory need two players |
| Wildlife | 07, 08, 22, 25, 19, 12/13 | 07, 08, 22 tested |
| Armour (Director curves) | 23 revised, 09, 20 | Code done; every effect needs a player wearing it |
| Howdah modes (Director) | 26, 27, 30, TW33-27 residual | Tested with Guilds+ guards: Defensive vs Attack targets, bolt bonus, guards and Steward safe |
| Performance | 11 | Switch 2 measurement only |

No script errors in either server run.

## Findings worth knowing
- The vanilla "skeleton" family includes the **Wither boss**: Gloom Moth's -25% and Sunforged's +3 covered it by accident.
  Both now use an explicit list.
- Guilds+ shows who belongs to which guild, but not who is allied or at war, nor where its land is. Until Guilds+ sends
  that (`GUILDS_PATCH_PROPOSAL.md` part 6), Attack mode leaves every other guild alone (fail safe).

## Needs the Director
1. **Sunforged +3 vs undead:** kept as a separate specialty. Keep, or make Sunforged purely universal?
2. **Attack mode outside towns:** stray villagers and farm animals there are targets (the handoff's reading). OK?
3. **Armour and weapon proposals:** revised in `docs/PROPOSALS_v0.0.35.md` (5 armour sets, 9 weapons; the Ivory lance
   stays held). Say yes / no / change per line.
4. **Guilds+ part 6** (relations and land for the Howdah): a small Guilds+ change, when you want it.

## Device checks
`docs/PLAYTEST_v0.0.35.md`: pets and lanterns, walls vs blows, Colossus after a save, two-player Oni, each armour at low
health, Howdah modes. Codex: nothing new (the v0.0.34 queue stands; weapon icons only if the proposals are approved).
