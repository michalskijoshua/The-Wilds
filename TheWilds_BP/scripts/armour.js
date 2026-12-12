// Specialty armour full-set effects (0.0.24; every Phase II set 0.0.34). Items, recipes and looks: tools/armour_build.py.
// One evaluator for every set: a player has a set bonus only with all four pieces of one FAMILY on (each item carries
// the tag thewilds:armour_family_<family>: Carapax colours mix, Frost Lynx coats mix). Effects are applied before damage
// lands (world.beforeEvents.entityHurt: the damage is changed or cancelled, nothing is refunded after a death), they
// never hit back recursively, and none of them touches PvP unless said.
//   Basalt (III):        no fire, burning or campfire damage; lava damage halved; lava doesn't set you alight.
//   Tuskbeast (II):      no freezing damage.
//   Carapax (I):         25% less knockback from hits (the push is partly cancelled the next tick; no teleport).
//   Gloom Moth (I):      25% less damage from zombies and skeletons (their hits and their arrows). Master §18.3 fallback:
//                        halving their detection range would need vanilla overrides, so it is not used.
//   Frost Lynx (III):    sprinting is 20% faster (Speed I only while sprinting) and jumps are higher (Jump Boost I,
//                        about 1.8 blocks instead of 1.25: the lowest supported step toward the 1.5-block target).
//   Pilgrim (I):         35% less fall damage (on top of normal protection and Feather Falling).
//   Briarward (I):       anything that hits you with a direct melee blow takes 1 thorns damage, at most once every 2 s
//                        (0.0.35: any attacker, not only monsters; arrows and other shots don't count; thorns never
//                        trigger thorns, so two Briarward wearers can't loop).
//   Grave Sentinel (IV): Last Stand (Director, 1 Dec 2026): EVERY kind of damage the game lets a script change is cut by
//                        60% x (1 - h)^2, h = health before the hit / max health (0% at full health, 15% at half, 33.75%
//                        at a quarter, up to 60%). Raised shield (sneaking, shield in a hand) against a direct melee
//                        blow: a further 30%; the two multiply (at most 72%). Not changed: /kill, the void and
//                        "self destruct" damage (they are meant to be final).
//   Sunforged (IV):      Last Stand (Director, 1 Dec 2026): your direct melee hits on ANY creature or player you may hurt
//                        do x [1 + (1 - h)^2], h = your health / max health at the hit (+25% at half, +56% at a quarter,
//                        up to +100%). Specialty kept: +3 against the zombies and skeletons listed below.
//   Thorn Druid (IV):    poison can't take hold (Wither still can); good effects from the food you just finished eating
//                        last 50% longer: only effects that start at the moment eating ends (1.6 s after it starts), of
//                        the kinds that food gives (golden apples, suspicious stew; any good effect for other add-ons'
//                        meals, unless you already had that effect, e.g. from a beacon). Potions never.
//   0.0.35 sets (docs/PROPOSALS_v0.0.35.md, Director "up to you" 2 Dec 2026):
//   Ossuary (II):        the Wither effect can't take hold (the Wither's hits and skulls still hurt).
//   Sunward (II):        in daylight with open sky above, 1 health every 8 s (not while burning).
//   Moonbough (I):       Night Vision at night or under cover (no sky above), refreshed above the flicker point; it runs
//                        out by itself (at most 15 s) when the set comes off or the condition ends.
//   Frostglass (II):     anything that hits you with a direct melee blow gets Slowness I for 3 s (once per attacker / 4 s).
//   Stormbell (III):     lightning can't hurt you or set you alight; in rain or thunder (Overworld) Speed I.
// The zombies and skeletons (Gloom Moth's -25%, Sunforged's +3), an explicit list so nothing else slips in (the vanilla
// "skeleton" family also holds the Wither): zombie, husk, drowned, zombie villager, skeleton, stray, bogged, parched and
// wither skeleton. Their arrows and tridents count as theirs.
import { world, system, EquipmentSlot } from "@minecraft/server";
import { guard } from "./core/util.js";
import { onDamage, onLanded } from "./core/damage.js";

const SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
export const armourStats = { fireBlocked: 0, lavaHalved: 0, extinguished: 0, freezeBlocked: 0, knockCut: 0, undeadCut: 0, lynxBoosts: 0,
  fallCut: 0, thorns: 0, lastStand: 0, shield: 0, sunstrike: 0, poisonBlocked: 0, foodLonger: 0 };

