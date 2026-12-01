// Kindlesprite and the bonded lantern (0.0.25; Phase II section 3, Director 29 Nov 2026).
// Wild: drifts at dusk and night (spawn_rules/kindlesprite.json). Five variants picked from the biome at spawn:
//   0 Hearth (forest, default), 1 Autumn (birch/dark forest), 2 Frost (snow), 3 Verdant (jungle/swamp), 4 Umbral (Pale Garden).
// Bonding: place an ordinary lantern (or tap one you already have). A wild sprite within 6 blocks drifts to it, gathers
//   its light and flies in: that lantern becomes a lit Kindlesprite Lantern of its colour, bonded to whoever placed/tapped it.
//   A lantern held in the hand never captures. Cages never work on sprites.
// The bond (one record per sprite: wilds:ks:<id>) is the truth; item ids and block looks follow it.
//   contained: the sprite is inside its lantern (placed block, or the item). No entity exists.
//   released: the sprite is out. Holding its lantern (main or off hand): it follows you. Its lantern placed or hung:
//     it stays within 12 blocks of it. Neither: it idles where it is.
// Controls: use the lit lantern item in the air = release; use its lantern (either look) on the sprite, or in the air
//   within 8 blocks = call it back in. Tap a placed lantern with an empty hand = let it out / call it in.
// Abilities (only while released): Hearth Ward (pushes monsters away), Autumn Harvest Glow (nudges nearby crops),
//   Frost Chill (slows monsters), Verdant Mending (regeneration for nearby players), Umbral Dread Lure (draws monsters
//   in from far away: danger on purpose). Each with its own particles.
// A bonded sprite never dies: lethal damage sends it back into its lantern.
// Looks (Codex's Phase II clips, 0.0.33): the mode (minecraft:mark_variant, wilds:mode_* events, see
// tools/kindlesprite_build.py) picks the client's clip: free, follow (follow_drift), anchored (anchored_idle), exit
// (exit_lantern) and enter (enter_lantern). Exit and enter hold the sprite still and unhurt for the clip; an entering
// sprite is removed at lantern contact (1.68 s). Abilities play their own clip and take effect on its cue.
import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";
import { guard, dbg, dist, jget, jset } from "./core/util.js";

const KS = "wilds:kindlesprite", BLOCK = "wilds:kindle_lantern";
export const VARIANTS = ["hearth", "autumn", "frost", "verdant", "umbral"];
const NAMES = ["Hearth", "Autumn", "Frost", "Verdant", "Umbral"];
const ATTRACT_R = 6, ANCHOR_R = 12, FOLLOW_GAP = 3, RECALL_R = 8, LURE_MS = 20 * 60 * 1000;
const MODES = ["free", "follow", "anchored", "exit", "enter"];
const ENTER_TICKS = 34, EXIT_TICKS = 27;                 // lantern contact 1.68 s; exit clip 1.32 s (assets/phase_ii)
export const ksStats = { bonded: 0, released: 0, recaptured: 0, saved: 0, abilities: 0, dupesRemoved: 0 };
const anim = (e, clip) => { try { e.playAnimation(`animation.wilds_kindlesprite.${clip}`, { blendOutTime: 0.2 }); } catch { /* */ } };
const modeOf = (e) => { try { return e.getComponent("minecraft:mark_variant")?.value ?? 0; } catch { return 0; } };
const setMode = (e, m) => { try { if (modeOf(e) !== MODES.indexOf(m)) e.triggerEvent(`wilds:mode_${m}`); } catch { /* */ } };
const transit = new Map();     // sprite id -> "exit" | "enter" while its lantern clip plays
const yawOf = (dx, dz) => (Math.atan2(-dx, dz) * 180) / Math.PI;    // facing (dx, dz)
/** Where a sprite stands so its lantern clip ends (enter) or starts (exit) at the lantern: Codex's endpoint is
 *  0.6 blocks down and 0.6 blocks along the model's +Z, which is behind the sprite. So it faces away from the lantern. */
