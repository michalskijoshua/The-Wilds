// The Wilds' creature weapons (0.0.35; designs: docs/PROPOSALS_v0.0.35.md, Director "up to you", 2 Dec 2026). Items,
// recipes and looks: tools/weapon_build.py. Specialties apply to direct hits with the weapon in the main hand.
//   Carapex Saber (7):        Wingcut: +4 against flyers: Phantom, Vex, Blaze, Ghast, Breeze, Bee, Bat, Parrot, Cliffjaw,
//                             Gloom Moth, Carapex.
//   Crag Cleaver (7, axe):    Cleave: a hit also deals 3 to ONE other creature within 2 blocks of the target (never a
//                             player, a tamed or owned animal, a villager, a golem, or your mount and its riders).
//   Gloomlantern Staff (3):   Moth-light: held in either hand, a light (level 12) follows you; it is only placed in air and
//                             always taken away again (also after a crash: the spots are remembered). Gloom Moths visit it.
//   Hoarfrost Axe (6, axe):   Chill: Slowness I for 2 s.
//   Mandible War Pick (5):    Tunneler: Haste I while held with no sky above you.
//   Mooneye Recurve (bow):    Moon-eye: arrows shot at night or under cover do +2.
//   Petaljaw Morning Star (8) Blossom: a hit heals you 1 health, at most once every 2 s.
//   Ridgeback Maul (9):       Stagger: Slowness II for 1 s and a stronger push.
//   Thornvine Sickle (5):     Reap: grass, flowers and leaves break at once; a fully grown wheat, carrot, potato or beetroot
//                             you harvest with it replants itself from its own drops (one block at a time).
// Heavy weapons (Morning Star, Maul) have a swing time (Bedrock has no attack cooldown): a hit sooner than 0.8 s / 1.2 s
// after the last one with the same weapon does half damage and no specialty.
// Durability: every hit and every block broken costs 1 (Unbreaking respected) unless the game already took it.
import { world, system, EquipmentSlot, BlockPermutation, BlockTypes } from "@minecraft/server";
import { guard, sfx } from "./core/util.js";

export const weaponStats = { wingcut: 0, cleave: 0, chill: 0, stagger: 0, blossom: 0, moon: 0, reaped: 0, lights: 0, worn: 0, heavyEarly: 0 };
const W = (k) => `wilds:${k}`;
const FLYERS = new Set(["minecraft:phantom", "minecraft:vex", "minecraft:blaze", "minecraft:ghast", "minecraft:breeze", "minecraft:bee", "minecraft:bat",
  "minecraft:parrot", "wilds:cliffjaw", "wilds:gloom_moth", "wilds:carapex"]);
const NEVER_CLEAVE = new Set(["minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:iron_golem", "minecraft:snow_golem", "minecraft:armor_stand", "minecraft:npc"]);
const PACE = { [W("petaljaw_morning_star")]: 800, [W("ridgeback_maul")]: 1200 };
const isPlayer = (e) => e?.typeId === "minecraft:player";
const mainhand = (p) => { try { return p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand); } catch { return undefined; } };
const offhand = (p) => { try { return p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand); } catch { return undefined; } };
const wornOf = (it) => { try { return it?.getComponent("minecraft:durability")?.damage; } catch { return undefined; } };
const night = () => { try { const t = world.getTimeOfDay(); return t > 12800 && t < 23200; } catch { return false; } };
const covered = (e) => { try { const top = e.dimension.getTopmostBlock({ x: e.location.x, z: e.location.z }); return !!top && top.location.y > e.location.y + 1.5; } catch { return false; } };
const owned = (x) => { try { return !!x.getComponent("minecraft:is_tamed") || !!x.getDynamicProperty("wilds:owner"); } catch { return true; } };
const ridingIds = (p) => { const out = new Set(); try { const m = p.getComponent("minecraft:riding")?.entityRidingOn; if (m) { out.add(m.id); for (const r of m.getComponent("minecraft:rideable")?.getRiders() ?? []) out.add(r.id); } } catch { /* */ } return out; };

/** Takes one point of durability from the main-hand item (Unbreaking: chance 1/(level+1)); breaks it at the end. */
function wear(p, typeId, before) {
  try {
    const eq = p.getComponent("minecraft:equippable"), it = eq.getEquipment(EquipmentSlot.Mainhand); if (it?.typeId !== typeId) return;
    const d = it.getComponent("minecraft:durability"); if (!d) return;
    if (before !== undefined && d.damage !== before) return;                     // the game already took it
    let lvl = 0; try { lvl = it.getComponent("minecraft:enchantable")?.getEnchantment("unbreaking")?.level ?? 0; } catch { /* */ }
    if (lvl && Math.random() >= 1 / (lvl + 1)) return;
    if (String(p.getGameMode()).toLowerCase() === "creative") return;
    if (d.damage + 1 >= d.maxDurability) { eq.setEquipment(EquipmentSlot.Mainhand, undefined); try { p.playSound("random.break"); } catch { /* */ } }
    else { d.damage += 1; eq.setEquipment(EquipmentSlot.Mainhand, it); }
    weaponStats.worn++;
  } catch { /* */ }
}

