// The Wilds' creature weapons (0.0.36; designs: docs/PROPOSALS_v0.0.35.md, Director "up to you", 2 Dec 2026). Items,
// recipes and looks: tools/weapon_build.py. Specialties apply to direct hits with the weapon in the main hand.
//   Carapex Saber (7):        Wingcut: +4 against flyers: Phantom, Vex, Blaze, Ghast, Breeze, Bee, Bat, Parrot, Cliffjaw,
//                             Gloom Moth, Carapex.
//   Crag Cleaver (7, axe):    Cleave: a hit also deals 3 to ONE other creature within 2 blocks of the target (never a
//                             player, a tamed or owned animal, a villager, a golem, your mount and its riders, or a Guilds+
//                             hire of your own, an allied or an unknown guild).
//   Gloomlantern Staff (3):   Moth-light: held in either hand, a light (level 12) follows you; it is only placed in air and
//                             always taken away again. Gloom Moths visit it.
//   Hoarfrost Axe (6, axe):   Chill: Slowness I for 2 s.
//   Mandible War Pick (5):    Tunneler: Haste I while held with no sky above you.
//   Mooneye Recurve (bow):    Moon-eye: arrows shot at night or under cover do +2 (decided when the arrow is loosed).
//   Petaljaw Morning Star (8) Blossom: a hit heals you 1 health, at most once every 2 s.
//   Ridgeback Maul (9):       Stagger: Slowness II for 1 s and a stronger push.
//   Thornvine Sickle (5):     Reap: grass, flowers and leaves break at once; a fully grown wheat, carrot, potato or beetroot
//                             you harvest with it is replanted with one seed from your bag (none in your bag: no replant).
// Heavy weapons (Morning Star, Maul) have a swing time (Bedrock has no attack cooldown): a hit sooner than 0.8 s / 1.2 s
// after the last one with the same weapon does half damage and no specialty.
// 0.0.37 (QA TW36): numbers change in the shared damage pipeline (core/damage.js "modify"); healing, slows, pushes and
// the cleave only follow a hit that landed (onLanded). Durability: the game takes none (damage_chance 0 in the item);
// this script is the one rule: 1 per landed hit, per block broken and per arrow loosed, Unbreaking respected, never in
// Creative, and only on the very item that did it.
import { world, system, EquipmentSlot, BlockPermutation, BlockTypes } from "@minecraft/server";
import { guard, sfx } from "./core/util.js";
import { onDamage, onLanded } from "./core/damage.js";
import { hireFairGame } from "./core/diplomacy.js";

export const weaponStats = { wingcut: 0, cleave: 0, chill: 0, stagger: 0, blossom: 0, moon: 0, reaped: 0, lights: 0, worn: 0, heavyEarly: 0, lightsCleaned: 0 };
const W = (k) => `thewilds:${k}`;
const FLYERS = new Set(["minecraft:phantom", "minecraft:vex", "minecraft:blaze", "minecraft:ghast", "minecraft:breeze", "minecraft:bee", "minecraft:bat",
  "minecraft:parrot", "thewilds:cliffjaw", "thewilds:gloom_moth", "thewilds:carapex"]);
const NEVER_CLEAVE = new Set(["minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:iron_golem", "minecraft:snow_golem", "minecraft:armor_stand", "minecraft:npc",
  "thewilds:oni_cairn", "thewilds:meadow_colossus", "thewilds:serpentwreath", "thewilds:seat_keeper"]);
const PACE = { [W("petaljaw_morning_star")]: 800, [W("ridgeback_maul")]: 1200 };
const isPlayer = (e) => e?.typeId === "minecraft:player";
const mainhand = (p) => { try { return p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand); } catch { return undefined; } };
const offhand = (p) => { try { return p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand); } catch { return undefined; } };
const night = () => { try { const t = world.getTimeOfDay(); return t > 12800 && t < 23200; } catch { return false; } };
const covered = (e) => { try { const top = e.dimension.getTopmostBlock({ x: e.location.x, z: e.location.z }); return !!top && top.location.y > e.location.y + 1.5; } catch { return false; } };
const owned = (x) => { try { return !!x.getComponent("minecraft:is_tamed") || !!x.getDynamicProperty("thewilds:owner") || !!x.getDynamicProperty("thewilds:bond"); } catch { return true; } };
const ridingIds = (p) => { const out = new Set(); try { const m = p.getComponent("minecraft:riding")?.entityRidingOn; if (m) { out.add(m.id); for (const r of m.getComponent("minecraft:rideable")?.getRiders() ?? []) out.add(r.id); } } catch { /* */ } return out; };
const creative = (p) => { try { return String(p.getGameMode()).toLowerCase() === "creative"; } catch { return false; } };
const melee = (src) => src?.cause === "entityAttack" && !src.damagingProjectile;