function besideLantern(lantern, dx, dz) {
  const d = Math.hypot(dx, dz);
  if (d < 0.01) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
  return { loc: { x: lantern.x + dx * 0.6, y: lantern.y + 0.6, z: lantern.z + dz * 0.6 }, yaw: yawOf(dx, dz) };
}
/** The lantern's body centre (standing or hanging). */
const lanternPoint = (x, y, z, hanging) => ({ x: x + 0.5, y: y + (hanging ? 0.6 : 0.4), z: z + 0.5 });
/** Plays the entry clip and removes the sprite at lantern contact; `then` runs at that moment (false = call it off). */
function enterLantern(s, lantern, then) {
  transit.set(s.id, "enter");
  if (lantern) {
    const at = besideLantern(lantern, s.location.x - lantern.x, s.location.z - lantern.z);
    try { s.teleport(at.loc, { rotation: { x: 0, y: at.yaw } }); } catch { /* */ }
  }
  try { s.clearVelocity(); } catch { /* */ }
  setMode(s, "enter");
  system.runTimeout(guard("ks.enter", () => {
    if (transit.get(s.id) !== "enter") return;
    transit.delete(s.id);
    if (!s.isValid) { then?.(); return; }
    if (then && then() === false) { setMode(s, "free"); return; }
    try { s.remove(); } catch { /* */ }
  }), ENTER_TICKS);
}
const variantOf = (e) => { try { return e.getComponent("minecraft:variant")?.value ?? 0; } catch { return 0; } };
const bondOf = (e) => { try { return e.getDynamicProperty("wilds:bond"); } catch { return undefined; } };
const rk = (id) => `wilds:ks:${id}`;
const getRec = (id) => (id ? jget(rk(id), null) : null);
const putRec = (id, r) => jset(rk(id), r);
const posKey = (dim, l) => `${dim}|${Math.floor(l.x)},${Math.floor(l.y)},${Math.floor(l.z)}`;
const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
const particles = (dim, id, loc, n = 1, spread = 0) => {
  for (let i = 0; i < n; i++) {
    const p = spread ? { x: loc.x + (Math.random() - 0.5) * spread, y: loc.y + Math.random() * spread * 0.6, z: loc.z + (Math.random() - 0.5) * spread } : loc;
    try { dim.spawnParticle(id, p); } catch { /* */ }
  }
};
const ring = (dim, id, c, r, n = 12) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; try { dim.spawnParticle(id, { x: c.x + Math.cos(a) * r, y: c.y + 0.4, z: c.z + Math.sin(a) * r }); } catch { /* */ } } };

// ---- lantern items: the bond id lives in the item's lore (§8bond:<id>)
const itemId = (v, lit) => `wilds:kindle_lantern_${VARIANTS[v]}${lit ? "" : "_empty"}`;
const parseItem = (it) => {
  const m = it?.typeId?.match(/^wilds:kindle_lantern_([a-z]+?)(_empty)?$/); if (!m) return undefined;
  let bond; try { for (const l of it.getLore()) { const b = l.match(/bond:([a-z0-9]+)/); if (b) bond = b[1]; } } catch { /* */ }
  return { v: VARIANTS.indexOf(m[1]), lit: !m[2], bond };
};
function makeItem(v, lit, bond) {
  const it = new ItemStack(itemId(v, lit), 1);
  it.setLore([`§7${NAMES[v]} Kindlesprite`, lit ? "§eThe sprite is inside. Use in the air to let it out." : "§7Empty: hold it and the sprite follows you.", `§8bond:${bond}`]);
  return it;
}
const held = (p) => {
  const out = [];
  try { const c = p.getComponent("minecraft:inventory")?.container; const it = c?.getItem(p.selectedSlotIndex); if (it) out.push({ it, slot: p.selectedSlotIndex }); } catch { /* */ }
  try { const o = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand); if (o) out.push({ it: o, slot: "offhand" }); } catch { /* */ }
  return out;
};
const holdsBond = (p, bond) => held(p).some(({ it }) => parseItem(it)?.bond === bond);
function setHeld(p, slot, item) {
  try {
    if (slot === "offhand") p.getComponent("minecraft:equippable").setEquipment(EquipmentSlot.Offhand, item);
    else p.getComponent("minecraft:inventory").container.setItem(slot, item);
    return true;
  } catch { return false; }
}
/** Brings any copy of this bond's item in a player's inventory in line with the record (cosmetic). */
function syncItems(p, bond, lit) {
  let c; try { c = p.getComponent("minecraft:inventory").container; } catch { return; }
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i), info = parseItem(it); if (info?.bond === bond && info.lit !== lit) c.setItem(i, makeItem(info.v, lit, bond)); }
}

