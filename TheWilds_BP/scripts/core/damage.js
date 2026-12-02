// One damage pipeline for The Wilds (0.0.37, QA TW36-09/04). Before, each feature had its own before-hurt handler and
// their order decided the result: a knockout check could run before Sunforged raised the hit, so a "safe" companion died.
// Now there is a single before-hurt subscription that runs, in this order:
//   gate:    may this hit happen at all? (Tuskbeast riders, Howdah crew rules, Oni participants and arena, a sprite in its
//            lantern clip). A cancel here ends it.
//   modify:  every number: armour sets (Grave Sentinel, Sunforged, Basalt, Pilgrim, Gloom Moth, Stormbell...), weapon
//            bonuses (Carapex Saber, Mooneye arrows, heavy-weapon swing time).
//   final:   lethal protections, on the final number: companions are knocked out, a bonded Kindlesprite flees into its
//            lantern, the Oni Cairn's finishing blow becomes its defeat.
// Side effects that belong to a hit that really happened (Petaljaw healing, Crag Cleaver splash, Hoarfrost and Ridgeback
// slows, Briarward thorns, Frostglass slow, weapon wear) run from `onLanded`: the after-hurt event, which only fires for
// damage that was applied. Limitation (stable API): other add-ons' before-hurt handlers may run before or after this one
// and can still change the number; The Wilds can't order them. Its own protections always see its own final number.
import { world } from "@minecraft/server";
import { report } from "./util.js";

const STAGES = { gate: [], modify: [], final: [] };
const LANDED = [];
export const damageStats = { cancelledAt: { gate: 0, modify: 0, final: 0 } };
/** stage: "gate" | "modify" | "final"; fn(ev) may change ev.damage or set ev.cancel. */
export function onDamage(stage, label, fn) { STAGES[stage].push({ label, fn }); }
/** fn(ev) for after-hurt events (the hit landed). */
export function onLanded(label, fn) { LANDED.push({ label, fn }); }

world.beforeEvents.entityHurt.subscribe((ev) => {
  for (const st of ["gate", "modify", "final"]) {
    for (const h of STAGES[st]) {
      try { h.fn(ev); } catch (err) { report(`damage.${h.label}`, err); }
      if (ev.cancel) { damageStats.cancelledAt[st]++; return; }
    }
  }
});
world.afterEvents.entityHurt.subscribe((ev) => {
  for (const h of LANDED) { try { h.fn(ev); } catch (err) { report(`landed.${h.label}`, err); } }
});
