# The Wilds 0.0.34: model-to-game matrix

Every model-backed row of the Drive library (Mobs, Armour; Weapons and the five unidentified armour builds are
listed for the Director). "Server-tested" = loaded and exercised on BDS 1.26.65.1; nothing here was seen on a screen.

## Creatures

| Species | Looks | Source (Drive, copied to assets/) | Ids | Clips used | Status | Missing |
|---|---|---|---|---|---|---|
| Carapex | 7: Original, Cloverwing, Duneglass, Sunband, Moonwing, Emberback, Mossback | Mobs/Carapex/Blockbench/Carapex - <Look> Animated.bbmodel | wilds:carapex; RP entity/carapex.entity.json | attack_air, attack_ground, death_air, death_ground, fly, groom, hurt_air, hurt_ground, idle, land, scuttle, takeoff, walk, warning | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Cliffjaw | 4: Cliffjaw, Acaciacrest, Cinderback, Sandveil | Mobs/Cliffjaw/Blockbench/Cliffjaw - <Look>.bbmodel | wilds:cliffjaw; RP entity/cliffjaw.entity.json | attack_air, attack_ground, cliff_launch, death_air, death_ground, fly, glide, hurt_air, hurt_ground, idle, land, run, takeoff, walk, warning | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Gloom Moth | 1: Gloom Moth | Mobs/Gloom Moth/Blockbench/Gloom Moth - Animated.bbmodel | wilds:gloom_moth; RP entity/gloom_moth.entity.json | curious_turn, death_spiral_and_fall, gentle_drift, gust_attack, hit_reaction, hypnotic_hover, lift_off, perched_idle, settle_on_perch, startled_retreat | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Shelltortoise | 8: Shelltortoise, Canopyback, Claycrest, Cragback, Duneback, Petalcap, Snowcap, Sporeback | Mobs/Shelltortoise/Blockbench/<Look> - Animated.bbmodel | wilds:shelltortoise; RP entity/shelltortoise.entity.json | death, death_tucked, emerge, graze, hurt, idle, retreat, tucked, walk | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Sprucewarden | 2: Sprucewarden, Armoured Sprucewarden | Mobs/Sprucewarden/Blockbench/Sprucewarden - Animated|Armoured.bbmodel | wilds:sprucewarden; RP entity/sprucewarden.entity.json | death_collapse, hit_reaction, hunt_bite, hunt_trot, idle, paw_swipe, resting, snow_sniff, threat_bellow, wake, walk | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Timberhorn | 1: Timberhorn | Mobs/Timberhorn/Blockbench/Timberhorn.bbmodel | wilds:timberhorn; RP entity/timberhorn.entity.json | charge_brake, charge_gallop, charge_windup, death_collapse, graze, hit_reaction, idle, look_around, roam_walk, strip_bark, warning_stomp | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Tumbletusk | 12: Tumbletusk, Acaciathorn, Boglight, Cloverback, Frostglass, Lichenback, Patchsnout, Pinecone, Red Mesa, Snowdrift, Sporecap, Sunstripe | Mobs/Tumbletusk/Blockbench/tumbletusk_<look>.bbmodel | wilds:tumbletusk; RP entity/tumbletusk.entity.json | death, death_resting, forage, get_up, hurt, hurt_resting, idle, lie_down, rest, run, walk | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Vinecrawler | 1: Vinecrawler | Mobs/Vinecrawler/Blockbench/Vinecrawler - Animated.bbmodel | wilds:vinecrawler; RP entity/vinecrawler.entity.json | awakening, bite_lunge, death_collapse, hit_reaction, idle, root_slam, stalking_walk, threat_display | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Vinecrawler Broodling | 1: Broodling | Mobs/Vinecrawler Broodling/Vinecrawler Broodling.bbmodel | wilds:vinecrawler_broodling; RP entity/vinecrawler_broodling.entity.json | bite_snap, canopy_idle, canopy_pounce, canopy_skitter, freeze, hit_reaction, resume_stalk, wilt_collapse | Integrated, server-tested | Sounds (OPTIONAL), 32px spawn-egg art not needed |
| Oni Cairn | 1 | Mobs/Oni Cairn (0.0.31) | wilds:oni_cairn | orchard/guard idle+walk, kanabo_sweep/slam, petal_volley/ring, hurt(_armed), death(_armed), sheathe, tree_warning | Trial integrated, server-tested with a stand-in | Petal particle + sounds (OPTIONAL) |
| Meadow Colossus | 1 | Mobs/Meadow Colossus (0.0.31) | wilds:meadow_colossus | idle, walk, meadow_blessing, curl, boulder_idle, uncurl, warn, fist_smash, kick, hurt(_curled), death | Defence integrated, server-tested | Impact sound/dust (OPTIONAL); throw_rock and high_swat unused by design; Throwing Rock prop unused |
| Serpentwreath | 1 | Mobs/Serpentwreath (0.0.31) | wilds:serpentwreath | flying | Unchanged (spectacle) | - |
| Kindlesprite (5), Frost Lynx (3), Tuskbeast (6), Bloomling (8), Pebble Mimic (11), Aetherseed (3) | as before | earlier waves | unchanged | unchanged | Integrated earlier; audit: all looks present | Tundra Tuskbeast ice-blue eye texture transfer (historical, OPTIONAL) |
| Stormmantle / Tempest Leviathan | - | not in Mobs | removed | - | Withdrawn (Director) | none |