// ---- lantern blocks
const blockAt = (r) => { try { return world.getDimension(r.dim).getBlock({ x: r.x, y: r.y, z: r.z }); } catch { return undefined; } };
function setLantern(block, v, lit, hanging) {
  try { block.setPermutation(block.permutation.withState("wilds:variant", v).withState("wilds:lit", lit).withState("wilds:hanging", hanging)); return true; } catch { return false; }
}
export const bondAtBlock = (dim, loc) => jget(`wilds:ksb:${posKey(dim, loc)}`, null);
const markBlock = (dim, loc, bond) => jset(`wilds:ksb:${posKey(dim, loc)}`, bond ?? undefined);

// ---- release / recapture
/** Spawns the bonded sprite already in its colour and exit mode (spawn event wilds:emerge_<variant>), so its first
 *  frame is the start of the exit clip. */
function spawnSprite(rec, bond, dim, loc, yaw) {
  const e = dim.spawnEntity(KS, loc, { spawnEvent: `wilds:emerge_${VARIANTS[rec.var]}`, initialRotation: yaw });
  e.setDynamicProperty("wilds:bond", bond);
  if (rec.name) e.nameTag = rec.name;
  transit.set(e.id, "exit");
  system.runTimeout(guard("ks.exit", () => { if (transit.get(e.id) === "exit") transit.delete(e.id); }), EXIT_TICKS);   // the tick sets its mode
  return e;
}
/** `at` = { loc, yaw } from besideLantern (or in front of a player). */
function release(bond, rec, dim, at, where) {
  if (rec.state !== "contained") return undefined;
  const e = spawnSprite(rec, bond, dim, at.loc, at.yaw);
  Object.assign(rec, { state: "released", eid: e.id, where }); putRec(bond, rec);
  system.runTimeout(guard("ks.exitFx", () => particles(dim, "minecraft:basic_flame_particle", at.loc, 10, 1.2)), 11);   // unfold accent 0.54 s
  try { dim.playSound("block.lantern.place", at.loc, { pitch: 1.6 }); } catch { /* */ }
  ksStats.released++; return e;
}
/** The record turns "contained" at once (it is the truth); the sprite plays its entry clip and is removed at contact.
 *  `lantern` = the point it flies into (a placed lantern), or nothing (into the lantern in a hand: it spirals in place). */
function recapture(bond, rec, e, lantern) {
  const dim = e.dimension, loc = { ...e.location };
  try { if (e.nameTag) rec.name = e.nameTag; } catch { /* */ }
  Object.assign(rec, { state: "contained", eid: undefined }); putRec(bond, rec);
  enterLantern(e, lantern, () => { particles(dim, "minecraft:basic_flame_particle", lantern ?? loc, 8, 0.8); });
  if (rec.where === "block") { const b = blockAt(rec); if (b?.typeId === BLOCK) setLantern(b, rec.var, true, b.permutation.getState("wilds:hanging")); }
  try { dim.playSound("block.lantern.place", loc, { pitch: 0.8 }); } catch { /* */ }
  ksStats.recaptured++; return true;
}

// ---- bonding: wild sprites and placed ordinary lanterns
const lures = new Map();       // posKey -> { dim, x, y, z, placer, name, t }
const claimed = new Set();     // sprite ids already heading in
function addLure(p, block) {
  const k = posKey(block.dimension.id, block.location);
  lures.set(k, { dim: block.dimension.id, x: block.location.x, y: block.location.y, z: block.location.z, placer: p.id, name: p.name, t: Date.now(), hanging: !!block.permutation.getState("hanging") });
}
world.afterEvents.playerPlaceBlock.subscribe(guard("ks.place", (e) => {
  const b = e.block;
  if (b.typeId === "minecraft:lantern") { addLure(e.player, b); return; }
  if (b.typeId === BLOCK) placedBonded(e.player, b);
}));

