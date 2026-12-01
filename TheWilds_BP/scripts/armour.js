// Specialty armour full-set effects (0.0.24; every Phase II set 0.0.34). Items, recipes and looks: tools/armour_build.py.
// One evaluator for every set: a player has a set bonus only with all four pieces of one FAMILY on (each item carries
// the tag wilds:armour_family_<family>: Carapax colours mix, Frost Lynx coats mix). Effects are applied before damage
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
//   Briarward (I):       a monster that hits you in melee takes 1 damage (thorns), at most once every 2 s.
//   Grave Sentinel (IV): Last Stand: up to 40% less damage from monsters as your health drops (0% at full health,
//                        40% near zero; health before the hit). With a shield raised (sneaking, shield in a hand) a
//                        monster's melee hit is a further 30% lower; the two multiply (at most 58%).
//   Sunforged (IV):      Last Stand: your melee hits on monsters do up to 50% more as your health drops, and +3 against
//                        zombies and skeletons.
//   Thorn Druid (IV):    poison can't take hold (Wither still can); good effects from food last 50% longer (not potions,
//                        not hunger or saturation).
import { world, system, EquipmentSlot } from "@minecraft/server";
import { guard } from "./core/util.js";

const SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
export const armourStats = { fireBlocked: 0, lavaHalved: 0, extinguished: 0, freezeBlocked: 0, knockCut: 0, undeadCut: 0, lynxBoosts: 0,
  fallCut: 0, thorns: 0, lastStand: 0, shield: 0, sunstrike: 0, poisonBlocked: 0, foodLonger: 0 };

const familyOf = (it) => { try { return it?.getTags().find((t) => t.startsWith("wilds:armour_family_"))?.slice(20); } catch { return undefined; } };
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
const has = (e, fam) => { try { return !!e?.matches({ families: [fam] }); } catch { return false; } };
const monster = (e) => !!e && !isPlayer(e) && has(e, "monster") && !e.typeId.startsWith("guilds:merc_");
const UNDEAD = (e) => has(e, "zombie") || has(e, "skeleton");
const healthFrac = (e) => { try { const h = e.getComponent("minecraft:health"); return Math.max(0, Math.min(1, h.currentValue / h.effectiveMax)); } catch { return 1; } };
const shieldUp = (p) => {
  if (!p.isSneaking) return false;
  try { const eq = p.getComponent("minecraft:equippable"); return [EquipmentSlot.Mainhand, EquipmentSlot.Offhand].some((s) => eq.getEquipment(s)?.typeId === "minecraft:shield"); } catch { return false; }
};
const FIRE = new Set(["fire", "fireTick", "campfire", "soulCampfire"]);   // TW33-22: campfires count as fire; magma still hurts
const lastThorns = new Map(), knocked = new Set();