/** TW36-14: one point of wear on the main-hand item, only if it is still `typeId` (and, when given, still at `damage`).
 *  Unbreaking: chance 1/(level+1). The item breaks at its last point. */
function wear(p, typeId, damage) {
  try {
    if (creative(p)) return;
    const eq = p.getComponent("minecraft:equippable"), it = eq.getEquipment(EquipmentSlot.Mainhand); if (it?.typeId !== typeId) return;
    const d = it.getComponent("minecraft:durability"); if (!d || (damage !== undefined && d.damage !== damage)) return;
    let lvl = 0; try { lvl = it.getComponent("minecraft:enchantable")?.getEnchantment("unbreaking")?.level ?? 0; } catch { /* */ }
    if (lvl && Math.random() >= 1 / (lvl + 1)) return;
    if (d.damage + 1 >= d.maxDurability) { eq.setEquipment(EquipmentSlot.Mainhand, undefined); try { p.playSound("random.break"); } catch { /* */ } }
    else { d.damage += 1; eq.setEquipment(EquipmentSlot.Mainhand, it); }
    weaponStats.worn++;
  } catch { /* */ }
}

// ---- numbers (modify stage): Mooneye arrows, Wingcut, heavy swing time
const lastSwing = new Map(), early = new Set(), lastBloom = new Map(), cleaving = new Set();
onDamage("modify", "weapons", (ev) => {
  const src = ev.damageSource, a = src?.damagingEntity, v = ev.hurtEntity;
  if (src?.damagingProjectile) {
    try { if (src.damagingProjectile.getDynamicProperty("thewilds:moon")) { ev.damage += 2; weaponStats.moon++; } } catch { /* */ }
    return;
  }
  if (!isPlayer(a) || !melee(src) || !v || v.id === a.id || cleaving.has(v.id)) return;
  const id = mainhand(a)?.typeId; if (!id?.startsWith("thewilds:")) return;
  const pace = PACE[id];
  if (pace) {
    const k = `${a.id}|${id}`, now = Date.now(), last = lastSwing.get(k) ?? 0; lastSwing.set(k, now);
    if (now - last < pace) { ev.damage *= 0.5; weaponStats.heavyEarly++; early.add(`${a.id}|${v.id}|${system.currentTick}`); return; }
  }
  if (id === W("carapex_saber") && FLYERS.has(v.typeId)) { ev.damage += 4; weaponStats.wingcut++; }
});

// ---- after a hit that landed: wear and the side effects (TW36-04)
onLanded("weapons", (ev) => {
  const src = ev.damageSource, a = src?.damagingEntity, v = ev.hurtEntity;
  if (!isPlayer(a) || !melee(src) || !v || v.id === a.id) return;
  if (cleaving.has(v.id)) return;                                               // the cleave's own extra hit: nothing more
  const it = mainhand(a), id = it?.typeId; if (!id?.startsWith("thewilds:") || !it.getComponent("minecraft:durability")) return;
  let dmg; try { dmg = it.getComponent("minecraft:durability").damage; } catch { /* */ }
  system.run(() => wear(a, id, dmg));
  const k = `${a.id}|${v.id}|${system.currentTick}`; if (early.has(k)) { early.delete(k); return; }   // a rushed heavy swing
  switch (id) {
    case W("hoarfrost_axe"): system.run(() => { try { if (v.isValid) { v.addEffect("slowness", 40, { amplifier: 0 }); weaponStats.chill++; } } catch { /* */ } }); return;
    case W("ridgeback_maul"): system.run(() => {
      try { if (!v.isValid) return; sfx(v.dimension, "wilds.ridgeback_maul.heavy_impact", v.location); v.addEffect("slowness", 20, { amplifier: 1 }); const dx = v.location.x - a.location.x, dz = v.location.z - a.location.z, n = Math.hypot(dx, dz) || 1;
        v.applyKnockback({ x: (dx / n) * 1.2, z: (dz / n) * 1.2 }, 0.3); weaponStats.stagger++; } catch { /* */ } }); return;
    case W("petaljaw_morning_star"): {
      const now = Date.now(); if (now - (lastBloom.get(a.id) ?? 0) < 2000) return;
      lastBloom.set(a.id, now);
      system.run(() => { try { const h = a.getComponent("minecraft:health"); if (h.currentValue > 0) { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + 1)); weaponStats.blossom++;
        sfx(v.dimension, "wilds.petaljaw_morning_star.petal_burst", v.location);
        a.dimension.spawnParticle("minecraft:cherry_leaves_particle", { x: v.location.x, y: v.location.y + 1, z: v.location.z }); } } catch { /* */ } });
      return;
    }
    case W("crag_cleaver"): system.run(() => cleave(a, v)); return;
  }
});
function cleave(a, v) {
  if (!a.isValid || !v.isValid) return;
  const skip = ridingIds(a);
  const other = v.dimension.getEntities({ location: v.location, maxDistance: 2, families: ["mob"] })
    .find((x) => x.id !== v.id && x.id !== a.id && !isPlayer(x) && !skip.has(x.id) && !NEVER_CLEAVE.has(x.typeId) && !owned(x) && hireFairGame(a, x) && !!x.getComponent("minecraft:health"));
  if (!other) return;
  cleaving.add(other.id);
  try { other.applyDamage(3, { cause: "entityAttack", damagingEntity: a }); weaponStats.cleave++; } catch { /* */ }
  system.run(() => cleaving.delete(other.id));
}
system.runInterval(() => { early.clear(); const old = Date.now() - 10000; for (const m of [lastSwing, lastBloom]) for (const [k, t] of m) if (t < old) m.delete(k); }, 200);

