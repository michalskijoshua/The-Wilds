// Kindlesprite and the bonded lantern (0.0.25; Phase II section 3, Director 29 Nov 2026; QA TW33 fixes 0.0.34).
// Wild: drifts at dusk and night (spawn_rules/kindlesprite.json). Five variants picked from the biome at spawn:
//   0 Hearth (forest, default), 1 Autumn (birch/dark forest), 2 Frost (snow), 3 Verdant (jungle/swamp), 4 Umbral (Pale Garden).
// Bonding: place an ordinary lantern (it calls for 20 minutes, kept through a restart) or tap one with an empty hand (it
//   keeps calling until a sprite comes or the lantern is broken: TW33-30, Claude's call 1 Dec 2026). A wild sprite
//   within 6 blocks drifts to it and flies in: that lantern becomes a lit Kindlesprite Lantern of its colour, bonded to
//   whoever placed/tapped it first (TW33-06). A lantern held in the hand never captures. Cages never work on sprites.
// The bond (one record per sprite: thewilds:ks:<id>) is the truth; item ids and block looks follow it.
//   contained: the sprite is inside its lantern (placed block, or the item). No entity exists.
//   released: the sprite is out. Holding its lantern (main or off hand): it follows you. Its lantern placed or hung:
//     it stays within 12 blocks of it. Neither: it idles where it is.
// The lantern item carries its bond in an item dynamic property (TW33-12; the lore only says what it is). Lanterns can
//   be given away: whoever holds one controls its sprite (TW33-03, Claude's call). The record keeps the finder (owner)
//   and the last holder (bearer); messages go to whoever holds the lantern now.
// Controls: use the lit lantern item in the air = release; use its lantern on the sprite, or in the air = call it back.
//   Near (8 blocks, same dimension): it flies in. Far, in another dimension or not loaded: the bond pulls it home at once
//   (TW33-01: the old body, if it ever loads again, fades away: never a second sprite, never a death). Tap a placed
//   lantern with an empty hand = let it out / call it in (same rules; TW33-07 checks the dimension).
//   A held lantern whose released sprite is out of reach (unloaded, other dimension) brings it to you within 3 s.
// Abilities (only while released): Hearth Ward, Autumn Harvest Glow, Frost Chill, Verdant Mending, Umbral Dread Lure.
//   Master §18.1 stacking: ONE effective source of each kind per target or crop at a time, across owners and lanterns
//   (per-target cooldowns); Hearth and Umbral share a movement cooldown and only the nearest of them moves a monster.
// A bonded sprite never dies: lethal damage sends it back into its lantern (every copy of its lantern item is relit).
// Looks (Codex's Phase II clips, 0.0.33): the mode (minecraft:mark_variant, thewilds:mode_* events, see
// tools/kindlesprite_build.py) picks the client's clip: free, follow, anchored, exit and enter.
import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";
import { guard, dbg, dist, jget, jset } from "./core/util.js";
import { canGrowUp, growUp } from "./core/crops.js";
import { onDamage } from "./core/damage.js";

const KS = "thewilds:kindlesprite", BLOCK = "thewilds:kindle_lantern";
export const VARIANTS = ["hearth", "autumn", "frost", "verdant", "umbral"];
const NAMES = ["Hearth", "Autumn", "Frost", "Verdant", "Umbral"];
const ATTRACT_R = 6, ANCHOR_R = 12, FOLLOW_GAP = 3, RECALL_R = 8, PLACE_LURE_MS = 20 * 60 * 1000, MAX_LURES = 48, LURES_PER_PLAYER = 16;
const CATCH_UP_MS = 3000;
const MODES = ["free", "follow", "anchored", "exit", "enter"];
const ENTER_TICKS = 34, EXIT_TICKS = 27;                 // lantern contact 1.68 s; exit clip 1.32 s (assets/phase_ii)
const DIMS = { "minecraft:overworld": "Overworld", "minecraft:nether": "Nether", "minecraft:the_end": "End" };
export const ksStats = { bonded: 0, released: 0, recaptured: 0, saved: 0, abilities: 0, dupesRemoved: 0, drawnHome: 0, caughtUp: 0, lanternsRecovered: 0, refused: 0 };
const anim = (e, clip) => { try { e.playAnimation(`animation.wilds_kindlesprite.${clip}`, { blendOutTime: 0.2 }); } catch { /* */ } };
const modeOf = (e) => { try { return e.getComponent("minecraft:mark_variant")?.value ?? 0; } catch { return 0; } };
const setMode = (e, m) => { try { if (modeOf(e) !== MODES.indexOf(m)) e.triggerEvent(`thewilds:mode_${m}`); } catch { /* */ } };
const transit = new Map();     // sprite id -> "exit" | "enter" while its lantern clip plays
const yawOf = (dx, dz) => (Math.atan2(-dx, dz) * 180) / Math.PI;
const playerById = (id) => world.getAllPlayers().find((x) => x.id === id);

// ---- space for a floating sprite (TW33-29): its block and the one above must be open (air or thin plants)
const OPEN = /^minecraft:(air|light_block.*|short_grass|tall_grass|fern|large_fern|snow_layer|.*_carpet|vine|glow_lichen|.*torch|.*flower|.*tulip|poppy|dandelion)$/;
function open1(dim, l) { try { const b = dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) }); return !!b && (b.isAir || OPEN.test(b.typeId)); } catch { return false; } }
const roomy = (dim, l) => open1(dim, l) && open1(dim, { ...l, y: l.y + 0.7 });
const firstRoomy = (dim, list) => list.find((l) => roomy(dim, l));

/** Where a sprite stands so its lantern clip ends (enter) or starts (exit) at the lantern: Codex's endpoint is
 *  0.6 blocks down and 0.6 blocks along the model's +Z, which is behind the sprite. So it faces away from the lantern. */