## Armour

| Set | Tier | Family | Source | Material | Pieces | Status | Missing |
|---|---|---|---|---|---|---|---|
| Basalt | 3 | basalt | assets/armour/basalt (geo.json) | wilds:tempered_basalt_plate | wilds:basalt_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | - |
| Tuskbeast | 2 | tuskbeast | assets/armour/tuskbeast (geo.json) | wilds:tuskbeast_hide | wilds:tuskbeast_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | - |
| Carapax | 1 | carapax | carapax/original.bbmodel | wilds:carapex_scute_original | wilds:carapax_original_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Cloverwing Carapax | 1 | carapax | carapax/cloverwing.bbmodel | wilds:carapex_scute_cloverwing | wilds:carapax_cloverwing_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Duneglass Carapax | 1 | carapax | carapax/duneglass.bbmodel | wilds:carapex_scute_duneglass | wilds:carapax_duneglass_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Sunband Carapax | 1 | carapax | carapax/sunband.bbmodel | wilds:carapex_scute_sunband | wilds:carapax_sunband_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Moonwing Carapax | 1 | carapax | carapax/moonwing.bbmodel | wilds:carapex_scute_moonwing | wilds:carapax_moonwing_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Emberback Carapax | 1 | carapax | carapax/emberback.bbmodel | wilds:carapex_scute_emberback | wilds:carapax_emberback_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Mossback Carapax | 1 | carapax | carapax/mossback.bbmodel | wilds:carapex_scute_mossback | wilds:carapax_mossback_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Gloom Moth | 1 | gloom_moth | gloom_moth/gloom_moth.bbmodel | wilds:gloomwing_membrane | wilds:gloom_moth_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Silver Frost Lynx | 3 | frost_lynx | frost_lynx/silver.bbmodel | wilds:fur | wilds:frost_lynx_silver_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Snow White Frost Lynx | 3 | frost_lynx | frost_lynx/snow_white.bbmodel | wilds:fur_snow_white | wilds:frost_lynx_snow_white_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Copperwood Frost Lynx | 3 | frost_lynx | frost_lynx/copperwood.bbmodel | wilds:fur_copperwood | wilds:frost_lynx_copperwood_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Pilgrim | 1 | pilgrim | pilgrim/pilgrim.bbmodel | wilds:pilgrim_weave | wilds:pilgrim_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Briarward | 1 | briarward | briarward/briarward.bbmodel | wilds:briar_plate | wilds:briarward_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Grave Sentinel | 4 | grave_sentinel | grave_sentinel/grave_sentinel.bbmodel | wilds:guardian_plate | wilds:grave_sentinel_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Sunforged Paladin | 4 | sunforged_paladin | sunforged/sunforged.bbmodel | wilds:sunforged_plate | wilds:sunforged_paladin_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Thorn Druid | 4 | thorn_druid | thorn_druid/thorn_druid.bbmodel | wilds:thornweave | wilds:thorn_druid_helmet/chestplate/leggings/boots | Integrated, loads; effect awaiting device | 32px icons (4 gear + material) |
| Ossuary, Sunward, Moonbough, Frostglass, Stormbell | - | - | Armour/briarforge/*_armor.bbmodel | - | - | NOT enabled: needs Director approval (designing from scratch) | - |

## Weapons (candidates, not enabled)

Drive Weapons/Mob-Inspired Weapons holds 10 .bbmodel files: carapex_saber, crag_cleaver, gloomlantern_staff, hoarfrost_axe,
ivory_tusk_lance, mandible_war_pick, mooneye_recurve, petaljaw_morning_star, ridgeback_maul, thornvine_sickle. None is in the game:
each needs a recipe and a role (Director decision, see docs/DECISIONS_v0.0.34.md).