const lastSwing = new Map(), lastBloom = new Map(), cleaving = new Set();
world.beforeEvents.entityHurt.subscribe((ev) => {
  const src = ev.damageSource, a = src?.damagingEntity, v = ev.hurtEntity;
  if (src?.damagingProjectile) {                                                 // Mooneye: marked arrows
    try { if (src.damagingProjectile.getDynamicProperty("wilds:moon")) { ev.damage += 2; weaponStats.moon++; } } catch { /* */ }
    return;
  }
  if (!isPlayer(a) || src.cause !== "entityAttack" || !v || v.id === a.id) return;
  if (cleaving.has(v.id)) return;                                                // the cleave's own second hit: nothing more
  const it = mainhand(a), id = it?.typeId; if (!id?.startsWith("wilds:")) return;
  const before = wornOf(it), now = Date.now();
  system.run(() => wear(a, id, before));
  const pace = PACE[id];
  if (pace) {
    const k = `${a.id}|${id}`, last = lastSwing.get(k) ?? 0; lastSwing.set(k, now);
    if (now - last < pace) { ev.damage *= 0.5; weaponStats.heavyEarly++; return; }
  }
  switch (id) {
    case W("carapex_saber"): if (FLYERS.has(v.typeId)) { ev.damage += 4; weaponStats.wingcut++; } return;
    case W("hoarfrost_axe"): system.run(() => { try { if (v.isValid) { v.addEffect("slowness", 40, { amplifier: 0 }); weaponStats.chill++; } } catch { /* */ } }); return;
    case W("ridgeback_maul"): system.run(() => {
      try { if (!v.isValid) return; v.addEffect("slowness", 20, { amplifier: 1 }); const dx = v.location.x - a.location.x, dz = v.location.z - a.location.z, n = Math.hypot(dx, dz) || 1;
        v.applyKnockback({ x: (dx / n) * 1.2, z: (dz / n) * 1.2 }, 0.3); weaponStats.stagger++; } catch { /* */ } }); return;
    case W("petaljaw_morning_star"):
      if (now - (lastBloom.get(a.id) ?? 0) < 2000) return;
      lastBloom.set(a.id, now);
      system.run(() => { try { const h = a.getComponent("minecraft:health"); if (h.currentValue > 0) { h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + 1)); weaponStats.blossom++;
        a.dimension.spawnParticle("minecraft:cherry_leaves_particle", { x: v.location.x, y: v.location.y + 1, z: v.location.z }); } } catch { /* */ } }); return;
    case W("crag_cleaver"): system.run(() => cleave(a, v)); return;
  }
});
function cleave(a, v) {
  if (!a.isValid || !v.isValid) return;
  const skip = ridingIds(a);
  const other = v.dimension.getEntities({ location: v.location, maxDistance: 2, families: ["mob"] })
    .find((x) => x.id !== v.id && x.id !== a.id && !isPlayer(x) && !skip.has(x.id) && !NEVER_CLEAVE.has(x.typeId) && !owned(x) && !!x.getComponent("minecraft:health"));
  if (!other) return;
  cleaving.add(other.id);
  try { other.applyDamage(3, { cause: "entityAttack", damagingEntity: a }); weaponStats.cleave++; } catch { /* */ }
  system.run(() => cleaving.delete(other.id));
}

// Mooneye: arrows shot at night or under cover are marked (+2 when they hit)
world.afterEvents.entitySpawn.subscribe(guard("weapons.arrow", (e) => {
  const ar = e.entity; if (ar?.typeId !== "minecraft:arrow") return;
  system.run(() => {
    try {
      const p = ar.getComponent("minecraft:projectile")?.owner; if (!isPlayer(p) || mainhand(p)?.typeId !== W("mooneye_recurve")) return;
      if (night() || covered(p)) ar.setDynamicProperty("wilds:moon", true);
    } catch { /* */ }
  });
}));