function besideLantern(lantern, dx, dz) {
  const d = Math.hypot(dx, dz);
  if (d < 0.01) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
  return { loc: { x: lantern.x + dx * 0.6, y: lantern.y + 0.6, z: lantern.z + dz * 0.6 }, yaw: yawOf(dx, dz) };
}
/** besideLantern with room checked: the player's side first, then the other three sides, then above. */
function roomBeside(dim, lantern, dx, dz) {
  const d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  for (const [x, z] of [[ux, uz], [-uz, ux], [uz, -ux], [-ux, -uz]]) { const at = besideLantern(lantern, x, z); if (roomy(dim, at.loc)) return at; }
  const up = { loc: { x: lantern.x, y: lantern.y + 1, z: lantern.z }, yaw: yawOf(ux, uz) };
  return roomy(dim, up.loc) ? up : undefined;
}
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
const bondOf = (e) => { try { return e.getDynamicProperty("thewilds:bond"); } catch { return undefined; } };
const rk = (id) => `thewilds:ks:${id}`;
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

// ---- lantern items: the bond id lives in the item's dynamic property thewilds:bond (TW33-12)
const itemId = (v, lit) => `thewilds:kindle_lantern_${VARIANTS[v]}${lit ? "" : "_empty"}`;
const parseItem = (it) => {
  const m = it?.typeId?.match(/^thewilds:kindle_lantern_([a-z]+?)(_empty)?$/); if (!m) return undefined;
  let bond; try { bond = it.getDynamicProperty("thewilds:bond"); } catch { /* */ }
  if (!bond) { try { for (const l of it.getLore()) { const b = l.match(/bond:([a-z0-9]+)/); if (b) bond = b[1]; } } catch { /* */ } }
  return { v: VARIANTS.indexOf(m[1]), lit: !m[2], bond };
};
function makeItem(v, lit, bond, name) {
  const it = new ItemStack(itemId(v, lit), 1);
  it.setLore([`§7${name ? `${name}, a ` : ""}${NAMES[v]} Kindlesprite`, lit ? "§eThe sprite is inside. Use in the air to let it out." : "§7Empty: hold it and the sprite follows you."]);
  try { it.setDynamicProperty("thewilds:bond", bond); } catch { it.setLore([...it.getLore(), `§8bond:${bond}`]); }
  return it;
}
const held = (p) => {
  const out = [];
  try { const c = p.getComponent("minecraft:inventory")?.container; const it = c?.getItem(p.selectedSlotIndex); if (it) out.push({ it, slot: p.selectedSlotIndex }); } catch { /* */ }
  try { const o = p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand); if (o) out.push({ it: o, slot: "offhand" }); } catch { /* */ }
  return out;
};
/** TW33-02: replaces the lantern of this bond where the player has it NOW (the used slot first, then anywhere,
 *  offhand included). Never touches any other item. Returns false if the player no longer has it. */
function swapBond(p, slot, bond, item) {
  try {
    const c = p.getComponent("minecraft:inventory").container;
    if (typeof slot === "number" && parseItem(c.getItem(slot))?.bond === bond) { c.setItem(slot, item); return true; }
    for (let i = 0; i < c.size; i++) if (parseItem(c.getItem(i))?.bond === bond) { c.setItem(i, item); return true; }
    const eq = p.getComponent("minecraft:equippable");
    if (parseItem(eq?.getEquipment(EquipmentSlot.Offhand))?.bond === bond) { eq.setEquipment(EquipmentSlot.Offhand, item); return true; }
  } catch { /* */ }
  return false;
}
const hasBond = (p, bond) => { try { const c = p.getComponent("minecraft:inventory").container; for (let i = 0; i < c.size; i++) if (parseItem(c.getItem(i))?.bond === bond) return true; return parseItem(p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Offhand))?.bond === bond; } catch { return false; } };
/** Brings every copy of this bond's item, in every online player's inventory, in line with the record (TW33-03). */
function syncAll(bond, rec) { for (const p of world.getAllPlayers()) syncPlayer(p, (b) => (b === bond ? rec : undefined)); }
/** TW34-03/17 (0.0.35): a lantern item whose look (lit or empty) or name line no longer matches its bond's record is
 *  replaced by a fresh one in the same slot (one item, same bond: never a duplicate). Lanterns taken out of a chest or
 *  picked up are put right within 2 s. */
const loreName = (it) => { try { return it.getLore()[0] ?? ""; } catch { return ""; } };
const wantLore = (v, name) => `§7${name ? `${name}, a ` : ""}${NAMES[v]} Kindlesprite`;
function syncPlayer(p, recOf = getRec) {
  let c; try { c = p.getComponent("minecraft:inventory").container; } catch { return; }
  const fix = (it) => {
    const info = parseItem(it); if (!info?.bond) return undefined;
    const rec = recOf(info.bond); if (!rec) return undefined;
    const lit = rec.state === "contained";
    if (info.lit === lit && loreName(it) === wantLore(info.v, rec.name)) return undefined;
    return makeItem(info.v, lit, info.bond, rec.name);
  };
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (!it?.typeId.startsWith("thewilds:kindle_lantern_")) continue; const n = fix(it); if (n) c.setItem(i, n); }
  try { const eq = p.getComponent("minecraft:equippable"), n = fix(eq.getEquipment(EquipmentSlot.Offhand)); if (n) eq.setEquipment(EquipmentSlot.Offhand, n); } catch { /* */ }
}
system.runInterval(guard("ks.items", () => { for (const p of world.getAllPlayers()) syncPlayer(p); }), 40);
/** Who should hear about this sprite: whoever holds its lantern now, else its last bearer, else its finder. */
function tell(bond, rec, msg) {
  const ps = world.getAllPlayers(), holder = ps.find((p) => hasBond(p, bond));
  const who = holder ?? ps.find((p) => p.id === rec.bearer) ?? ps.find((p) => p.id === rec.owner);
  try { who?.sendMessage(msg); } catch { /* */ }
}
const setBearer = (rec, p) => { rec.bearer = p.id; rec.bearerName = p.name; };

// ---- lantern blocks
const blockAt = (r) => { try { return world.getDimension(r.dim).getBlock({ x: r.x, y: r.y, z: r.z }); } catch { return undefined; } };
function setLantern(block, v, lit, hanging) {
  try { block.setPermutation(block.permutation.withState("thewilds:variant", v).withState("thewilds:lit", lit).withState("thewilds:hanging", hanging)); return true; } catch { return false; }
}
export const bondAtBlock = (dim, loc) => jget(`thewilds:ksb:${posKey(dim, loc)}`, null);
const markBlock = (dim, loc, bond) => jset(`thewilds:ksb:${posKey(dim, loc)}`, bond ?? undefined);