const familyOf = (it) => { try { return it?.getTags().find((t) => t.startsWith("thewilds:armour_family_"))?.slice("thewilds:armour_family_".length); } catch { return undefined; } };
/** The family name if all four slots hold pieces of one family, else undefined. */
export function fullSet(entity) {
  let eq; try { eq = entity.getComponent("minecraft:equippable"); } catch { return undefined; }
  if (!eq) return undefined;
  let fam;
  for (const s of SLOTS) {
    let it; try { it = eq.getEquipment(s); } catch { return undefined; }
    const f = familyOf(it); if (!f || (fam && f !== fam)) return undefined;
    fam = f;
  }
  return fam;
}
const isPlayer = (e) => e?.typeId === "minecraft:player";
export const UNDEAD_LIST = ["minecraft:zombie", "minecraft:husk", "minecraft:drowned", "minecraft:zombie_villager", "minecraft:zombie_villager_v2",
  "minecraft:skeleton", "minecraft:stray", "minecraft:bogged", "minecraft:parched", "minecraft:wither_skeleton"];
const UNDEAD_SET = new Set(UNDEAD_LIST);
const UNDEAD = (e) => !!e && UNDEAD_SET.has(e.typeId);
const FINAL = new Set(["override", "selfDestruct", "suicide", "void"]);     // /kill and the void stay final
const melee = (src) => src?.cause === "entityAttack" && !src.damagingProjectile;
const curve = (h) => (1 - h) * (1 - h);                                     // Last Stand: (1 - h)^2
const healthFrac = (e) => { try { const h = e.getComponent("minecraft:health"); return Math.max(0, Math.min(1, h.currentValue / h.effectiveMax)); } catch { return 1; } };
const shieldUp = (p) => {
  if (!p.isSneaking) return false;
  try { const eq = p.getComponent("minecraft:equippable"); return [EquipmentSlot.Mainhand, EquipmentSlot.Offhand].some((s) => eq.getEquipment(s)?.typeId === "minecraft:shield"); } catch { return false; }
};
const FIRE = new Set(["fire", "fireTick", "campfire", "soulCampfire"]);   // TW33-22: campfires count as fire; magma still hurts
const lastThorns = new Map(), knocked = new Set(), lastRime = new Map();