// tools: durability on blocks, and the sickle's replanting
const CROPS = { "minecraft:wheat": "minecraft:wheat_seeds", "minecraft:carrots": "minecraft:carrot", "minecraft:potatoes": "minecraft:potato", "minecraft:beetroot": "minecraft:beetroot_seeds" };
world.afterEvents.playerBreakBlock.subscribe(guard("weapons.break", (e) => {
  const before = e.itemStackBeforeBreak, id = before?.typeId; if (!id?.startsWith("wilds:") || !before.getComponent("minecraft:durability")) return;
  if (wornOf(e.itemStackAfterBreak) === wornOf(before)) wear(e.player, id, wornOf(before));
  if (id !== W("thornvine_sickle")) return;
  const perm = e.brokenBlockPermutation, crop = perm?.type.id, seed = CROPS[crop]; if (!seed) return;
  let grown = false; try { grown = perm.getState("growth") === 7; } catch { /* */ }
  if (!grown) return;
  const b = e.block, dim = b.dimension, at = { ...b.location };
  system.runTimeout(guard("weapons.reap", () => {
    let here, under; try { here = dim.getBlock(at); under = dim.getBlock({ ...at, y: at.y - 1 }); } catch { return; }
    if (!here?.isAir || under?.typeId !== "minecraft:farmland") return;
    const drop = dim.getEntities({ type: "minecraft:item", location: { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }, maxDistance: 2 })
      .find((x) => { try { return x.getComponent("minecraft:item").itemStack.typeId === seed; } catch { return false; } });
    if (!drop) return;
    const st = drop.getComponent("minecraft:item").itemStack;
    try {
      here.setPermutation(BlockPermutation.resolve(crop, { growth: 0 }));
      if (st.amount > 1) { st.amount -= 1; const loc = drop.location; drop.remove(); dim.spawnItem(st, loc); } else drop.remove();
      weaponStats.reaped++;
    } catch { /* */ }
  }), 2);
}));

// Mandible War Pick: Haste I underground; Gloomlantern Staff: a light that follows its holder
let LIGHT_ID;                      // found on first use (block types are not ready while scripts load)
const lightId = () => { if (LIGHT_ID === undefined) { LIGHT_ID = null; for (const id of ["minecraft:light_block_12", "minecraft:light_block"]) { try { if (BlockTypes.get(id)) { LIGHT_ID = id; break; } } catch { LIGHT_ID = undefined; } } } return LIGHT_ID ?? undefined; };
const lightPerm = () => { const L = lightId(); try { return L === "minecraft:light_block" ? BlockPermutation.resolve(L, { block_light_level: 12 }) : BlockPermutation.resolve(L); } catch { return undefined; } };
const lights = new Map();          // player id -> { dim, x, y, z }
let stale = []; try { stale = JSON.parse(world.getDynamicProperty("wilds:lights") ?? "[]"); } catch { /* */ }   // left by a crash
const isOurLight = (b) => { const L = lightId(); return !!b && !!L && b.typeId === L && (L !== "minecraft:light_block" || b.permutation.getState("block_light_level") === 12); };
const saveLights = () => { try { const all = [...lights.values(), ...stale].slice(0, 64); world.setDynamicProperty("wilds:lights", all.length ? JSON.stringify(all) : undefined); } catch { /* */ } };
function clearLight(pid) {
  const l = lights.get(pid); if (!l) return;
  lights.delete(pid);
  try { const b = world.getDimension(l.dim).getBlock(l); if (isOurLight(b)) b.setType("minecraft:air"); } catch { /* unloaded: cleaned at the next start */ }
  saveLights();
}
system.runInterval(guard("weapons.held", () => {
  for (const p of world.getAllPlayers()) {
    const main = mainhand(p)?.typeId, off = offhand(p)?.typeId;
    if (main === W("mandible_war_pick") && covered(p)) {
      try { const c = p.getEffect("haste"); if (!c || (c.amplifier === 0 && c.duration <= 30)) p.addEffect("haste", 30, { amplifier: 0, showParticles: false }); } catch { /* */ }
    }
    const staff = main === W("gloomlantern_staff") || off === W("gloomlantern_staff");
    if (!staff || !lightId()) { clearLight(p.id); continue; }
    const at = { x: Math.floor(p.location.x), y: Math.floor(p.location.y + 1), z: Math.floor(p.location.z) }, cur = lights.get(p.id);
    if (cur && cur.dim === p.dimension.id && cur.x === at.x && cur.y === at.y && cur.z === at.z) continue;
    let b; try { b = p.dimension.getBlock(at); } catch { continue; }
    clearLight(p.id);
    if (!b?.isAir) continue;                                                     // only into air (never water, never a block)
    const perm = lightPerm(); if (!perm) continue;
    try { b.setPermutation(perm); lights.set(p.id, { dim: p.dimension.id, ...at }); weaponStats.lights++; saveLights(); } catch { /* */ }
  }
}), 4);
world.afterEvents.playerLeave.subscribe((e) => clearLight(e.playerId));
world.afterEvents.worldLoad.subscribe(guard("weapons.lights", () => system.runTimeout(() => {   // a crash left some behind
  const keep = [];
  for (const l of stale) { try { const b = world.getDimension(l.dim).getBlock(l); if (!b) { keep.push(l); continue; } if (isOurLight(b)) b.setType("minecraft:air"); } catch { keep.push(l); } }
  stale = keep; saveLights();
}, 40)));
export const weaponInfo = () => JSON.stringify({ ...weaponStats, light: lightId() ?? "none", held: lights.size });