function bondWith(sprite, lure) {
  const dim = world.getDimension(lure.dim), b = dim.getBlock(lure);
  if (!sprite.isValid || b?.typeId !== "minecraft:lantern") return false;
  const v = variantOf(sprite), bond = newId();
  const hanging = !!b.permutation.getState("hanging");
  b.setType(BLOCK);
  const nb = dim.getBlock(lure); setLantern(nb, v, true, hanging);
  const rec = { v: 1, var: v, owner: lure.placer, ownerName: lure.name, state: "contained", where: "block", dim: lure.dim, x: Math.floor(lure.x), y: Math.floor(lure.y), z: Math.floor(lure.z) };
  try { if (sprite.nameTag) rec.name = sprite.nameTag; } catch { /* */ }
  putRec(bond, rec); markBlock(lure.dim, lure, bond);
  particles(dim, "minecraft:basic_flame_particle", { x: lure.x + 0.5, y: lure.y + 0.5, z: lure.z + 0.5 }, 16, 1);
  try { dim.playSound("random.orb", lure, { pitch: 1.4 }); } catch { /* */ }
  sprite.remove();
  lures.delete(posKey(lure.dim, lure)); ksStats.bonded++;
  const p = world.getAllPlayers().find((x) => x.id === lure.placer);
  p?.sendMessage(`§6A ${NAMES[v]} Kindlesprite flew into your lantern! §7Pick it up and use it in the air to let the sprite out.`);
  return true;
}

system.runInterval(guard("ks.lure", () => {
  if (!lures.size) return;
  const now = Date.now();
  for (const [k, l] of lures) {
    if (now - l.t > LURE_MS) { lures.delete(k); continue; }
    let dim; try { dim = world.getDimension(l.dim); } catch { continue; }
    const c = { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 };
    let b; try { b = dim.getBlock(l); } catch { continue; }
    if (!b) continue;                                                     // unloaded: keep waiting
    if (b.typeId !== "minecraft:lantern") { lures.delete(k); continue; }
    if (l.entering) continue;                                             // a sprite is already flying in
    let s = l.sprite && world.getEntity(l.sprite);
    if (!s?.isValid || dist(s.location, c) > ATTRACT_R + 2) {             // pick the closest free wild sprite
      l.sprite = undefined;
      s = dim.getEntities({ type: KS, location: c, maxDistance: ATTRACT_R, families: ["wild_kindlesprite"], closest: 4 })
        .find((x) => !claimed.has(x.id));
      if (!s) continue;
      l.sprite = s.id; claimed.add(s.id);
    }
    if (dist(s.location, c) < 1.4) {
      l.entering = true;
      particles(dim, "minecraft:basic_flame_particle", c, 6, 0.6);
      enterLantern(s, lanternPoint(l.x, l.y, l.z, l.hanging), () => {
        claimed.delete(s.id);
        if (bondWith(s, l)) return true;
        l.entering = false; l.sprite = undefined; return false;         // the lantern went: the sprite drifts on
      });
    } else steer(s, c, 0.18);
  }
}), 10);

function steer(e, target, speed) {
  const l = e.location, dx = target.x - l.x, dy = target.y - l.y, dz = target.z - l.z, d = Math.hypot(dx, dy, dz) || 1;
  try { e.clearVelocity(); e.applyImpulse({ x: (dx / d) * speed, y: (dy / d) * speed, z: (dz / d) * speed }); } catch { /* */ }
}

// ---- interactions
const pending = new Map();     // player id -> { bond, lit, face, t } for a bonded lantern about to be placed
world.beforeEvents.playerInteractWithBlock.subscribe((e) => {
  const p = e.player, b = e.block, it = e.itemStack, info = parseItem(it);
  if (info) { pending.set(p.id, { ...info, face: e.blockFace, t: Date.now() }); return; }
  if (b.typeId === "minecraft:lantern") {                                 // tapping an existing lantern shows it to sprites
    if (e.isFirstEvent !== false && !it) system.run(guard("ks.tap", () => { addLure(p, b); p.sendMessage("§7The lantern glows a little brighter. A Kindlesprite nearby may come to it."); }));
    return;
  }
  if (b.typeId !== BLOCK || it) return;                                   // holding something: normal placing against it
  if (e.isFirstEvent === false) return;
  e.cancel = true;
  const dimId = b.dimension.id, loc = { ...b.location };
  system.run(guard("ks.lanternTap", () => tapBonded(p, dimId, loc)));
});

