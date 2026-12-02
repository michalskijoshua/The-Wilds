# Armour models

Open a set’s `.bbmodel` in Blockbench. Each has an embedded texture with emissive accents. The locked face and hand guides show how open armour sits on a character. Use the Outliner to hide the display guides or isolate a wear slot.

Each set includes a standalone Bedrock geometry and separate helmet, chestplate, leggings, and boots geometry. Use the matching opaque `_atlas.png` for those exports. The slot files preserve the existing `geometry.briarforge` identifiers, player bone bindings, and names of the attachment bones. These are asset files for pack integration.

## Stormbell

In **Animate**, select `animation.stormbell.helmet_arc` and play. Keep the `particles` and `textures` folders beside `Stormbell.bbmodel` so Blockbench can resolve the spark preview. The arc alternates three cuboid shapes over a 1.2-second loop. Particle keyframes spawn sparks at the helmet’s `rod_sparks` locator.

The Bedrock resources include the animation, particle definition, and texture. Register the `stormbell_spark` alias to `briarforge:stormbell_spark` in the client resource that plays the helmet animation. [Blockbench particle guide](https://blockbench.net/wiki/guides/minecraft-particles-sounds/)

## Full-set abilities

| Set | Tier | Rule |
|---|---|---|
| Ossuary | II | Take 25% less damage from Wither Skeletons and gain immunity to the Wither status effect. |
| Sunward | II | Regenerate half a heart every 10 seconds in daylight. |
| Moonbough | I | Gain Night Vision at night. |
| Frostglass | II | Walk on powder snow, gain freezing immunity, and move 15% faster while on snow layers, snow blocks, or powder snow. |
| Stormbell | III | Gain lightning damage immunity. During a thunderstorm, a successful melee hit under open sky deals 2 bonus hearts to the target and arcs to up to two other hostile mobs within five blocks of it for 1 heart each. The discharge has a 12-second cooldown. |

Frostglass’s speed bonus and Stormbell’s combat values are initial tuning choices. Gameplay rules require behaviour-pack integration and in-game testing.

## Verification

The five projects and all 25 geometry exports were opened in Blockbench 5.2.2. The geometry retained its cuboids, UVs, bone hierarchy, and bindings on reimport. The turnarounds show the actual projects. The Stormbell check exercised the animation timeline and its three particle emitters.
