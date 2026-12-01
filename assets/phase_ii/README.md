# The Wilds Phase II asset delivery

This asset overlay targets The Wilds v0.0.32 on `claude/exciting-fermi-ih8uei` at `1012526bc6f85b3d1bcb67435562fd572cb8c5e5`. The archive holds the editable Blockbench projects, Bedrock resources, previews, and the existing IDs and paths in `Asset Mapping.json`.

## Bonded lantern

The standing and hanging models share the body, palette, and 64 × 64 UV layout. The existing geometry IDs and texture paths remain valid.

| Form | Existing geometry ID | Body width | Extent above block base |
|---|---|---:|---:|
| Standing | `geometry.wilds_kindle_lantern` | 7.75 px | 0–11.33 px |
| Hanging | `geometry.wilds_kindle_lantern_hanging` | 7.75 px | 3.25–16 px |

Both editable projects open on Hearth lit. Import any of the ten PNGs under `TheWilds_RP/textures/blocks/wilds/` as a replacement atlas to inspect the other colours and states. The matching PNGs in `Emissive Masks/` specify the pixels and relative strengths for optional selective emission. Use the existing v0.0.32 lighting rules and material setup for integration. The masks are source inputs for a material or separate render pass. The colour atlases render as regular textures on their own.

## Animation integration

Copy the two `*_phase_ii.animation.json` files alongside the existing animation files. Merge the aliases from `Asset Mapping.json` into the matching existing client-entity animation table. Keep the existing `face_forward` layer and select the new full-body clips in place of the old movement or fallback clips when their states are active. The new clips use existing bone names. Kindlesprite base and Details geometries can share the same clips. During entry, hold or remove the sprite at the lantern contact cue so the once clip cannot pop back to its default pose. The entry endpoint is 0.6 blocks down and 0.6 blocks forward at the existing 0.5 entity scale.

All clip names below are available on all coats or colourways of their species. Select the matching Kindlesprite ability when dispatching a variant's ability. Attach default particles or sound at the listed cue if needed. The heal cues mark the visible reaction to the offered food.

| Species | Clip / alias | Duration | Loop | Cues from clip start |
|---|---|---:|---|---|
| Kindlesprite | `enter_lantern` | 1.8 s | Once | spiral tightens 1.22 s, lantern contact 1.68 s |
| Kindlesprite | `exit_lantern` | 1.32 s | Once | leaves lantern 0.18 s, unfold accent 0.54 s |
| Kindlesprite | `follow_drift` | 2.4 s | Loop | — |
| Kindlesprite | `anchored_idle` | 5.6 s | Loop | — |
| Kindlesprite | `ability_hearth_ward` | 1.04 s | Once | ward impact 0.38 s |
| Kindlesprite | `ability_autumn_harvest` | 1.5 s | Once | first spark reaches crops 0.68 s |
| Kindlesprite | `ability_frost_chill` | 1.08 s | Once | chill leaves the lamps 0.38 s |
| Kindlesprite | `ability_verdant_mend` | 1.48 s | Once | mending glow peaks 0.65 s |
| Kindlesprite | `ability_umbral_lure` | 1.5 s | Once | lure contracts 0.69 s |
| Frost Lynx | `injured_rest` | 3.2 s | Loop | — |
| Frost Lynx | `injured_limp` | 2 s | Loop | right support paw plants 0.625 s, left injured paw brushes ground 1.625 s |
| Frost Lynx | `injured_recover` | 1.68 s | Once | accepts healing food 0.32 s, four paws support weight 1.21 s |
| Frost Lynx | `knocked_out_down` | 1.46 s | Once | forepaws catch body 0.49 s, chest settles 1.02 s |
| Frost Lynx | `knocked_out_hold` | 3.6 s | Loop | — |
| Frost Lynx | `knocked_out_recover` | 1.92 s | Once | accepts healing food 0.34 s, four paws support weight 1.48 s |

## Inventory sprites

The 21 PNGs replace the matching files in v0.0.32. The existing item IDs and atlas keys already resolve to the supplied paths. Lit lantern item IDs omit the `_lit` suffix even though their PNG filenames and atlas keys include it.