function tapBonded(p, dimId, loc) {
  const dim = world.getDimension(dimId), b = dim.getBlock(loc); if (b?.typeId !== BLOCK) return;
  const bond = bondAtBlock(dimId, loc), rec = getRec(bond);
  if (!rec) return p.sendMessage("§7This lantern is cold and empty.");
  const hanging = b.permutation.getState("wilds:hanging"), lp = lanternPoint(loc.x, loc.y, loc.z, hanging);
  if (rec.state === "contained") {
    release(bond, rec, dim, besideLantern(lp, p.location.x - lp.x, p.location.z - lp.z), "block"); setLantern(b, rec.var, false, hanging);
    p.sendMessage(`§6The ${NAMES[rec.var]} Kindlesprite drifts out. §7It will stay near its lantern.`); return;
  }
  const e = rec.eid && world.getEntity(rec.eid);
  if (e?.isValid && !transit.has(e.id) && dist(e.location, loc) <= ANCHOR_R + 4) { recapture(bond, rec, e, lp); setLantern(b, rec.var, true, hanging); }
  else p.sendMessage("§7Its sprite is too far away to hear it.");
}

function placedBonded(p, block) {
  const pd = pending.get(p.id); pending.delete(p.id);
  const dimId = block.dimension.id;
  if (!pd || Date.now() - pd.t > 3000) { setLantern(block, 0, false, false); return; }
  let bond = pd.bond, rec = getRec(bond);
  if (!rec) {                                                             // creative copy without a bond: a fresh sprite if lit
    if (!pd.lit) { setLantern(block, pd.v, false, pd.face === "Down"); return; }
    bond = newId(); rec = { v: 1, var: pd.v, owner: p.id, ownerName: p.name, state: "contained" };
  }
  const hanging = pd.face === "Down";
  Object.assign(rec, { where: "block", dim: dimId, x: block.location.x, y: block.location.y, z: block.location.z }); putRec(bond, rec);
  markBlock(dimId, block.location, bond);
  setLantern(block, rec.var, rec.state === "contained", hanging);
}

world.afterEvents.playerBreakBlock.subscribe(guard("ks.break", (e) => {
  const perm = e.brokenBlockPermutation; if (perm.type.id !== BLOCK) return;
  const dimId = e.block.dimension.id, loc = e.block.location, bond = bondAtBlock(dimId, loc), rec = getRec(bond);
  markBlock(dimId, loc, undefined);
  const v = perm.getState("wilds:variant") ?? 0;
  if (!rec) { if (e.player.getGameMode?.() !== "Creative") e.block.dimension.spawnItem(new ItemStack("minecraft:lantern", 1), { x: loc.x + 0.5, y: loc.y + 0.3, z: loc.z + 0.5 }); return; }
  Object.assign(rec, { where: "item", dim: undefined, x: undefined, y: undefined, z: undefined }); putRec(bond, rec);
  e.block.dimension.spawnItem(makeItem(rec.var ?? v, rec.state === "contained", bond), { x: loc.x + 0.5, y: loc.y + 0.3, z: loc.z + 0.5 });
}));

// use in the air: release (lit) or call back (released, within 8)
world.afterEvents.itemUse.subscribe(guard("ks.use", (e) => {
  const p = e.source, info = parseItem(e.itemStack); if (!info) return;
  let bond = info.bond, rec = getRec(bond);
  if (!rec) { if (!info.lit) return; bond = newId(); rec = { v: 1, var: info.v, owner: p.id, ownerName: p.name, state: "contained", where: "item" }; }
  const slot = p.selectedSlotIndex;
  if (rec.state === "contained") {
    const view = p.getViewDirection(), loc = { x: p.location.x + view.x * 1.5, y: p.location.y + 1.6, z: p.location.z + view.z * 1.5 };
    rec.where = "item"; release(bond, rec, p.dimension, { loc, yaw: yawOf(view.x, view.z) }, "item");   // faces away: out of the lantern in hand
    setHeld(p, slot, makeItem(rec.var, false, bond));
    p.sendMessage(`§6Your ${NAMES[rec.var]} Kindlesprite is out. §7Hold its lantern and it follows you.`);
    return;
  }
  const s = rec.eid && world.getEntity(rec.eid);
  if (s?.isValid && transit.has(s.id)) return;
  if (s?.isValid && s.dimension.id === p.dimension.id && dist(s.location, p.location) <= RECALL_R) { recapture(bond, rec, s); rec.where = "item"; putRec(bond, rec); setHeld(p, slot, makeItem(rec.var, true, bond)); }
  else p.sendMessage("§7Your sprite is too far away. Come closer to call it back.");
}));

