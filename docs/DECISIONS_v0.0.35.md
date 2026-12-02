# The Wilds 0.0.35: decisions made by Claude (2 Dec 2026)

Answers the Drive handoff "THE WILDS v0.0.34 | Claude Handoff — Phase II Stabilization & Regression QA" (TW34-01 to 30,
the Director's universal-attribute direction and the Howdah Defensive / Attack direction). The Director delegated QA calls
and filler decisions (1 Dec 2026); each is one rule or number in the code and can be changed.

## Calls the handoff left to Claude
| Topic | Decision | Why |
|---|---|---|
| Colossus defence | One saved state machine with real-time deadlines (warning 1 s, curl clip 2 s, curled 30 s, uncurl clip 2.7 s). A blow whose moment passed while the Colossus was unloaded or saved is dropped, never replayed. Blow reach: smash 7, kick 4.5, needs a clear line. | Handoff TW34-01/16: one hit only, 30 s curl kept. |
| Oni trial while unloaded | A trial not watched for more than 30 s (the reset time) is reset the moment the Oni is seen again, before any tap or hit counts. | Same rule as "everyone gone 30 s"; an unloaded Oni means nobody is near. |
| Oni Heart with a full inventory | Kept owed (never dropped); tried at every join and every 30 s; a reminder every 5 minutes. Everyone in the trial is told where it went. | TW34-10: unique reward, nobody else can pick it up. |
| Species attack gaps | Carapex 3 s, Sprucewarden 3 s, Cliffjaw 4 s, Vinecrawler 4 s, Broodling 3 s, Timberhorn 5 s, Oni 1 s (unchanged). Cooldowns survive a quick disengage. | The handoff's stated cadences. |
| Broodling retreat | Below half health: no fighting for 8 s (renewed by each hit), runs to its parent (stops at 3 blocks) or away from the attacker if the parent isn't near. | TW34-05. |
| Broodling spawn | 1 or 2, decided once; up to 16 spots 2-4 blocks around, 3 above to 4 below the adult; at most 3 tries in all (spawn and later loads). | TW34-08: canopy floor works, no endless replacements. |
| Timberhorn reach | Logs from its feet up to 2.5 blocks above, within 3.2 blocks of its head, nothing solid in between. | TW34-07. |
| Grave Sentinel "final" damage | /kill, the void and self-destruct are not reduced. | They exist to be final; reducing the void only delays death. |
| Sunforged +3 vs undead | Kept as its own specialty (listed creatures), on top of the Last Stand curve. **Flag for the Director:** say if Sunforged should be purely universal. | The handoff asked not to drop it silently. |
| Gloom Moth list | zombie, husk, drowned, zombie villager, skeleton, stray, bogged, parched, wither skeleton. Not the Wither, zombified piglin, zoglin or phantom. | The vanilla "skeleton" family includes the Wither boss: a hidden extra. |
| Briarward | Any direct melee attacker takes the thorns, not only monsters (arrows don't). | The Director's universal rule; the handoff called it consistent. |
| Thorn Druid | Counts effects that start 28-38 ticks after eating began (eating takes 32), of the kinds the food gives (golden apples, suspicious stew); other add-ons' meals: any good effect the player didn't already have. | TW34-09: never beacons, potions or sprites. |
| Frost Lynx armour | Its Speed I / Jump Boost I never replace a stronger or longer effect. | TW34-20. |
| Carapax | Only the push the hit added is cut (velocity after minus before), and only for hits that landed. | TW34-20: running and jumping are untouched. Needs a device check. |
| Howdah default and who switches | Defensive by default; the owner, or an invited player who is driving, switches it (with a confirm). Saved on the beast. | The handoff's recommended defaults. |
| Defensive targets | Monsters by family, except Enderman and Zombified Piglin (neutral: a stray arrow would turn them on you). | Escort role. |
| Attack targets outside towns | Villagers and farm animals outside a town are fair game in Attack mode. **Flag for the Director** (the handoff's own reading). | Handoff wording. |
| "Town" without Guilds+ data | A bed, bell or village work block within 12 blocks (checked per 8x8 area, kept 30 s); Guilds+ land when Guilds+ announces it. | Stable API has no village query. |
| Guild standing unknown | Protected. Today Guilds+ shows membership (badges) and guards' hirers, not relations: Attack mode reaches players with no guild and creatures, and other guilds only once Guilds+ sends relations (`GUILDS_PATCH_PROPOSAL.md` part 6). | Handoff: fail closed. |
| Pets | Own and allied companions and tamed animals are never targets; a tamed animal whose owner can't be told is protected too. | Conservative default from the handoff. |

## Not done, on purpose
- New armour and weapons: revised proposals in `docs/PROPOSALS_v0.0.35.md` (designs from scratch: they need a yes).
- The Guilds+ half of the Howdah modes (relations and land): a written proposal, per the house rules.
- TW34-11 (texture memory on Switch 2) and the device halves of TW34-20: measurements only a device can make.

## Director's answers (2 Dec 2026) and what 0.0.36 did with them
| Question | Director | Done |
|---|---|---|
| Sunforged +3 vs undead | "Keep it." | Kept (Last Stand curve + the +3 specialty on the listed zombies and skeletons). |
| Attack mode, villagers and animals outside towns | "Up to you. I just don't want other add-ons who play with villager scripts to make them immune to damage." | Kept as built: outside a town they are Attack targets. The Wilds' protection is narrow on purpose: it only stops the **Howdah's own shots**, only for vanilla villagers, wandering traders, golems and farm animals, and only inside a town. It never makes a villager (or anything) immune to other damage, and other add-ons' villager-like characters are not on the list. |
| Revised armour and weapon proposals | "Up to you." | Built all of them (5 sets, 9 weapons) exactly as in `docs/PROPOSALS_v0.0.35.md`, except: Bedrock has no attack cooldown, so the two heavy weapons get a swing time (hits sooner than 0.8 s Morning Star / 1.2 s Maul do half damage and no specialty); the Crag Cleaver's extra hit never touches players at all (simpler than "unless PvP"). Ivory Tusk Lance still held. |
| Guilds+ "should be modified" | | Guilds+ 0.9.42 (branch `ccr-e3f16f4b-u2xsz3`, not yet merged) has part 5 (Companions at the Guild Table, the hello). Tested together: Guilds+ announces membership and the companions table; The Wilds switches both on. Part 6 (relations and land for the Howdah) is **not** in it yet. |
| Codex delivery (Drive Deliveries/v0.0.34) | "Check Drive." | All in: 78 inventory sprites, 106 sounds (53 cues) wired to their moments, 3 particles (Oni petals, Gloom gust, Colossus dust) replacing the vanilla stand-ins. |