world.beforeEvents.entityHurt.subscribe((ev) => {
  const victim = ev.hurtEntity, src = ev.damageSource, cause = src?.cause, a = src?.damagingEntity;
  // ---- offence (the attacker wears the set)
  if (isPlayer(a) && cause === "entityAttack" && !src.damagingProjectile && monster(victim) && fullSet(a) === "sunforged_paladin") {
    ev.damage = ev.damage * (1 + 0.5 * (1 - healthFrac(a))) + (UNDEAD(victim) ? 3 : 0); armourStats.sunstrike++;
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
    case "gloom_moth": if (a && UNDEAD(a) && !isPlayer(a)) { ev.damage = ev.damage * 0.75; armourStats.undeadCut++; } return;
    case "carapax": if (a && cause !== "fall") { knocked.add(victim.id); } return;
    case "briarward":
      if (monster(a) && cause === "entityAttack" && !src.damagingProjectile) {
        const now = Date.now(); if (now - (lastThorns.get(victim.id) ?? 0) < 2000) return;
        lastThorns.set(victim.id, now);
        system.run(() => { try { if (a.isValid) { a.applyDamage(1, { cause: "thorns", damagingEntity: victim }); armourStats.thorns++; } } catch { /* */ } });
      }
      return;
    case "grave_sentinel":
      if (!monster(a)) return;
      ev.damage = ev.damage * (1 - 0.4 * (1 - healthFrac(victim))); armourStats.lastStand++;
      if (cause === "entityAttack" && !src.damagingProjectile && shieldUp(victim)) { ev.damage = ev.damage * 0.7; armourStats.shield++; }
      return;
  }
});
// Carapax: 25% of a hit's push is taken back the next tick (only for players who were hit this tick)
system.runInterval(guard("armour.carapax", () => {
  for (const id of knocked) {
    const p = world.getEntity(id); knocked.delete(id); if (!p?.isValid) continue;
    let v; try { v = p.getVelocity(); } catch { continue; }
    const h = Math.hypot(v.x, v.z); if (h < 0.05) continue;
    try { p.applyKnockback({ x: -v.x * 0.25, z: -v.z * 0.25 }, v.y > 0 ? -v.y * 0.25 : 0); armourStats.knockCut++; } catch { /* */ }
  }
}), 1);

// lava contact sets the burning state each tick; clear it so nothing lingers after stepping out (Basalt)
// Frost Lynx: Speed I while sprinting, Jump Boost I while worn (short refreshes, no particles)
system.runInterval(guard("armour.tick", () => {
  for (const p of world.getAllPlayers()) {
    const fam = fullSet(p);
    if (fam === "basalt") { let burning = false; try { burning = !!p.getComponent("minecraft:onfire"); } catch { /* */ } if (burning) { try { p.extinguishFire(false); armourStats.extinguished++; } catch { /* */ } } }
    if (fam === "frost_lynx") {
      try {
        p.addEffect("jump_boost", 30, { amplifier: 0, showParticles: false });
        if (p.isSprinting) { p.addEffect("speed", 12, { amplifier: 0, showParticles: false }); armourStats.lynxBoosts++; }
      } catch { /* */ }
    }
  }
}), 5);

// Thorn Druid: poison can't take hold; good food effects last 50% longer
const eating = new Map();        // player id -> tick until which effects count as from food
const GOOD = new Set(["regeneration", "absorption", "resistance", "fire_resistance", "night_vision", "speed", "jump_boost", "strength", "haste", "water_breathing", "invisibility", "health_boost", "luck", "conduit_power", "slow_falling"]);
world.afterEvents.itemStartUse.subscribe((e) => { try { if (e.itemStack?.getComponent("minecraft:food")) eating.set(e.source.id, system.currentTick + 2000); } catch { /* */ } });
world.afterEvents.itemCompleteUse.subscribe((e) => { try { if (e.itemStack?.getComponent("minecraft:food")) eating.set(e.source.id, system.currentTick + 2); } catch { /* */ } });
world.afterEvents.itemStopUse.subscribe((e) => { const t = eating.get(e.source?.id); if (t && t > system.currentTick + 5) eating.delete(e.source.id); });
world.beforeEvents.effectAdd.subscribe((ev) => {
  const p = ev.entity; if (!isPlayer(p)) return;
  const type = ev.effectType.replace("minecraft:", "");
  if (type !== "poison" && !GOOD.has(type)) return;
  if (fullSet(p) !== "thorn_druid") return;
  if (type === "poison") { ev.cancel = true; armourStats.poisonBlocked++; return; }
  if ((eating.get(p.id) ?? -1) >= system.currentTick) { ev.duration = Math.round(ev.duration * 1.5); armourStats.foodLonger++; }
});
system.runInterval(() => { const t = system.currentTick; for (const [k, v] of eating) if (v < t) eating.delete(k); const old = Date.now() - 10000; for (const [k, v] of lastThorns) if (v < old) lastThorns.delete(k); }, 200);