// use the lantern on the sprite itself: recapture (matching bond only)
world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
  if (e.target?.typeId !== KS) return;
  const info = parseItem(e.itemStack); if (!info) return;
  e.cancel = true;
  const p = e.player, s = e.target, slot = p.selectedSlotIndex;
  system.run(guard("ks.recapture", () => {
    const bond = bondOf(s);
    if (!bond || bond !== info.bond) return p.sendMessage(bond ? "§7That is not this sprite's lantern." : "§7Wild Kindlesprites won't be caught. Place a lantern and wait.");
    const rec = getRec(bond); if (!rec || rec.state !== "released" || transit.has(s.id)) return;
    if (recapture(bond, rec, s)) { rec.where = "item"; putRec(bond, rec); setHeld(p, slot, makeItem(rec.var, true, bond)); }
  }));
});

// a bonded sprite never dies: back into its lantern
world.beforeEvents.entityHurt.subscribe((ev) => {
  const s = ev.hurtEntity; if (s?.typeId !== KS) return;
  if (transit.has(s.id)) { ev.cancel = true; return; }                  // in its lantern clip: untouchable
  const bond = bondOf(s); if (!bond) return;
  let hp; try { hp = s.getComponent("minecraft:health").currentValue; } catch { return; }
  if (hp - ev.damage > 0) return;
  ev.cancel = true;
  system.run(guard("ks.save", () => {
    const rec = getRec(bond); if (!rec || rec.state !== "released" || !s.isValid || transit.has(s.id)) return;
    try { s.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
    recapture(bond, rec, s); ksStats.saved++;
    const o = world.getAllPlayers().find((x) => x.id === rec.owner);
    if (o) { syncItems(o, bond, true); o.sendMessage(`§e${NAMES[rec.var]} Kindlesprite was hurt and fled back into its lantern.`); }
  }));
});

// no duplicates: a bonded sprite that loads while its record says contained (or names another entity) goes away
const checkDupe = (e) => {
  if (e?.typeId !== KS || !e.isValid) return;
  const bond = bondOf(e); if (!bond) return;
  const rec = getRec(bond);
  if (!rec || rec.state !== "released" || (rec.eid && rec.eid !== e.id)) { try { e.remove(); ksStats.dupesRemoved++; } catch { /* */ } }
};
world.afterEvents.entityLoad.subscribe(guard("ks.load", (e) => checkDupe(e.entity)));

// ---- follow, anchor and abilities
const lastAbility = new Map(), lastGreet = new Map();
world.afterEvents.entityRemove.subscribe(guard("ks.gone", (e) => {           // forget sprites that left (no growing maps)
  if (e.typeId !== KS) return;
  lastAbility.delete(e.removedEntityId); lastGreet.delete(e.removedEntityId); claimed.delete(e.removedEntityId);
}), { entityTypes: [KS] });
const CROPS = ["minecraft:wheat", "minecraft:carrots", "minecraft:potatoes", "minecraft:beetroot", "minecraft:melon_stem", "minecraft:pumpkin_stem", "minecraft:sweet_berry_bush"];
function knock(m, from, h, v) {
  const dx = m.location.x - from.x, dz = m.location.z - from.z, d = Math.hypot(dx, dz) || 1;
  try { m.applyKnockback({ x: (dx / d) * h, z: (dz / d) * h }, v); } catch { try { m.applyKnockback(dx / d, dz / d, h, v); } catch { /* */ } }
}
// Each ability: `ready` checks there is something to act on, then the variant's clip plays and `act` lands on the
// clip's cue (Codex's timings, assets/phase_ii/animation_timings.json). `act` looks again, so nothing stale is touched.
const near = (dim, c, r) => dim.getEntities({ families: ["monster"], location: c, maxDistance: r });
function growable(dim, c) {
  const out = [];
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -3; dy <= 1; dy++) {
    let b; try { b = dim.getBlock({ x: Math.floor(c.x) + dx, y: Math.floor(c.y) + dy, z: Math.floor(c.z) + dz }); } catch { continue; }
    if (!b || !CROPS.includes(b.typeId)) continue;
    const st = b.permutation.getAllStates(), key = "growth" in st ? "growth" : "age" in st ? "age" : undefined; if (!key) continue;
    if (st[key] < (key === "growth" ? 7 : 3)) out.push({ b, key, at: st[key] });
  }
  return out;
}
const ABILITY = [
  // Hearth: Ward. Monsters within 6 are pushed away; flame ring. Cue: ward impact 0.38 s.
  { every: 2000, clip: "ability_hearth_ward", cue: 8, ready: (dim, c) => near(dim, c, 6).length > 0,
    act: (s, dim, c) => { for (const m of near(dim, c, 6)) knock(m, c, 1.4, 0.35); ring(dim, "minecraft:basic_flame_particle", c, 2.2, 16); } },
  // Autumn: Harvest Glow. Crops within 3 blocks may grow a stage; sparkles on each. Cue: first spark reaches crops 0.68 s.
  { every: 8000, clip: "ability_autumn_harvest", cue: 14, ready: (dim, c) => growable(dim, c).length > 0,
    act: (s, dim, c) => {
      for (const { b, key, at } of growable(dim, c)) {
        if (Math.random() > 0.35) continue;
        try { b.setPermutation(b.permutation.withState(key, at + 1)); particles(dim, "minecraft:crop_growth_emitter", { x: b.location.x + 0.5, y: b.location.y + 0.5, z: b.location.z + 0.5 }); } catch { /* */ }
      }
      particles(dim, "minecraft:falling_leaves", c, 4, 1.5); } },
  // Frost: Chill. Monsters within 6 get Slowness II for 3 s; snowflakes. Cue: chill leaves the lamps 0.38 s.
  { every: 2500, clip: "ability_frost_chill", cue: 8, ready: (dim, c) => near(dim, c, 6).length > 0,
    act: (s, dim, c) => {
      for (const m of near(dim, c, 6)) { try { m.addEffect("slowness", 60, { amplifier: 1, showParticles: false }); } catch { /* */ } particles(dim, "minecraft:snowflake_particle", { x: m.location.x, y: m.location.y + 1, z: m.location.z }, 6, 1); }
      ring(dim, "minecraft:snowflake_particle", c, 1.8, 12); } },
  // Verdant: Mending Glow. Players within 5 get Regeneration I for 5 s; happy-villager sparkles. Cue: glow peaks 0.65 s.
  { every: 6000, clip: "ability_verdant_mend", cue: 13, ready: (dim, c) => dim.getPlayers({ location: c, maxDistance: 5 }).length > 0,
    act: (s, dim, c) => {
      for (const p of dim.getPlayers({ location: c, maxDistance: 5 })) { try { p.addEffect("regeneration", 100, { amplifier: 0, showParticles: false }); } catch { /* */ } particles(dim, "minecraft:villager_happy", { x: p.location.x, y: p.location.y + 1, z: p.location.z }, 6, 1.2); } } },
  // Umbral: Dread Lure. Monsters within 16 are drawn toward it; soul wisps on each. Cue: lure contracts 0.69 s.
  { every: 1500, clip: "ability_umbral_lure", cue: 14, ready: (dim, c) => near(dim, c, 16).length > 0, idle: (dim, c) => particles(dim, "minecraft:soul_particle", c, 1, 1),
    act: (s, dim, c) => {
      for (const m of near(dim, c, 16)) {
        if (dist(m.location, c) < 2.5) continue;
        knock(m, { x: 2 * m.location.x - c.x, z: 2 * m.location.z - c.z }, 0.45, 0.05);
        particles(dim, "minecraft:soul_particle", { x: m.location.x, y: m.location.y + 1.2, z: m.location.z }, 1);
      }
      ring(dim, "minecraft:soul_particle", c, 1.2, 6); } },
];
function useAbility(s, ab) {
  const dim = s.dimension, c = { ...s.location };
  if (!ab.ready(dim, c)) { ab.idle?.(dim, c); return false; }
  anim(s, ab.clip);
  system.runTimeout(guard("ks.ability", () => {
    if (!s.isValid || transit.has(s.id)) return;
    ab.act(s, s.dimension, { ...s.location });
  }), ab.cue);
  return true;
}