// ---- release / recapture
/** Spawns the bonded sprite already in its colour and exit mode, so its first frame is the start of the exit clip. */
function spawnSprite(rec, bond, dim, loc, yaw) {
  const e = dim.spawnEntity(KS, loc, { spawnEvent: `thewilds:emerge_${VARIANTS[rec.var]}`, initialRotation: yaw });
  e.setDynamicProperty("thewilds:bond", bond);
  if (rec.name) e.nameTag = rec.name;
  transit.set(e.id, "exit");
  system.runTimeout(guard("ks.exit", () => { if (transit.get(e.id) === "exit") transit.delete(e.id); }), EXIT_TICKS);
  return e;
}
const lastOf = (e) => ({ dim: e.dimension.id, x: Math.floor(e.location.x), y: Math.floor(e.location.y), z: Math.floor(e.location.z) });
/** `at` = { loc, yaw } with room already checked. */
function release(bond, rec, dim, at, where) {
  if (rec.state !== "contained") return undefined;
  const e = spawnSprite(rec, bond, dim, at.loc, at.yaw);
  Object.assign(rec, { state: "released", eid: e.id, where, last: lastOf(e) }); putRec(bond, rec);
  system.runTimeout(guard("ks.exitFx", () => particles(dim, "minecraft:basic_flame_particle", at.loc, 10, 1.2)), 11);   // unfold accent 0.54 s
  try { dim.playSound("block.lantern.place", at.loc, { pitch: 1.6 }); } catch { /* */ }
  ksStats.released++; return e;
}
/** The record turns "contained" at once (it is the truth); the sprite plays its entry clip and is removed at contact. */
function recapture(bond, rec, e, lantern) {
  const dim = e.dimension, loc = { ...e.location };
  try { rec.name = e.nameTag || undefined; } catch { /* */ }
  Object.assign(rec, { state: "contained", eid: undefined }); putRec(bond, rec);
  enterLantern(e, lantern, () => { particles(dim, "minecraft:basic_flame_particle", lantern ?? loc, 8, 0.8); });
  if (rec.where === "block") { const b = blockAt(rec); if (b?.typeId === BLOCK) setLantern(b, rec.var, true, b.permutation.getState("thewilds:hanging")); }
  try { dim.playSound("block.lantern.place", loc, { pitch: 0.8 }); } catch { /* */ }
  ksStats.recaptured++; return true;
}
/** TW33-01: the bond pulls the sprite home at once (it is far, in another dimension or not loaded). The record is
 *  contained first; a loaded body sparkles away now, an unloaded one is removed the moment it loads (checkDupe). */
function drawHome(bond, rec) {
  const e = rec.eid && world.getEntity(rec.eid);
  if (e?.isValid) { try { rec.name = e.nameTag || undefined; particles(e.dimension, "minecraft:basic_flame_particle", e.location, 8, 0.8); } catch { /* */ } }
  Object.assign(rec, { state: "contained", eid: undefined }); putRec(bond, rec);
  if (e?.isValid) { transit.delete(e.id); try { e.remove(); } catch { /* */ } }
  if (rec.where === "block") { const b = blockAt(rec); if (b?.typeId === BLOCK) setLantern(b, rec.var, true, b.permutation.getState("thewilds:hanging")); }
  ksStats.drawnHome++;
}
/** What a call from (dim, loc) finds: "near" | "busy" | "far" | "dimension" | "unloaded". */
function reach(rec, dimId, loc, r) {
  const e = rec.eid && world.getEntity(rec.eid);
  if (!e?.isValid) return { why: "unloaded" };
  if (transit.has(e.id)) return { why: "busy", e };
  if (e.dimension.id !== dimId) return { why: "dimension", e };
  return { why: dist(e.location, loc) <= r ? "near" : "far", e };
}
const farMsg = (why, rec) => why === "busy" ? "§7Your sprite is busy coming or going. Try again in a moment."
  : `§6Your sprite was ${why === "dimension" ? `in the ${DIMS[rec.last?.dim] ?? "another dimension"}` : why === "unloaded" ? "out of reach (its area isn't loaded)" : "far away"}. §7The bond pulls it home into the lantern.`;

// ---- bonding: wild sprites and placed ordinary lanterns
// Lures persist (thewilds:ks_lures, at most 48 in a world and 16 per player, oldest dropped). In memory each lure also has
// a claimed sprite and a token; a sprite is claimed by one lure at a time (claims), and every way a lure ends releases
// exactly its own claim (TW33-05). The entry callback checks the lure's token, so a replaced lure never completes.
const lures = new Map();       // posKey -> { k, dim, x, y, z, placer, name, t, keep, hanging, sprite?, token?, entering? }
const claims = new Map();      // sprite id -> lure key
const saveLures = () => jset("thewilds:ks_lures", [...lures.values()].map(({ k, dim, x, y, z, placer, name, t, keep, hanging }) => ({ k, dim, x, y, z, placer, name, t, keep, hanging })));
world.afterEvents.worldLoad.subscribe(guard("ks.lures", () => { for (const l of jget("thewilds:ks_lures", [])) lures.set(l.k, l); }));
function cancelLure(k, keepRecord = false) {
  const l = lures.get(k); if (!l) return;
  if (l.sprite && claims.get(l.sprite) === k) claims.delete(l.sprite);
  l.sprite = undefined; l.token = undefined; l.entering = false;
  if (!keepRecord) { lures.delete(k); saveLures(); }
}
function addLure(p, block, keep) {
  const k = posKey(block.dimension.id, block.location), old = lures.get(k);
  if (old) {                                                              // TW33-06: one lure per lantern, first caller keeps it
    if (keep && !old.keep) { old.keep = true; saveLures(); }
    return old.placer === p.id ? "again" : "taken";
  }
  lures.set(k, { k, dim: block.dimension.id, x: block.location.x, y: block.location.y, z: block.location.z, placer: p.id, name: p.name, t: Date.now(), keep, hanging: !!block.permutation.getState("hanging") });
  const mine = [...lures.values()].filter((l) => l.placer === p.id).sort((a, b) => a.t - b.t);
  while (mine.length > LURES_PER_PLAYER) cancelLure(mine.shift().k);
  const all = [...lures.values()].sort((a, b) => a.t - b.t);
  while (all.length > MAX_LURES) cancelLure(all.shift().k);
  saveLures(); return "new";
}
world.afterEvents.playerPlaceBlock.subscribe(guard("ks.place", (e) => {
  const b = e.block;
  if (b.typeId === "minecraft:lantern") { addLure(e.player, b, false); return; }
  if (b.typeId === BLOCK) placedBonded(e.player, b);
}));