const pre = new Map();          // Carapax: player id -> { v (velocity before the hit), tick }
// TW36-09/04 (0.0.37): every number is changed in the shared pipeline's "modify" stage (core/damage.js), before the
// lethal protections look at it; thorns and Frostglass's slow only follow a hit that landed (onLanded below).
onDamage("modify", "armour", (ev) => {
  const victim = ev.hurtEntity, src = ev.damageSource, cause = src?.cause, a = src?.damagingEntity;
  // ---- offence (the attacker wears the set): Sunforged Last Stand on any direct melee hit
  if (isPlayer(a) && melee(src) && a.id !== victim?.id && fullSet(a) === "sunforged_paladin") {
    ev.damage = ev.damage * (1 + curve(healthFrac(a))) + (UNDEAD(victim) ? 3 : 0); armourStats.sunstrike++;
  }
  if (!isPlayer(victim)) return;
  const fam = fullSet(victim); if (!fam) return;
  switch (fam) {
    case "tuskbeast": if (cause === "freezing") { ev.cancel = true; armourStats.freezeBlocked++; } return;
    case "basalt":
      if (FIRE.has(cause)) { ev.cancel = true; armourStats.fireBlocked++; }
      else if (cause === "lava") { ev.damage = ev.damage * 0.5; armourStats.lavaHalved++; }
      else return;
      system.run(() => { try { if (victim.isValid) victim.extinguishFire(false); } catch { /* */ } });
      return;
    case "pilgrim": if (cause === "fall") { ev.damage = ev.damage * 0.65; armourStats.fallCut++; } return;
    case "gloom_moth": if (UNDEAD(a)) { ev.damage = ev.damage * 0.75; armourStats.undeadCut++; } return;
    case "carapax": if (a && cause !== "fall") { try { pre.set(victim.id, { v: victim.getVelocity(), tick: system.currentTick }); } catch { /* */ } } return;
    case "stormbell": if (cause === "lightning") { ev.cancel = true; armourStats.lightning = (armourStats.lightning ?? 0) + 1; system.run(() => { try { if (victim.isValid) victim.extinguishFire(false); } catch { /* */ } }); } return;
    case "grave_sentinel":
      if (FINAL.has(cause)) return;
      ev.damage = ev.damage * (1 - 0.6 * curve(healthFrac(victim))); armourStats.lastStand++;
      if (melee(src) && a && shieldUp(victim)) { ev.damage = ev.damage * 0.7; armourStats.shield++; }
      return;
  }
});
// Briarward thorns and Frostglass rime: only after a direct melee hit that really landed (TW36-04)
onLanded("armour.retaliate", (ev) => {
  const victim = ev.hurtEntity, src = ev.damageSource, a = src?.damagingEntity;
  if (!isPlayer(victim) || !a || a.id === victim.id || !melee(src)) return;
  const fam = fullSet(victim), now = Date.now();
  if (fam === "briarward") {
    if (now - (lastThorns.get(victim.id) ?? 0) < 2000) return;
    lastThorns.set(victim.id, now);
    system.run(() => { try { if (a.isValid && victim.isValid) { a.applyDamage(1, { cause: "thorns", damagingEntity: victim }); armourStats.thorns++; } } catch { /* */ } });
  } else if (fam === "frostglass") {
    const k = `${victim.id}|${a.id}`; if (now - (lastRime.get(k) ?? 0) < 4000) return;
    lastRime.set(k, now);
    system.run(() => { try { if (a.isValid) { a.addEffect("slowness", 60, { amplifier: 0 }); armourStats.rime = (armourStats.rime ?? 0) + 1; } } catch { /* */ } });
  }
});
// Carapax (TW34-20, 0.0.35): only a hit that really landed counts, and only the push that hit added (velocity after
// minus velocity before) is cut by 25% the next tick; the player's own running and jumping are left alone.
world.afterEvents.entityHurt.subscribe((ev) => { const p = ev.hurtEntity; if (pre.get(p.id)?.tick === system.currentTick) knocked.add(p.id); }, { entityTypes: ["minecraft:player"] });
system.runInterval(guard("armour.carapax", () => {
  for (const id of knocked) {
    const p = world.getEntity(id), b = pre.get(id); knocked.delete(id); pre.delete(id); if (!p?.isValid || !b) continue;
    let v; try { v = p.getVelocity(); } catch { continue; }
    const dx = v.x - b.v.x, dz = v.z - b.v.z, dy = v.y - b.v.y;
    if (Math.hypot(dx, dz) < 0.05) continue;
    try { p.applyKnockback({ x: -dx * 0.25, z: -dz * 0.25 }, dy > 0 ? -dy * 0.25 : 0); armourStats.knockCut++; } catch { /* */ }
  }
  const t = system.currentTick; for (const [id, x] of pre) if (t - x.tick > 2) pre.delete(id);
}), 1);

/** May the armour refresh its own short effect? Never over a stronger or longer one (a potion, a beacon). */
const mine = (p, type, ticks) => { try { const c = p.getEffect(type); return !c || (c.amplifier === 0 && c.duration <= ticks); } catch { return true; } };
const night = () => { try { const t = world.getTimeOfDay(); return t > 12800 && t < 23200; } catch { return false; } };
const covered = (p) => { try { const top = p.dimension.getTopmostBlock({ x: p.location.x, z: p.location.z }); return !!top && top.location.y > p.location.y + 1.5; } catch { return false; } };
const moonlit = new Set();     // players whose Night Vision is Moonbough's own
// TW36-12 (0.0.37): Moonbough's Night Vision is never removed (a potion's last seconds look the same); it runs out by
// itself within 15 s of the set coming off or day coming.
function dropMoon(p) { moonlit.delete(p.id); }
world.afterEvents.playerLeave.subscribe((e) => moonlit.delete(e.playerId));
// lava contact sets the burning state each tick; clear it so nothing lingers after stepping out (Basalt)
// Frost Lynx: Speed I while sprinting, Jump Boost I while worn (short refreshes, no particles)
system.runInterval(guard("armour.tick", () => {
  for (const p of world.getAllPlayers()) {
    const fam = fullSet(p);
    if (fam === "basalt") { let burning = false; try { burning = !!p.getComponent("minecraft:onfire"); } catch { /* */ } if (burning) { try { p.extinguishFire(false); armourStats.extinguished++; } catch { /* */ } } }
    if (fam === "stormbell") {
      let w = "Clear"; try { w = String(world.getDimension("overworld").getWeather()); } catch { /* */ }
      if (p.dimension.id === "minecraft:overworld" && w !== "Clear" && mine(p, "speed", 12)) { try { p.addEffect("speed", 12, { amplifier: 0, showParticles: false }); } catch { /* */ } }
    }
    if (fam === "moonbough") {
      if (night() || covered(p)) { const c = p.getEffect?.("night_vision"); if (!c || (c.amplifier === 0 && c.duration < 240)) { try { p.addEffect("night_vision", 300, { amplifier: 0, showParticles: false }); moonlit.add(p.id); } catch { /* */ } } }
      else dropMoon(p);
    } else if (moonlit.has(p.id)) dropMoon(p);
    if (fam === "sunward" && system.currentTick % 160 < 5 && !night() && !covered(p)) {
      try { const h = p.getComponent("minecraft:health"); let burning = false; try { burning = !!p.getComponent("minecraft:onfire"); } catch { /* */ }
        if (!burning && h.currentValue > 0 && h.currentValue < h.effectiveMax) { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + 1)); armourStats.sunMend = (armourStats.sunMend ?? 0) + 1; } } catch { /* */ }
    }
    if (fam === "frost_lynx") {                                  // TW34-20: never replaces a stronger or longer effect
      try {
        if (mine(p, "jump_boost", 30)) p.addEffect("jump_boost", 30, { amplifier: 0, showParticles: false });
        if (p.isSprinting && mine(p, "speed", 12)) { p.addEffect("speed", 12, { amplifier: 0, showParticles: false }); armourStats.lynxBoosts++; }
      } catch { /* */ }
    }
  }
}), 5);