system.runInterval(guard("ks.tick", () => {
  const now = Date.now(), players = world.getAllPlayers();
  for (const d of ["overworld", "nether", "the_end"]) {
    let ss; try { ss = world.getDimension(d).getEntities({ type: KS }); } catch { continue; }
    for (const s of ss) {
      if (!s.isValid || transit.has(s.id)) continue;                     // its lantern clip is playing
      const bond = bondOf(s), dim = s.dimension, c = s.location;
      if (!bond) {                                                        // wild: greet a sneaking player now and then
        setMode(s, "free");                                               // (a wild sprite whose entry was cut off by a restart)
        const p = players.find((x) => x.dimension.id === dim.id && dist(x.location, c) < 4);
        if (p && now - (lastGreet.get(s.id) ?? 0) > 20000) { lastGreet.set(s.id, now); anim(s, p.isSneaking ? "friendly_greeting" : "startled_retreat"); }
        continue;
      }
      const rec = getRec(bond);
      if (!rec || rec.state !== "released" || (rec.eid && rec.eid !== s.id)) { checkDupe(s); continue; }
      const holder = players.find((p) => holdsBond(p, bond));
      if (holder) {
        setMode(s, "follow");
        if (holder.dimension.id !== dim.id || dist(holder.location, c) > 24) { try { s.teleport({ x: holder.location.x, y: holder.location.y + 2, z: holder.location.z }, { dimension: holder.dimension }); } catch { /* */ } }
        else if (dist(holder.location, c) > FOLLOW_GAP) steer(s, { x: holder.location.x, y: holder.location.y + 1.8, z: holder.location.z }, 0.3);
      } else if (rec.where === "block" && rec.dim === dim.id) {
        setMode(s, "anchored");
        const a = { x: rec.x + 0.5, y: rec.y + 1.5, z: rec.z + 0.5 };
        if (dist(a, c) > ANCHOR_R) steer(s, a, 0.25);
      } else setMode(s, "free");
      const ab = ABILITY[variantOf(s)];
      if (ab && now - (lastAbility.get(s.id) ?? 0) >= ab.every) {
        lastAbility.set(s.id, now);
        try { if (useAbility(s, ab)) ksStats.abilities++; } catch (err) { dbg(`ks ability: ${err}`); }
      }
    }
  }
}), 4);