function bondWith(sprite, l) {
  const dim = world.getDimension(l.dim), b = dim.getBlock(l);
  if (!sprite.isValid || b?.typeId !== "minecraft:lantern") return false;
  const v = variantOf(sprite), bond = newId();
  const hanging = !!b.permutation.getState("hanging");
  b.setType(BLOCK);
  const nb = dim.getBlock(l); setLantern(nb, v, true, hanging);
  const rec = { v: 2, var: v, owner: l.placer, ownerName: l.name, bearer: l.placer, bearerName: l.name, state: "contained", where: "block", dim: l.dim, x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) };
  try { if (sprite.nameTag) rec.name = sprite.nameTag; } catch { /* */ }
  putRec(bond, rec); markBlock(l.dim, l, bond);
  particles(dim, "minecraft:basic_flame_particle", { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 }, 16, 1);
  try { dim.playSound("random.orb", l, { pitch: 1.4 }); } catch { /* */ }
  sprite.remove();
  cancelLure(l.k); ksStats.bonded++;
  playerById(l.placer)?.sendMessage(`§6A ${NAMES[v]} Kindlesprite flew into your lantern! §7Pick it up and use it in the air to let the sprite out.`);
  return true;
}

system.runInterval(guard("ks.lure", () => {
  if (!lures.size) return;
  const now = Date.now();
  for (const [k, l] of lures) {
    if (!l.keep && now - l.t > PLACE_LURE_MS && !l.entering) { cancelLure(k); continue; }
    let dim; try { dim = world.getDimension(l.dim); } catch { continue; }
    const c = { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 };
    let b; try { b = dim.getBlock(l); } catch { continue; }
    if (!b) continue;                                                     // unloaded: keep waiting
    if (b.typeId !== "minecraft:lantern") { cancelLure(k); continue; }    // broken or replaced: claim released (TW33-05)
    if (l.entering) continue;                                             // a sprite is already flying in
    let s = l.sprite && world.getEntity(l.sprite);
    if (!s?.isValid || dist(s.location, c) > ATTRACT_R + 2 || bondOf(s)) {  // retarget: release the old claim first
      if (l.sprite && claims.get(l.sprite) === k) claims.delete(l.sprite);
      l.sprite = undefined;
      s = dim.getEntities({ type: KS, location: c, maxDistance: ATTRACT_R, families: ["wild_kindlesprite"], closest: 4 })
        .find((x) => !claims.has(x.id) && !transit.has(x.id));
      if (!s) continue;
      l.sprite = s.id; claims.set(s.id, k);
    }
    if (dist(s.location, c) < 1.4) {
      const token = newId(); l.token = token; l.entering = true;
      particles(dim, "minecraft:basic_flame_particle", c, 6, 0.6);
      enterLantern(s, lanternPoint(l.x, l.y, l.z, l.hanging), () => {
        const cur = lures.get(k);
        if (claims.get(s.id) === k) claims.delete(s.id);
        if (cur !== l || l.token !== token) return false;                // replaced or cancelled meanwhile: drift on
        if (bondWith(s, l)) return true;
        l.entering = false; l.sprite = undefined; l.token = undefined; return false;   // the lantern went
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
  if (b.typeId === "minecraft:lantern") {                                 // tapping an existing lantern: it keeps calling
    if (e.isFirstEvent !== false && !it) system.run(guard("ks.tap", () => {
      const r = addLure(p, b, true);
      p.sendMessage(r === "taken" ? "§7Someone else's call is already on this lantern." : r === "again" ? "§7This lantern is already calling. A Kindlesprite nearby may come to it." : "§7The lantern glows a little brighter. It will keep calling until a Kindlesprite comes or you break it.");
    }));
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
  const hanging = b.permutation.getState("thewilds:hanging"), lp = lanternPoint(loc.x, loc.y, loc.z, hanging);
  if (rec.state === "contained") {
    const at = roomBeside(dim, lp, p.location.x - lp.x, p.location.z - lp.z);
    if (!at) { ksStats.refused++; return p.sendMessage("§7There's no room around the lantern for the sprite to come out."); }
    release(bond, rec, dim, at, "block"); setLantern(b, rec.var, false, hanging);
    p.sendMessage(`§6The ${NAMES[rec.var]} Kindlesprite drifts out. §7It will stay near its lantern.`); return;
  }
  const r = reach(rec, dimId, loc, ANCHOR_R + 4);                       // TW33-07: same dimension required
  if (r.why === "near") { recapture(bond, rec, r.e, lp); setLantern(b, rec.var, true, hanging); return; }
  if (r.why === "busy") return p.sendMessage(farMsg("busy", rec));
  drawHome(bond, rec); setLantern(b, rec.var, true, hanging); syncAll(bond, rec);
  p.sendMessage(farMsg(r.why, rec));
}

function placedBonded(p, block) {
  const pd = pending.get(p.id); pending.delete(p.id);
  const dimId = block.dimension.id;
  if (!pd || Date.now() - pd.t > 3000) { setLantern(block, 0, false, false); return; }
  let bond = pd.bond, rec = getRec(bond);
  if (!rec) {                                                             // creative copy without a bond: a fresh sprite if lit
    if (!pd.lit) { setLantern(block, pd.v, false, pd.face === "Down"); return; }
    bond = newId(); rec = { v: 2, var: pd.v, owner: p.id, ownerName: p.name, state: "contained" };
  }
  const hanging = pd.face === "Down";
  setBearer(rec, p);
  Object.assign(rec, { where: "block", dim: dimId, x: block.location.x, y: block.location.y, z: block.location.z }); putRec(bond, rec);
  markBlock(dimId, block.location, bond);
  setLantern(block, rec.var, rec.state === "contained", hanging);
}

/** The lantern left its block (a player broke it, or TW33-04: it is gone for another reason): its bond becomes an item
 *  dropped there, once. */
function lanternToItem(bond, rec, dim, loc) {
  Object.assign(rec, { where: "item", dim: undefined, x: undefined, y: undefined, z: undefined }); putRec(bond, rec);
  dim.spawnItem(makeItem(rec.var, rec.state === "contained", bond, rec.name), { x: loc.x + 0.5, y: loc.y + 0.3, z: loc.z + 0.5 });
}
world.afterEvents.playerBreakBlock.subscribe(guard("ks.break", (e) => {
  const perm = e.brokenBlockPermutation; if (perm.type.id !== BLOCK) return;
  const dimId = e.block.dimension.id, loc = e.block.location, bond = bondAtBlock(dimId, loc), rec = getRec(bond);
  markBlock(dimId, loc, undefined);
  if (!rec || rec.where !== "block" || posKey(rec.dim, rec) !== posKey(dimId, loc)) {
    if (e.player.getGameMode?.() !== "Creative") e.block.dimension.spawnItem(new ItemStack("minecraft:lantern", 1), { x: loc.x + 0.5, y: loc.y + 0.3, z: loc.z + 0.5 });
    return;
  }
  lanternToItem(bond, rec, e.block.dimension, loc);
}));

// TW33-04 (0.0.34): every 10 s, bonded lanterns recorded on a LOADED block that is no longer there are reconciled once:
// moved by a piston (an unmarked bonded lantern within 12 blocks along a line) -> that block carries the bond now;
// otherwise the bond drops as its lantern item at the old spot. An unloaded spot is left alone.
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
system.runInterval(guard("ks.lanterns", () => {
  for (const id of world.getDynamicPropertyIds()) {
    if (!id.startsWith("thewilds:ks:")) continue;
    const bond = id.slice("thewilds:ks:".length), rec = getRec(bond); if (rec?.where !== "block" || !rec.dim) continue;
    let dim; try { dim = world.getDimension(rec.dim); } catch { continue; }
    const b = blockAt(rec); if (!b) continue;
    if (b.typeId === BLOCK) {                                              // TW34-17: its look follows the bond (lit = sprite inside)
      try { const lit = rec.state === "contained"; if (b.permutation.getState("thewilds:lit") !== lit || b.permutation.getState("thewilds:variant") !== rec.var) { setLantern(b, rec.var, lit, b.permutation.getState("thewilds:hanging")); ksStats.lanternsRelit = (ksStats.lanternsRelit ?? 0) + 1; } } catch { /* */ }
      continue;
    }
    let moved;
    for (const [ax, ay, az] of AXES) {
      for (let i = 1; i <= 12 && !moved; i++) {
        const l = { x: rec.x + ax * i, y: rec.y + ay * i, z: rec.z + az * i };
        let nb; try { nb = dim.getBlock(l); } catch { break; }
        if (nb?.typeId === BLOCK && !bondAtBlock(rec.dim, l) && nb.permutation.getState("thewilds:variant") === rec.var) moved = { nb, l };
      }
      if (moved) break;
    }
    markBlock(rec.dim, rec, undefined);
    if (moved) { Object.assign(rec, { x: moved.l.x, y: moved.l.y, z: moved.l.z }); putRec(bond, rec); markBlock(rec.dim, moved.l, bond); continue; }
    lanternToItem(bond, rec, dim, { x: rec.x, y: rec.y, z: rec.z }); ksStats.lanternsRecovered++;
    tell(bond, rec, `§eYour ${NAMES[rec.var]} Kindlesprite's lantern fell. §7It is lying where it hung.`);
  }
}), 200);

// use in the air: release (lit) or call back (released)
world.afterEvents.itemUse.subscribe(guard("ks.use", (e) => {
  const p = e.source, info = parseItem(e.itemStack); if (!info) return;
  let bond = info.bond, rec = getRec(bond);
  if (!rec) { if (!info.lit) return; bond = newId(); rec = { v: 2, var: info.v, owner: p.id, ownerName: p.name, state: "contained", where: "item" }; }
  const slot = p.selectedSlotIndex;
  setBearer(rec, p);
  if (rec.state === "contained") {
    const view = p.getViewDirection(), base = p.location;
    const spots = [1.5, 1, 0.5].flatMap((f) => [{ x: base.x + view.x * f, y: base.y + 1.6, z: base.z + view.z * f }, { x: base.x + view.x * f, y: base.y + 1, z: base.z + view.z * f }]);
    const loc = firstRoomy(p.dimension, spots);
    if (!loc) { ksStats.refused++; return p.sendMessage("§7There's no room here for the sprite to come out."); }   // TW33-29
    rec.where = "item";
    if (!release(bond, rec, p.dimension, { loc, yaw: yawOf(view.x, view.z) }, "item")) return;
    if (!swapBond(p, slot, bond, makeItem(rec.var, false, bond, rec.name))) { drawHome(bond, rec); return; }
    p.sendMessage(`§6Your ${NAMES[rec.var]} Kindlesprite is out. §7Hold its lantern and it follows you.`);
    return;
  }
  const r = reach(rec, p.dimension.id, p.location, RECALL_R);
  if (r.why === "busy") return p.sendMessage(farMsg("busy", rec));
  if (r.why === "near") {
    if (!swapBond(p, slot, bond, makeItem(rec.var, true, bond, rec.name))) return;
    rec.where = "item"; recapture(bond, rec, r.e); return;
  }
  rec.where = "item"; drawHome(bond, rec); syncAll(bond, rec);
  p.sendMessage(farMsg(r.why, rec));
}));

// use the lantern on the sprite itself: recapture (matching bond only, the lantern still in the player's hands: TW33-02)
world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
  if (e.target?.typeId !== KS) return;
  const info = parseItem(e.itemStack); if (!info) return;
  e.cancel = true;
  const p = e.player, s = e.target, slot = p.selectedSlotIndex;
  system.run(guard("ks.recapture", () => {
    const bond = bondOf(s);
    if (!bond || bond !== info.bond) return p.sendMessage(bond ? "§7That is not this sprite's lantern." : "§7Wild Kindlesprites won't be caught. Place a lantern and wait.");
    const rec = getRec(bond); if (!rec || rec.state !== "released" || !s.isValid || transit.has(s.id)) return;
    if (s.dimension.id !== p.dimension.id || dist(s.location, p.location) > RECALL_R) return p.sendMessage("§7Come closer to your sprite.");
    if (!swapBond(p, slot, bond, makeItem(rec.var, true, bond, rec.name))) return p.sendMessage("§7You need its lantern in your hands.");
    setBearer(rec, p); rec.where = "item"; recapture(bond, rec, s);
  }));
});

// a bonded sprite never dies: back into its lantern
onDamage("gate", "ks.transit", (ev) => { const s = ev.hurtEntity; if (s?.typeId === KS && transit.has(s.id)) ev.cancel = true; });   // in its lantern clip
onDamage("final", "ks.save", (ev) => {                                    // TW36-09: on the final number
  const s = ev.hurtEntity; if (s?.typeId !== KS) return;
  const bond = bondOf(s); if (!bond) return;
  let hp; try { hp = s.getComponent("minecraft:health").currentValue; } catch { return; }
  if (hp - ev.damage > 0) return;
  ev.cancel = true;
  system.run(guard("ks.save", () => {
    const rec = getRec(bond); if (!rec || rec.state !== "released" || !s.isValid || transit.has(s.id)) return;
    try { s.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
    recapture(bond, rec, s); ksStats.saved++;
    syncAll(bond, rec);
    tell(bond, rec, `§e${rec.name ?? `${NAMES[rec.var]} Kindlesprite`} was hurt and fled back into its lantern.`);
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
// TW33-01: the moment a released sprite unloads, its record keeps that spot and dimension
world.beforeEvents.entityRemove.subscribe((ev) => {
  const e = ev.removedEntity; if (e?.typeId !== KS) return;
  let bond, last, id, name; try { bond = e.getDynamicProperty("thewilds:bond"); last = lastOf(e); id = e.id; name = e.nameTag || undefined; } catch { return; }
  if (!bond) return;
  system.run(() => { const rec = getRec(bond); if (rec?.state === "released" && rec.eid === id) { rec.last = last; rec.name = name; putRec(bond, rec); } });   // TW34-03
});

// ---- follow, anchor and abilities
const lastAbility = new Map(), lastGreet = new Map(), missingSince = new Map();
world.afterEvents.entityRemove.subscribe(guard("ks.gone", (e) => {           // forget sprites that left (no growing maps)
  if (e.typeId !== KS) return;
  lastAbility.delete(e.removedEntityId); lastGreet.delete(e.removedEntityId); claims.delete(e.removedEntityId);
}), { entityTypes: [KS] });
function knock(m, from, h, v) {
  const dx = m.location.x - from.x, dz = m.location.z - from.z, d = Math.hypot(dx, dz) || 1;
  try { m.applyKnockback({ x: (dx / d) * h, z: (dz / d) * h }, v); } catch { try { m.applyKnockback(dx / d, dz / d, h, v); } catch { /* */ } }
}
// §18.1: per-target cooldowns shared by every sprite of a kind (key kind:target), pruned every 30 s
const tcool = new Map(), mcool = new Map();
const cool = (key, ms, now) => { if (now - (tcool.get(key) ?? -1e12) < ms) return false; tcool.set(key, now); return true; };
system.runInterval(() => { const old = Date.now() - 30000; for (const [k, t] of tcool) if (t < old) tcool.delete(k); for (const [k, v] of mcool) if (v.t < old) mcool.delete(k); }, 600);
let movers = [];               // this tick's released Hearth (0) and Umbral (4) sprites: { id, v, dim, loc }
const MOVE = { 0: { r: 6, every: 2000 }, 4: { r: 16, every: 1500 } };
/** Is sprite s the winning mover for monster m (nearest Hearth/Umbral in reach; equal distance: lower id), and is the
 *  shared movement cooldown over? Marks the move when it is. */
function mayMove(s, m, now) {
  const ml = m.location;
  let best;
  for (const o of movers) {
    if (o.dim !== s.dimension.id) continue;
    const d = dist(o.loc, ml); if (d > MOVE[o.v].r) continue;
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) <= 1e-6 && o.id < best.id)) best = { ...o, d };
  }
  if (!best || best.id !== s.id) return false;
  const last = mcool.get(m.id);
  if (last && now - last.t < MOVE[best.v].every) return false;
  mcool.set(m.id, { t: now }); return true;
}
const near = (dim, c, r) => dim.getEntities({ families: ["monster"], location: c, maxDistance: r });
function growable(dim, c) {
  const out = [];
  for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -2; dy <= 1; dy++) {
    let b; try { b = dim.getBlock({ x: Math.floor(c.x) + dx, y: Math.floor(c.y) + dy, z: Math.floor(c.z) + dz }); } catch { continue; }
    if (!b || b.isAir) continue;
    let under; try { under = b.below(); } catch { continue; }
    if (canGrowUp(b, under, true)) out.push(b);
  }
  return out;
}
// Each ability: `ready` finds what it would act on (computed once per pulse), the variant's clip plays and `act` lands
// on the clip's cue (Codex's timings) and looks again, so nothing stale is touched.
const ABILITY = [
  // Hearth: Ward. Monsters within 6 are pushed away (nearest Hearth/Umbral wins, shared cooldown 2 s). Cue 0.38 s.
  { every: 2000, clip: "ability_hearth_ward", cue: 8, ready: (dim, c) => near(dim, c, 6).length > 0,
    act: (s, dim, c, now) => { for (const m of near(dim, c, 6)) if (mayMove(s, m, now)) knock(m, c, 1.4, 0.35); ring(dim, "minecraft:basic_flame_particle", c, 2.2, 16); } },
  // Autumn: Harvest Glow. Each crop within 3 has a 25% chance of one stage, at most once per crop per 8 s across all
  // Autumn sprites, at most 3 crops per pulse (vanilla, Guilds+ and sweet berries). Cue 0.68 s.
  { every: 8000, clip: "ability_autumn_harvest", cue: 14, ready: (dim, c) => growable(dim, c),
    act: (s, dim, c, now, found) => {
      let n = 0;
      for (const b0 of found) {
        if (n >= 3) break;
        const l = b0.location, dx = l.x - Math.floor(c.x), dy = l.y - Math.floor(c.y), dz = l.z - Math.floor(c.z);
        if (Math.abs(dx) > 3 || Math.abs(dz) > 3 || dy < -2 || dy > 1) continue;     // TW34-28: inside the pulse, around it now
        let b; try { b = dim.getBlock(l); } catch { continue; }
        const key = `autumn:${dim.id}:${b0.location.x},${b0.location.y},${b0.location.z}`;
        if (!b || !canGrowUp(b, b.below(), true) || now - (tcool.get(key) ?? -1e12) < 8000) continue;
        tcool.set(key, now);
        if (Math.random() >= 0.25) continue;
        try { if (growUp(b, true)) { n++; particles(dim, "minecraft:crop_growth_emitter", { x: b.location.x + 0.5, y: b.location.y + 0.5, z: b.location.z + 0.5 }); } } catch { /* */ }
      }
      particles(dim, "minecraft:falling_leaves", c, 4, 1.5); } },
  // Frost: Chill. Monsters within 6 get Slowness II for 3 s, refreshed at most once per monster per 3 s. Cue 0.38 s.
  { every: 2500, clip: "ability_frost_chill", cue: 8, ready: (dim, c) => near(dim, c, 6).length > 0,
    act: (s, dim, c, now) => {
      for (const m of near(dim, c, 6)) {
        if (!cool(`frost:${m.id}`, 3000, now)) continue;
        try { m.addEffect("slowness", 60, { amplifier: 1, showParticles: false }); } catch { /* */ }
        particles(dim, "minecraft:snowflake_particle", { x: m.location.x, y: m.location.y + 1, z: m.location.z }, 6, 1);
      }
      ring(dim, "minecraft:snowflake_particle", c, 1.8, 12); } },
  // Verdant: Mending Glow. Players within 5 get Regeneration I for 5 s, once per player per 6 s across all Verdant
  // sprites; never replaces a stronger or longer Regeneration they already have. Cue 0.65 s.
  { every: 6000, clip: "ability_verdant_mend", cue: 13, ready: (dim, c) => dim.getPlayers({ location: c, maxDistance: 5 }).length > 0,
    act: (s, dim, c, now) => {
      for (const p of dim.getPlayers({ location: c, maxDistance: 5 })) {
        let cur; try { cur = p.getEffect("regeneration"); } catch { /* */ }
        if (cur && (cur.amplifier > 0 || cur.duration > 100)) continue;
        if (!cool(`verdant:${p.id}`, 6000, now)) continue;
        try { p.addEffect("regeneration", 100, { amplifier: 0, showParticles: false }); } catch { /* */ }
        particles(dim, "minecraft:villager_happy", { x: p.location.x, y: p.location.y + 1, z: p.location.z }, 6, 1.2);
      } } },
  // Umbral: Dread Lure. Monsters within 16 are drawn toward it (nearest Hearth/Umbral wins, shared cooldown 1.5 s).
  // Danger on purpose. Cue 0.69 s.
  { every: 1500, clip: "ability_umbral_lure", cue: 14, ready: (dim, c) => near(dim, c, 16).length > 0, idle: (dim, c) => particles(dim, "minecraft:soul_particle", c, 1, 1),
    act: (s, dim, c, now) => {
      for (const m of near(dim, c, 16)) {
        if (dist(m.location, c) < 2.5 || !mayMove(s, m, now)) continue;
        knock(m, { x: 2 * m.location.x - c.x, z: 2 * m.location.z - c.z }, 0.45, 0.05);
        particles(dim, "minecraft:soul_particle", { x: m.location.x, y: m.location.y + 1.2, z: m.location.z }, 1);
      }
      ring(dim, "minecraft:soul_particle", c, 1.2, 6); } },
];
// TW34-28 (0.0.35): at the cue the sprite must still be this bond's released sprite, in the dimension it started in;
// if it moved (caught up with its holder, drifted) what it acts on is looked for again around where it is now.
function useAbility(s, ab) {
  const dim = s.dimension, c = { ...s.location }, found = ab.ready(dim, c), bond = bondOf(s);
  if (!found || (Array.isArray(found) && !found.length)) { ab.idle?.(dim, c); return false; }
  anim(s, ab.clip);
  system.runTimeout(guard("ks.ability", () => {
    if (!s.isValid || transit.has(s.id) || s.dimension.id !== dim.id) return;
    const rec = bond && getRec(bond); if (!rec || rec.state !== "released" || rec.eid !== s.id) return;
    const nc = { ...s.location };
    let f = found;
    if (Array.isArray(found) && dist(nc, c) > 1) { f = ab.ready(s.dimension, nc); if (!f?.length) return; }
    ab.act(s, s.dimension, nc, Date.now(), f);
  }), ab.cue);
  return true;
}

/** TW33-15: each player's held lanterns, read once per tick: bond -> player. */
function holders(players) {
  const m = new Map();
  for (const p of players) for (const { it } of held(p)) { const b = parseItem(it)?.bond; if (b && !m.has(b)) m.set(b, p); }
  return m;
}
/** A free spot near the holder for a following sprite: above the head, at the head, beside. */
const nearHolder = (h) => firstRoomy(h.dimension, [{ x: h.location.x, y: h.location.y + 2, z: h.location.z }, { x: h.location.x, y: h.location.y + 1.4, z: h.location.z },
  { x: h.location.x + 1, y: h.location.y + 1, z: h.location.z }, { x: h.location.x - 1, y: h.location.y + 1, z: h.location.z }, { x: h.location.x, y: h.location.y + 1, z: h.location.z + 1 }, { x: h.location.x, y: h.location.y + 1, z: h.location.z - 1 }]);

system.runInterval(guard("ks.tick", () => {
  const now = Date.now(), players = world.getAllPlayers(), hold = holders(players);
  const sprites = [];
  for (const d of ["overworld", "nether", "the_end"]) {                  // one query per dimension per pass (ticking areas count)
    try { sprites.push(...world.getDimension(d).getEntities({ type: KS })); } catch { /* */ }
  }
  movers = [];
  for (const s of sprites) { const v = variantOf(s); if ((v === 0 || v === 4) && bondOf(s) && !transit.has(s.id)) movers.push({ id: s.id, v, dim: s.dimension.id, loc: { ...s.location } }); }
  const seen = new Set();
  for (const s of sprites) {
    if (!s.isValid || transit.has(s.id)) continue;                       // its lantern clip is playing
    const bond = bondOf(s), dim = s.dimension, c = s.location;
    if (!bond) {                                                          // wild: greet a sneaking player now and then
      setMode(s, "free");
      const p = players.find((x) => x.dimension.id === dim.id && dist(x.location, c) < 4);
      if (p && now - (lastGreet.get(s.id) ?? 0) > 20000) { lastGreet.set(s.id, now); anim(s, p.isSneaking ? "friendly_greeting" : "startled_retreat"); }
      continue;
    }
    const rec = getRec(bond);
    if (!rec || rec.state !== "released" || (rec.eid && rec.eid !== s.id)) { checkDupe(s); continue; }
    seen.add(bond);
    const holder = hold.get(bond);
    if (holder) {
      setMode(s, "follow");
      if (holder.dimension.id !== dim.id || dist(holder.location, c) > 24) { const to = nearHolder(holder); if (to) { try { s.teleport(to, { dimension: holder.dimension }); } catch { /* */ } } }
      else if (dist(holder.location, c) > FOLLOW_GAP) steer(s, { x: holder.location.x, y: holder.location.y + 1.8, z: holder.location.z }, 0.3);
    } else if (rec.where === "block" && rec.dim === dim.id) {
      setMode(s, "anchored");
      const a = { x: rec.x + 0.5, y: rec.y + 1.5, z: rec.z + 0.5 };
      if (dist(a, c) > ANCHOR_R) steer(s, a, 0.25);
    } else setMode(s, "free");
    const nm = s.nameTag || undefined;                                    // TW34-03: a new name (or a cleared one) is saved at once
    if (nm !== rec.name) { rec.name = nm; putRec(bond, rec); ksStats.renamed = (ksStats.renamed ?? 0) + 1; }
    if (!rec.last || rec.last.dim !== dim.id || Math.hypot(rec.last.x - c.x, rec.last.z - c.z) > 8) { rec.last = lastOf(s); putRec(bond, rec); }
    const ab = ABILITY[variantOf(s)];
    if (ab && now - (lastAbility.get(s.id) ?? 0) >= ab.every) {
      lastAbility.set(s.id, now);
      try { if (useAbility(s, ab)) ksStats.abilities++; } catch (err) { dbg(`ks ability: ${err}`); }
    }
  }
  // TW33-01: a held lantern whose released sprite is not loaded anywhere: after 3 s it catches up with its holder
  for (const [bond, h] of hold) {
    if (seen.has(bond)) { missingSince.delete(bond); continue; }
    const rec = getRec(bond); if (rec?.state !== "released") { missingSince.delete(bond); continue; }
    const e = rec.eid && world.getEntity(rec.eid);
    if (e?.isValid) { missingSince.delete(bond); if (!transit.has(e.id) && e.dimension.id !== h.dimension.id) { const to = nearHolder(h); if (to) try { e.teleport(to, { dimension: h.dimension }); } catch { /* */ } } continue; }
    if (!missingSince.has(bond)) { missingSince.set(bond, now); continue; }
    if (now - missingSince.get(bond) < CATCH_UP_MS) continue;
    const to = nearHolder(h); if (!to) continue;
    missingSince.delete(bond);
    const ne = spawnSprite(rec, bond, h.dimension, to, h.getRotation().y);
    Object.assign(rec, { eid: ne.id, last: lastOf(ne) }); setBearer(rec, h); putRec(bond, rec);   // the old body fades if it ever loads
    ksStats.caughtUp++;
  }
  for (const b of missingSince.keys()) if (!hold.has(b)) missingSince.delete(b);
}), 4);

export function ksInfo(e) {
  const bond = bondOf(e), rec = getRec(bond);
  return `kindlesprite ${NAMES[variantOf(e)]} ${Math.floor(e.location.x)},${Math.floor(e.location.y)},${Math.floor(e.location.z)} bond ${bond ?? "-"} ${rec ? JSON.stringify(rec) : ""}`;
}
export const ksLures = () => [...lures.values()].map(({ k, placer, keep, sprite, entering }) => ({ k, placer, keep, sprite, entering }));
export const ksClaims = () => [...claims.entries()];
/** Test hook: treat the lantern at loc as just placed (keep = tapped) by p. */
export function testLure(p, loc, keep = false) { const b = p.dimension.getBlock(loc); if (b?.typeId === "minecraft:lantern") return addLure(p, b, keep); return false; }
/** Test hook: release / recapture / draw home by bond id without a player. */
export function testRelease(bond) { const rec = getRec(bond); if (!rec) return "no record"; const b = rec.where === "block" ? blockAt(rec) : undefined;
  if (!b) return "not on a block"; const hanging = b.permutation.getState("thewilds:hanging"), lp = lanternPoint(rec.x, rec.y, rec.z, hanging);
  const at = roomBeside(b.dimension, lp, 1, 0); if (!at) return "no room";
  const e = release(bond, rec, b.dimension, at, "block"); setLantern(b, rec.var, false, hanging); return e ? `released ${e.id}` : "not contained"; }
export function testRecapture(bond) { const rec = getRec(bond); const e = rec?.eid && world.getEntity(rec.eid); if (!e) return "sprite not loaded"; if (transit.has(e.id)) return "busy";
  const b = rec.where === "block" ? blockAt(rec) : undefined, lp = b ? lanternPoint(rec.x, rec.y, rec.z, b.permutation.getState("thewilds:hanging")) : undefined;
  return recapture(bond, rec, e, lp) ? "recaptured" : "failed"; }
export function testDrawHome(bond) { const rec = getRec(bond); if (rec?.state !== "released") return "not released"; drawHome(bond, rec); return `drawn home: ${getRec(bond).state}`; }
export const testRec = (bond) => getRec(bond);
/** Test hook: an item for this bond (as a player would carry it). */
export const testItem = (bond) => { const rec = getRec(bond); return rec ? makeItem(rec.var, rec.state === "contained", bond, rec.name) : undefined; };
export const ksMode = (e) => `${MODES[modeOf(e)]}${transit.has(e.id) ? ` (${transit.get(e.id)} clip)` : ""}`;