| Item ID | Existing atlas key | Resource path in TheWilds_RP |
|---|---|---|
| `wilds:basalt_boots` | `wilds_basalt_boots` | `textures/items/wilds/armour/basalt_boots.png` |
| `wilds:basalt_chestplate` | `wilds_basalt_chestplate` | `textures/items/wilds/armour/basalt_chestplate.png` |
| `wilds:basalt_helmet` | `wilds_basalt_helmet` | `textures/items/wilds/armour/basalt_helmet.png` |
| `wilds:basalt_leggings` | `wilds_basalt_leggings` | `textures/items/wilds/armour/basalt_leggings.png` |
| `wilds:field_guide` | `wilds_field_guide` | `textures/items/wilds/field_guide.png` |
| `wilds:kindle_lantern_autumn` | `wilds_kindle_lantern_autumn_lit` | `textures/items/wilds/kindle_lantern_autumn_lit.png` |
| `wilds:kindle_lantern_autumn_empty` | `wilds_kindle_lantern_autumn_empty` | `textures/items/wilds/kindle_lantern_autumn_empty.png` |
| `wilds:kindle_lantern_frost` | `wilds_kindle_lantern_frost_lit` | `textures/items/wilds/kindle_lantern_frost_lit.png` |
| `wilds:kindle_lantern_frost_empty` | `wilds_kindle_lantern_frost_empty` | `textures/items/wilds/kindle_lantern_frost_empty.png` |
| `wilds:kindle_lantern_hearth` | `wilds_kindle_lantern_hearth_lit` | `textures/items/wilds/kindle_lantern_hearth_lit.png` |
| `wilds:kindle_lantern_hearth_empty` | `wilds_kindle_lantern_hearth_empty` | `textures/items/wilds/kindle_lantern_hearth_empty.png` |
| `wilds:kindle_lantern_umbral` | `wilds_kindle_lantern_umbral_lit` | `textures/items/wilds/kindle_lantern_umbral_lit.png` |
| `wilds:kindle_lantern_umbral_empty` | `wilds_kindle_lantern_umbral_empty` | `textures/items/wilds/kindle_lantern_umbral_empty.png` |
| `wilds:kindle_lantern_verdant` | `wilds_kindle_lantern_verdant_lit` | `textures/items/wilds/kindle_lantern_verdant_lit.png` |
| `wilds:kindle_lantern_verdant_empty` | `wilds_kindle_lantern_verdant_empty` | `textures/items/wilds/kindle_lantern_verdant_empty.png` |
| `wilds:tempered_basalt_plate` | `wilds_tempered_basalt_plate` | `textures/items/wilds/armour/tempered_basalt_plate.png` |
| `wilds:tuskbeast_boots` | `wilds_tuskbeast_boots` | `textures/items/wilds/armour/tuskbeast_boots.png` |
| `wilds:tuskbeast_chestplate` | `wilds_tuskbeast_chestplate` | `textures/items/wilds/armour/tuskbeast_chestplate.png` |
| `wilds:tuskbeast_helmet` | `wilds_tuskbeast_helmet` | `textures/items/wilds/armour/tuskbeast_helmet.png` |
| `wilds:tuskbeast_hide` | `wilds_tuskbeast_hide` | `textures/items/wilds/armour/tuskbeast_hide.png` |
| `wilds:tuskbeast_leggings` | `wilds_tuskbeast_leggings` | `textures/items/wilds/armour/tuskbeast_leggings.png` |

The Basalt, Tuskbeast, and lantern palettes sample the actual v0.0.32 armour or source-rig textures. The chosen armour and Field Guide silhouettes are new. The existing three Frost Lynx coat-fur icons are already in the pack. The editable creature models retain their original textures, geometry, bones, pivots and clips.

## Validation and remaining work

Opened all ten projects in Blockbench. Compared the two lantern geometry exports against the editable sources, checked the 15 animation tracks and clip timings, and reviewed representative frames. Checked 21 PNGs against the existing item IDs and texture paths. Controller wiring, gameplay, and the Minecraft device test are integration work. The optional sound, particle and spawn-egg requests were left out of this delivery.