// Thorn Druid: poison can't take hold; good food effects last 50% longer (TW34-09, 0.0.35)
// Food applies its effects at the moment it is eaten up, 1.6 s (32 ticks) after eating starts, in that same tick and
// before the "finished eating" event. So an effect counts only if it starts 28 to 38 ticks after this player began
// eating a food (stopping early forgets it), is of a kind that food gives, and each kind counts once per meal.
const eating = new Map();        // player id -> { food, from (tick), done: Set }
const GOOD = new Set(["regeneration", "absorption", "resistance", "fire_resistance", "night_vision", "speed", "jump_boost", "strength", "haste", "water_breathing", "invisibility", "health_boost", "luck", "conduit_power", "slow_falling", "saturation"]);
const FOOD_EFFECTS = {           // vanilla foods with good effects (other foods give none)
  "minecraft:golden_apple": ["regeneration", "absorption"],
  "minecraft:enchanted_golden_apple": ["regeneration", "absorption", "resistance", "fire_resistance"],
  "minecraft:appleenchanted": ["regeneration", "absorption", "resistance", "fire_resistance"],
  "minecraft:suspicious_stew": ["fire_resistance", "regeneration", "night_vision", "saturation", "jump_boost"],
};
const NO_GOOD = /^minecraft:/;   // any other vanilla food: no good effects to lengthen
world.afterEvents.itemStartUse.subscribe((e) => { try { if (e.itemStack?.getComponent("minecraft:food")) eating.set(e.source.id, { food: e.itemStack.typeId, from: system.currentTick, done: new Set() }); } catch { /* */ } });
world.afterEvents.itemStopUse.subscribe((e) => { const r = eating.get(e.source?.id); if (r && system.currentTick - r.from < 28) eating.delete(e.source.id); });
world.beforeEvents.effectAdd.subscribe((ev) => {
  const p = ev.entity; if (!isPlayer(p)) return;
  const type = ev.effectType.replace("minecraft:", "");
  if (type === "wither") { if (fullSet(p) === "ossuary") { ev.cancel = true; armourStats.witherBlocked = (armourStats.witherBlocked ?? 0) + 1; } return; }
  if (type !== "poison" && !GOOD.has(type)) return;
  if (fullSet(p) !== "thorn_druid") return;
  if (type === "poison") { ev.cancel = true; armourStats.poisonBlocked++; return; }
  const r = eating.get(p.id); if (!r) return;
  const age = system.currentTick - r.from; if (age < 28 || age > 38 || r.done.has(type)) return;
  const known = FOOD_EFFECTS[r.food];
  if (known ? !known.includes(type) : NO_GOOD.test(r.food)) return;
  if (!known) { try { const c = p.getEffect(type); if (c && c.duration > 40) return; } catch { /* */ } }   // already had it (a beacon): not this meal's
  r.done.add(type); ev.duration = Math.round(ev.duration * 1.5); armourStats.foodLonger++;
});
system.runInterval(() => { const t = system.currentTick; for (const [k, v] of eating) if (t - v.from > 60) eating.delete(k); const old = Date.now() - 10000; for (const [k, v] of lastThorns) if (v < old) lastThorns.delete(k); for (const [k, v] of lastRime) if (v < old) lastRime.delete(k); }, 200);