// ---- Mooneye (TW36-13): decided when the arrow is loosed, by the bow that loosed it
const loosed = new Map();          // player id -> { tick, moon }
world.afterEvents.itemReleaseUse.subscribe(guard("weapons.release", (e) => {
  const p = e.source; if (!isPlayer(p) || e.itemStack?.typeId !== W("mooneye_recurve")) return;
  loosed.set(p.id, { tick: system.currentTick, moon: night() || covered(p) });
  system.run(() => wear(p, W("mooneye_recurve")));
}));
world.afterEvents.entitySpawn.subscribe(guard("weapons.arrow", (e) => {
  const ar = e.entity; if (ar?.typeId !== "minecraft:arrow") return;
  system.run(() => {
    try {
      const p = ar.getComponent("minecraft:projectile")?.owner; if (!isPlayer(p)) return;
      const l = loosed.get(p.id); if (!l || system.currentTick - l.tick > 3) return;
      if (l.moon) ar.setDynamicProperty("thewilds:moon", true);
    } catch { /* */ }
  });
}));
system.runInterval(() => { const t = system.currentTick; for (const [k, v] of loosed) if (t - v.tick > 40) loosed.delete(k); }, 200);

// ---- tools: wear on blocks, and the sickle's replanting (TW36-11: with a seed from the harvester's own bag)
const CROPS = { "minecraft:wheat": "minecraft:wheat_seeds", "minecraft:carrots": "minecraft:carrot", "minecraft:potatoes": "minecraft:potato", "minecraft:beetroot": "minecraft:beetroot_seeds" };
function takeOne(p, typeId) {
  if (creative(p)) return true;
  try {
    const c = p.getComponent("minecraft:inventory").container;
    for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it?.typeId !== typeId) continue; if (it.amount > 1) { it.amount -= 1; c.setItem(i, it); } else c.setItem(i, undefined); return true; }
  } catch { /* */ }
  return false;
}
world.afterEvents.playerBreakBlock.subscribe(guard("weapons.break", (e) => {
  const before = e.itemStackBeforeBreak, id = before?.typeId; if (!id?.startsWith("thewilds:") || !before.getComponent("minecraft:durability")) return;
  let dmg; try { dmg = e.itemStackAfterBreak?.getComponent("minecraft:durability")?.damage; } catch { /* */ }
  const p = e.player; system.run(() => wear(p, id, dmg));
  if (id !== W("thornvine_sickle")) return;
  const perm = e.brokenBlockPermutation, crop = perm?.type.id, seed = CROPS[crop]; if (!seed) return;
  let grown = false; try { grown = perm.getState("growth") === 7; } catch { /* */ }
  if (!grown) return;
  const dim = e.block.dimension, at = { ...e.block.location };
  system.runTimeout(guard("weapons.reap", () => {
    let here, under; try { here = dim.getBlock(at); under = dim.getBlock({ ...at, y: at.y - 1 }); } catch { return; }
    if (!p.isValid || !here?.isAir || under?.typeId !== "minecraft:farmland") return;
    let perm0; try { perm0 = BlockPermutation.resolve(crop, { growth: 0 }); } catch { return; }
    if (!takeOne(p, seed)) return;
    try { here.setPermutation(perm0); weaponStats.reaped++; } catch { /* */ }
  }), 1);
}));

