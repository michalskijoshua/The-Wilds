# The Wilds 0.0.36: Codex asset handoff

**0.0.38: DELIVERED and wired** (Drive Deliveries/v0.0.36: 34 icons, 6 weapon sounds; "Armour Blockbench Assets.zip": the five rebuilt sets with the Stormbell helmet arc and sparks). Looks and sounds still need a device.

The v0.0.34 delivery (Drive Deliveries/v0.0.34) is all in the game: 78 sprites, 106 sounds, 3 particles. VERIFIED on the
server (files load, cues wired); looks and sounds still need the Director's device.

New this build (the Director approved the proposals, 2 Dec 2026). Status words as before.

## 1. Armour inventory sprites (READY, 25 sprites, 32x32 RGBA, same style as the v0.0.34 delivery)
Drop them in `assets/armour/<set>/icons/<name>.png`; the game uses interim pixel icons until then.
| Set | Files |
|---|---|
| Ossuary | ossuary_helmet, ossuary_chestplate, ossuary_leggings, ossuary_boots, ossuary_plate (material: bone and soul sand plate) |
| Sunward | sunward_helmet, sunward_chestplate, sunward_leggings, sunward_boots, sunward_weave (gold and honeycomb weave) |
| Moonbough | moonbough_helmet, moonbough_chestplate, moonbough_leggings, moonbough_boots, moonbough_bark (pale birch bark with amethyst) |
| Frostglass | frostglass_helmet, frostglass_chestplate, frostglass_leggings, frostglass_boots, frostglass_shard (icy shard) |
| Stormbell | stormbell_helmet, stormbell_chestplate, stormbell_leggings, stormbell_boots, stormbell_plate (copper plate with a small bell) |
Make them from Codex's own `*_armor.bbmodel` files (Drive Armour/briarforge), as for the v0.0.34 sets.

## 2. Weapon inventory sprites (READY, 9 sprites, 32x32 RGBA)
`assets/weapons/icons/<key>.png`: carapex_saber, crag_cleaver, gloomlantern_staff, hoarfrost_axe, mandible_war_pick,
mooneye_recurve, petaljaw_morning_star, ridgeback_maul, thornvine_sickle. Diagonal like vanilla tools (handle bottom left).
Interim icons are rendered from the models.

## 3. Optional
- Weapon sounds (OPTIONAL): Gloomlantern Staff light hum (quiet loop accent), Ridgeback Maul heavy impact, Petaljaw petal burst.
- First-person hold check (OPTIONAL, only if the Director reports it looks wrong on the phone): a held-pose animation per
  weapon for the attachable (`animation.wilds_weapon.<key>.first_person`). Claude uses a generic 60% scale for now.

Not requested: Ivory Tusk Lance (held), Stormmantle / Tempest Leviathan, Wyvern, Ikran.