export function ksInfo(e) {
  const bond = bondOf(e), rec = getRec(bond);
  return `kindlesprite ${NAMES[variantOf(e)]} ${Math.floor(e.location.x)},${Math.floor(e.location.y)},${Math.floor(e.location.z)} bond ${bond ?? "-"} ${rec ? JSON.stringify(rec) : ""}`;
}
export const ksLures = () => [...lures.values()];
/** Test hook: treat the lantern at loc as just placed by p. */
export function testLure(p, loc) { const b = p.dimension.getBlock(loc); if (b?.typeId === "minecraft:lantern") { addLure(p, b); return true; } return false; }
/** Test hook: release / recapture by bond id without a player. */
export function testRelease(bond) { const rec = getRec(bond); if (!rec) return "no record"; const b = rec.where === "block" ? blockAt(rec) : undefined;
  if (!b) return "not on a block"; const hanging = b.permutation.getState("wilds:hanging"), lp = lanternPoint(rec.x, rec.y, rec.z, hanging);
  const e = release(bond, rec, b.dimension, besideLantern(lp, 1, 0), "block"); setLantern(b, rec.var, false, hanging); return e ? `released ${e.id}` : "not contained"; }
export function testRecapture(bond) { const rec = getRec(bond); const e = rec?.eid && world.getEntity(rec.eid); if (!e) return "sprite not loaded"; if (transit.has(e.id)) return "busy";
  const b = rec.where === "block" ? blockAt(rec) : undefined, lp = b ? lanternPoint(rec.x, rec.y, rec.z, b.permutation.getState("wilds:hanging")) : undefined;
  return recapture(bond, rec, e, lp) ? "recaptured" : "failed"; }
/** Test hook: mode and clip state of a sprite. */
export const ksMode = (e) => `${MODES[modeOf(e)]}${transit.has(e.id) ? ` (${transit.get(e.id)} clip)` : ""}`;