// ---- Mandible War Pick: Haste I underground; Gloomlantern Staff: a light that follows its holder (TW36-03)
// Every light the staff places is recorded (world property thewilds:lights, by dimension and spot) the moment it is placed,
// and only ever removed by the staff: when no holder stands at that spot any more. A spot that can't be reached right then
// (unloaded) stays in the record and is tried again every 10 s and at every start, until it is cleaned or found to no longer
// be a staff light. Two holders at one spot share one light. Existing lights and blocks are never touched.
let LIGHT_ID;
const lightId = () => { if (LIGHT_ID === undefined) { LIGHT_ID = null; for (const id of ["minecraft:light_block_12", "minecraft:light_block"]) { try { if (BlockTypes.get(id)) { LIGHT_ID = id; break; } } catch { LIGHT_ID = undefined; } } } return LIGHT_ID ?? undefined; };
const lightPerm = () => { const L = lightId(); try { return L === "minecraft:light_block" ? BlockPermutation.resolve(L, { block_light_level: 12 }) : BlockPermutation.resolve(L); } catch { return undefined; } };
const isOurLight = (b) => { const L = lightId(); return !!b && !!L && b.typeId === L && (L !== "minecraft:light_block" || b.permutation.getState("block_light_level") === 12); };
const keyOf = (dim, l) => `${dim}|${l.x}|${l.y}|${l.z}`;
const parse = (k) => { const [dim, x, y, z] = k.split("|"); return { dim, x: +x, y: +y, z: +z }; };
let placed = new Set();            // keys of lights the staff placed and has not yet removed
const holders = new Map();         // key -> Set(player id)
const holderAt = new Map();        // player id -> key
const lit = new Set();             // players whose staff is lit (the hum plays once when it lights up)
let ready = false;
const saveLights = () => { try { world.setDynamicProperty("thewilds:lights", placed.size ? JSON.stringify([...placed].slice(0, 256)) : undefined); } catch { /* */ } };
/** Try to take the light at k away; true when it is gone (or not ours any more). */
function unlight(k) {
  const l = parse(k); let b;
  try { b = world.getDimension(l.dim).getBlock(l); } catch { return false; }
  if (!b) return false;                                                         // not loaded: try again later
  if (isOurLight(b)) { try { b.setType("minecraft:air"); weaponStats.lightsCleaned++; } catch { return false; } }
  placed.delete(k); return true;
}
function release(pid) {
  const k = holderAt.get(pid); if (!k) return;
  holderAt.delete(pid);
  const s = holders.get(k); s?.delete(pid);
  if (s?.size) return;                                                          // someone else still stands here
  holders.delete(k); unlight(k); saveLights();
}
world.afterEvents.worldLoad.subscribe(guard("weapons.lights", () => {
  try { placed = new Set(JSON.parse(world.getDynamicProperty("thewilds:lights") ?? "[]")); } catch { placed = new Set(); }
  ready = true;
  system.runTimeout(() => { for (const k of [...placed]) if (!holders.has(k)) unlight(k); saveLights(); }, 40);
}));
system.runInterval(guard("weapons.lights.retry", () => {                       // leftovers in places that were unloaded
  if (!ready) return; let ch = false;
  for (const k of [...placed]) if (!holders.has(k) && unlight(k)) ch = true;
  if (ch) saveLights();
}), 200);
system.runInterval(guard("weapons.held", () => {
  for (const p of world.getAllPlayers()) {
    const main = mainhand(p)?.typeId, off = offhand(p)?.typeId;
    if (main === W("mandible_war_pick") && covered(p)) {
      try { const c = p.getEffect("haste"); if (!c || (c.amplifier === 0 && c.duration <= 30)) p.addEffect("haste", 30, { amplifier: 0, showParticles: false }); } catch { /* */ }
    }
    const staff = main === W("gloomlantern_staff") || off === W("gloomlantern_staff");
    if (!ready || !staff || !lightId()) { release(p.id); lit.delete(p.id); continue; }
    const k = keyOf(p.dimension.id, { x: Math.floor(p.location.x), y: Math.floor(p.location.y + 1), z: Math.floor(p.location.z) });
    if (holderAt.get(p.id) === k) continue;
    release(p.id);
    let b; try { b = p.dimension.getBlock(parse(k)); } catch { continue; }
    if (placed.has(k) && isOurLight(b)) { holderAt.set(p.id, k); (holders.get(k) ?? holders.set(k, new Set()).get(k)).add(p.id); continue; }   // share it
    if (!b?.isAir) continue;                                                     // only into air (never water, never a block)
    const perm = lightPerm(); if (!perm) continue;
    placed.add(k); saveLights();                                                 // recorded before it exists: never an unknown light
    const first = !lit.has(p.id);
    try { b.setPermutation(perm); holderAt.set(p.id, k); holders.set(k, new Set([p.id])); weaponStats.lights++; lit.add(p.id); if (first) sfx(p.dimension, "wilds.gloomlantern_staff.light_hum", p.location, 0.7); } catch { placed.delete(k); saveLights(); }
  }
}), 4);
world.afterEvents.playerLeave.subscribe((e) => { release(e.playerId); lit.delete(e.playerId); });
export const weaponInfo = () => JSON.stringify({ ...weaponStats, light: lightId() ?? "none", held: holderAt.size, placed: placed.size });
export const testLightRecord = () => [...placed];
