// Companions (0.0.21, Checkpoint C: TW-30 to TW-33). Reusable for future pets: a species registers once.
//
// Knocked out instead of dying (TW-30): damage that would kill a TAMED companion is cancelled before it lands
// (world.beforeEvents.entityHurt, so one huge hit works too) and it is knocked out at 1 health: it can't move, fight or
// do tricks, takes no damage, drops nothing, stays its owner's. Feeding its healing food heals it (4 each); at 10 health
// (half) it gets up. No healing on its own. Wild ones stay mortal.
// Rescue: lethal fall or combat damage knocks it out where it is. Lava, fire, drowning, suffocation and the void move it
// first: to safe ground within 8 blocks, else next to its owner, else to its Wander home, else to the last safe spot it
// stood on (checked every 5 s); it stays knocked out. A rescue
// can happen at most once every 3 s per companion (no teleport loops). Ordinary combat never teleports.
// Registry (TW-33): world property wilds:companions = { uid: { sp, variant, name, owner, ownerName, hp, down, mode, home,
// last: { dim, x, y, z }, seen, recall } }. uid is stored on the creature (thewilds:uid). Written only when something changes.
// Recall (Whistle, and Guilds+ later): a loaded companion is moved to safe ground near the caller. An unloaded one gets a short-lived ticking area at its last known spot so it loads, then it is moved; if that fails the
// recall waits in the record and happens the next time it loads. Never a replacement, never a heal, owner only.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dbg, VERSION } from "./core/util.js";
import { recordStore } from "./core/store.js";
import { onDamage } from "./core/damage.js";
import { entityById } from "./core/util.js";

const STORE = recordStore("comp");   // TW-62: one record per companion (core/store.js)
export const SPECIES = new Map();          // typeId -> { name, food:Set, heal, recoverAt, downEvent, upEvent, modeEvent(m), downClip }
export function registerCompanion(typeId, cfg) { SPECIES.set(typeId, { heal: 4, recoverAt: 10, ...cfg, food: new Set(cfg.food) }); }
export const compStats = { downs: 0, saved: 0, rescues: 0, recalls: 0, queued: 0, writes: 0 };
const isTame = (e) => { try { return !!e.getComponent("minecraft:is_tamed"); } catch { return false; } };
export const ownerOf = (e) => { try { return e.getDynamicProperty("thewilds:owner"); } catch { return undefined; } };
export const isDown = (e) => { try { return !!e.getDynamicProperty("thewilds:down"); } catch { return false; } };
const HAZARD = new Set(["lava", "fire", "fireTick", "magma", "drowning", "suffocation", "void"]);
const uidOf = (e) => { let u = e.getDynamicProperty("thewilds:uid"); if (!u) { u = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`; e.setDynamicProperty("thewilds:uid", u); } return u; };

// ---- safe ground
const SOFT = /^minecraft:(air|short_grass|tall_grass|fern|large_fern|snow_layer|.*_flower|.*tulip|poppy|dandelion|blue_orchid|allium|azure_bluet|oxeye_daisy|cornflower|lily_of_the_valley|.*_carpet)$/;
const BAD_FLOOR = /lava|water|fire|magma|cactus|campfire|sweet_berry|powder_snow|air$|light_block/;
function safeAt(dim, x, y, z) {
  try {
    const feet = dim.getBlock({ x, y, z }), head = dim.getBlock({ x, y: y + 1, z }), floor = dim.getBlock({ x, y: y - 1, z });
    if (!feet || !head || !floor) return false;
    if (!(feet.isAir || SOFT.test(feet.typeId)) || !(head.isAir || SOFT.test(head.typeId))) return false;
    if (floor.isAir || floor.isLiquid || BAD_FLOOR.test(floor.typeId)) return false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = dim.getBlock({ x: x + dx, y, z: z + dz }); if (n && /lava|fire/.test(n.typeId)) return false; }
    return true;
  } catch { return false; }
}
/** The nearest safe spot around a point (radius r, 4 up or down), or undefined. `surface`: as a last resort, the top of
 *  that column (emergency rescue from the void or deep water only; never for an ordinary recall: TW36-15). */
export function safeNear(dim, at, r = 8, surface = true) {
  const cx = Math.floor(at.x), cy = Math.floor(at.y), cz = Math.floor(at.z);
  for (let d = 0; d <= r; d++) for (let dx = -d; dx <= d; dx++) for (let dz = -d; dz <= d; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
    for (const dy of [0, 1, -1, 2, -2, 3, -3, 4, -4]) if (safeAt(dim, cx + dx, cy + dy, cz + dz)) return { x: cx + dx + 0.5, y: cy + dy, z: cz + dz + 0.5 };
  }
  if (!surface) return undefined;
  // the void or deep water: try straight above, up to the top
  try { const top = dim.getTopmostBlock({ x: cx, z: cz }); if (top && !top.isLiquid && safeAt(dim, cx, top.location.y + 1, cz)) return { x: cx + 0.5, y: top.location.y + 1, z: cz + 0.5 }; } catch { /* */ }
  return undefined;
}

// ---- knocked out
export function knockOut(e) {
  const sp = SPECIES.get(e.typeId); if (!sp) return;
  if (!isDown(e)) { e.setDynamicProperty("thewilds:down", true); e.triggerEvent(sp.downEvent); compStats.downs++; }
  try { e.getComponent("minecraft:health").setCurrentValue(1); } catch { /* */ }
  try { e.extinguishFire(); } catch { /* */ }
  note(e);
  const o = entityById(ownerOf(e) ?? ""); try { o?.sendMessage(`§e${e.nameTag || sp.name} is knocked out! Feed it ${sp.foodName} to help it up.`); } catch { /* */ }
}
export function getUp(e) {
  const sp = SPECIES.get(e.typeId); if (!sp || !isDown(e)) return;
  e.setDynamicProperty("thewilds:down", undefined); e.triggerEvent(sp.upEvent);
  e.triggerEvent(sp.modeEvent(e.getDynamicProperty("thewilds:mode") ?? "follow"));
  note(e);
}
/** Healing food while knocked out. Returns the new health. */
export function healDown(e) {
  const sp = SPECIES.get(e.typeId), h = e.getComponent("minecraft:health"); if (!sp || !h) return undefined;
  h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + sp.heal));
  if (h.currentValue >= sp.recoverAt) getUp(e);
  note(e);
  return h.currentValue;
}
const lastRescue = new Map();
system.runInterval(() => { const old = system.currentTick - 200; for (const [k, t] of lastRescue) if (t < old) lastRescue.delete(k); }, 1200);   // TW-50
export function rescue(e, why) {
  const t = system.currentTick; if (t - (lastRescue.get(e.id) ?? -999) < 60) return "too soon";
  lastRescue.set(e.id, t);
  const dim = e.dimension;
  let to = safeNear(dim, e.location, 8), where = "nearby";
  if (!to) { const o = entityById(ownerOf(e) ?? ""); if (o?.isValid) { const s = safeNear(o.dimension, o.location, 6); if (s) { to = { ...s, dim: o.dimension }; where = "by its owner"; } } }
  if (!to) { const h = e.getDynamicProperty("thewilds:home"); if (h) { const hp = JSON.parse(h), hd = world.getDimension(hp.dim), s = safeNear(hd, hp, 8); if (s) { to = { ...s, dim: hd }; where = "at its home"; } } }
  if (!to) { const ls = e.getDynamicProperty("thewilds:safe"); if (ls) { const sp = JSON.parse(ls), sd = world.getDimension(sp.dim), s = safeNear(sd, sp, 4); if (s) { to = { ...s, dim: sd }; where = "at its last safe spot"; } } }
  if (!to) return "nowhere safe";
  e.teleport({ x: to.x, y: to.y, z: to.z }, to.dim ? { dimension: to.dim } : undefined);
  try { e.extinguishFire(); } catch { /* */ }
  compStats.rescues++; dbg(`${e.typeId} rescued from ${why} ${where}`);
  return `moved ${where}`;
}
// TW-63 (0.0.27): the first lethal hit marks the companion "going down" at once (an in-memory set, allowed inside a
// before-event); every further hit in the same tick or before the knock-out lands is cancelled too, so it is knocked
// out exactly once, never dies, drops nothing and gives no XP. A hazard rescue is still tried once per cause.
const goingDown = new Map();   // entity id -> tick
onDamage("final", "companion.knockout", (ev) => {                          // TW36-09: on the final number
  const e = ev.hurtEntity; if (!SPECIES.has(e?.typeId) || !isTame(e)) return;
  const cause = ev.damageSource?.cause, down = isDown(e), pending = goingDown.has(e.id);
  let hp; try { hp = e.getComponent("minecraft:health").currentValue; } catch { return; }
  if (!down && !pending && hp - ev.damage > 0) return;                         // ordinary damage: let it land
  ev.cancel = true;                                                              // lethal, going down or knocked out: no damage
  compStats.saved++;
  if (!down && !pending) {
    goingDown.set(e.id, system.currentTick);
    system.run(guard("companion.down", () => {
      try { if (e.isValid && !isDown(e)) knockOut(e); } finally { goingDown.delete(e.id); }
      if (e.isValid && HAZARD.has(cause)) rescue(e, cause);
    }));
  } else if (HAZARD.has(cause)) system.run(guard("companion.rescue", () => { if (e.isValid) rescue(e, cause); }));
});

// ---- registry
/** Writes this companion's record if something that matters changed. */
export function note(e) {
  if (!SPECIES.has(e.typeId) || !isTame(e)) return;
  const u = uidOf(e), old = STORE.get(u) ?? {}, l = e.location;
  const hp = Math.round(e.getComponent("minecraft:health")?.currentValue ?? 0);
  // TW34-21 (0.0.35): name and owner are written again (a comment had swallowed them in 0.0.34). The owner is only ever
  // the one saved on the creature itself (thewilds:owner, set at taming): never guessed from a name or who is nearby.
  const coat = SPECIES.get(e.typeId).coat ?? ((x) => x.getComponent("minecraft:mark_variant")?.value ?? 0);
  const rec = { sp: e.typeId, variant: coat(e), name: e.nameTag || undefined, owner: ownerOf(e),
    ownerName: e.getDynamicProperty("thewilds:owner_name"), hp, down: isDown(e), mode: e.getDynamicProperty("thewilds:mode") ?? "follow",
    home: e.getDynamicProperty("thewilds:home") ? JSON.parse(e.getDynamicProperty("thewilds:home")) : undefined,
    last: { dim: e.dimension.id, x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) }, id: e.id, recall: old.recall };
  const moved = !old.last || old.last.dim !== rec.last.dim || Math.hypot(old.last.x - rec.last.x, old.last.z - rec.last.z) > 8;
  if (!moved && old.hp === rec.hp && old.down === rec.down && old.mode === rec.mode && old.name === rec.name && old.owner === rec.owner && old.variant === rec.variant
    && old.ownerName === rec.ownerName && old.id === rec.id && JSON.stringify(old.home) === JSON.stringify(rec.home)) return;
  STORE.set(u, { ...rec, seen: Date.now() }); compStats.writes++;
}
export const companionsOf = (ownerId) => STORE.entries().filter(([, c]) => c.owner === ownerId && !c.gone);
// the moment a companion unloads (it walked out of range, or was carried off), its record gets that spot
world.beforeEvents.entityRemove.subscribe((ev) => {
  const e = ev.removedEntity; if (!SPECIES.has(e?.typeId)) return;
  let u, l, d; try { u = e.getDynamicProperty("thewilds:uid"); l = e.location; d = e.dimension.id; } catch { return; }
  if (!u) return;
  system.run(() => { const c = STORE.get(u); if (c) STORE.set(u, { ...c, last: { dim: d, x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) }, seen: Date.now() }); });
});
world.afterEvents.entityDie.subscribe(guard("companion.die", (e) => {                 // only possible by commands now
  let u; try { u = e.deadEntity.getDynamicProperty("thewilds:uid"); } catch { return; }
  if (!u) return; const c = STORE.get(u); if (c) STORE.set(u, { ...c, gone: Date.now() });
}));

// ---- recall (TW-61/TW-64/TW-71, 0.0.26)
//   One recall per companion at a time (lock), and not again within 3 s of the last one finishing.
//   The registry is never held across a wait: every write re-reads it and changes only this companion's recall field.
//   At most 2 temporary ticking areas at once (others wait in the record and happen when the creature loads);
//   the area is removed whatever happens (success, timeout, error).
//   The caller must be the owner, checked when the recall starts AND again right before the teleport.
const recalling = new Map();   // uid -> tick started
const lastRecall = new Map();  // uid -> tick finished
let areasInUse = 0;
const MAX_AREAS = 2;
const setRecall = (u, q) => { const c = STORE.get(u); if (!c) return; if (q) c.recall = q; else delete c.recall; STORE.set(u, c); };
// TW33-17 (0.0.34): a waiting recall remembers WHO called (the owner), not where they stood. When the companion loads,
// it goes to its owner's current safe spot, in the owner's current dimension; while the owner is offline it keeps waiting.
const queue = (u, caller) => { setRecall(u, { pid: caller?.id ?? STORE.get(u)?.owner, t: Date.now() }); compStats.queued++; };
// TW34-24 (0.0.35): `dest` undefined = "to the caller": their place and dimension are read again at the moment of the
// teleport (they may have walked on or gone through a portal while it loaded). A fixed `dest` (Guilds+) must still be
// next to the caller then, or the call fails with a clear message instead of sending the pet somewhere stale.
async function bringTo(u, dest, caller) {
  const c0 = STORE.get(u); if (!c0) return "unknown companion";
  if (caller && c0.owner !== caller.id) return "not yours";
  if (recalling.has(u)) return "already on its way";
  if (system.currentTick - (lastRecall.get(u) ?? -999) < 60) return "wait a moment before calling again";
  recalling.set(u, system.currentTick);
  const area = `wilds_recall_${u}`; let made = false;
  try {
    let e = c0.id ? entityById(c0.id) : undefined;
    if (!e?.isValid) {                                                           // unloaded: load its last spot for a moment
      if (areasInUse >= MAX_AREAS) { queue(u, caller); return "it's far away; it will come to you as soon as its area loads"; }
      const dim = world.getDimension(c0.last.dim), m = world.tickingAreaManager;
      const opts = { dimension: dim, from: { x: c0.last.x - 8, y: c0.last.y - 8, z: c0.last.z - 8 }, to: { x: c0.last.x + 8, y: c0.last.y + 8, z: c0.last.z + 8 } };
      try { if (!m.hasTickingArea(area) && m.hasCapacity(opts)) { areasInUse++; made = true; await m.createTickingArea(area, opts); } } catch (err) { dbg(`recall area: ${err}`); }
      for (let i = 0; i < 40 && !e?.isValid; i++) {
        await new Promise((res) => system.runTimeout(res, 10));
        const c = STORE.get(u); if (!c) return "unknown companion";
        e = (c.id ? entityById(c.id) : undefined) ?? dim.getEntities({ type: c.sp, location: c.last, maxDistance: 24 }).find((x) => x.getDynamicProperty("thewilds:uid") === u);
      }
    }
    if (!e?.isValid) { queue(u, caller); return "it couldn't be reached; it will come to you the next time its area loads"; }
    // final check right before acting (TW-71): still that owner's, caller still here
    const c = STORE.get(u); if (!c) return "unknown companion";
    if (caller && c.owner !== caller.id) return "not yours";
    if (ownerOf(e) !== c.owner) return "not yours";
    let to = dest;
    if (caller) {
      let ok = false; try { ok = caller.isValid !== false && !!caller.dimension; } catch { /* */ }
      if (!ok) { queue(u, caller); return "you left; it will come to you when you are back"; }
      const here = { x: caller.location.x, y: caller.location.y, z: caller.location.z, dim: caller.dimension, dimId: caller.dimension.id };
      if (!to) to = here;
      else if (to.dimId !== here.dimId || Math.hypot(to.x - here.x, to.y - here.y, to.z - here.z) > 8) return "you moved away from where you called it; call it again";
    }
    if (!to) return "nowhere to go";
    const s = safeNear(to.dim, to, 6, false); if (!s) return "there is no safe ground right next to you; step into the open and call again";
    e.teleport(s, { dimension: to.dim });
    // TW-83 (0.0.28): a recalled companion forgets its old Wander home and follows its owner. A knocked-out one stays
    // down where it lands (no heal, no movement) and will follow once it gets up.
    try {
      e.setDynamicProperty("thewilds:home", undefined); e.setDynamicProperty("thewilds:mode", "follow");
      if (!isDown(e)) e.triggerEvent(SPECIES.get(e.typeId).modeEvent("follow"));
    } catch { /* */ }
    setRecall(u, undefined);
    note(e); compStats.recalls++;
    return "recalled";
  } finally {
    if (made) { try { world.tickingAreaManager.removeTickingArea(area); } catch { /* */ } areasInUse--; }
    recalling.delete(u); lastRecall.set(u, system.currentTick);
  }
}
export const recallCompanion = (u, dest, caller) => bringTo(u, dest, caller);
// leftovers from a crash mid-recall: remove our own recall areas once at start (only names this addon makes)
world.afterEvents.worldLoad.subscribe(guard("recall.cleanup", () => system.runTimeout(() => {
  for (const u of STORE.ids()) { try { if (world.tickingAreaManager.hasTickingArea(`wilds_recall_${u}`)) world.tickingAreaManager.removeTickingArea(`wilds_recall_${u}`); } catch { /* */ } }
}, 20)));

// every 5 s: keep records fresh, carry out waiting recalls
system.runInterval(guard("companions", () => {
  for (const type of SPECIES.keys()) for (const d of ["overworld", "nether", "the_end"]) {
    let list; try { list = world.getDimension(d).getEntities({ type }); } catch { continue; }
    for (const e of list) {
      try {
        if (!isTame(e)) continue;
        note(e);
        if (!isDown(e) && e.isOnGround && !e.isInWater && safeAt(e.dimension, Math.floor(e.location.x), Math.floor(e.location.y), Math.floor(e.location.z)))   // last safe spot (void rescue)
          e.setDynamicProperty("thewilds:safe", JSON.stringify({ dim: e.dimension.id, x: Math.floor(e.location.x), y: Math.floor(e.location.y), z: Math.floor(e.location.z) }));
        const u = e.getDynamicProperty("thewilds:uid"), c = u && STORE.get(u), q = c?.recall;
        if (q) {
          const o = world.getAllPlayers().find((x) => x.id === (q.pid ?? c.owner));
          if (o && o.id === c.owner) bringTo(u, undefined, o)
            .then((r) => { if (r === "recalled") o.sendMessage(`§a${c.name ?? SPECIES.get(c.sp)?.name ?? "Your companion"} found its way back to you.`); }).catch(() => {});
        }
      } catch (err) { dbg(`companion ${e.id}: ${err}`); }                         // TW-54: one bad companion never stops the rest
    }
  }
}), 100);

// ---- Wander home (TW-32): the entity file keeps it roaming; if it is more than 12 blocks from its home (in the same
// dimension), small pushes walk it back. Pushes are physics, so walls and fences still stop it (no teleport).
export const HOME_RADIUS = 12;
system.runInterval(guard("companion.home", () => {
  for (const type of SPECIES.keys()) for (const d of ["overworld", "nether", "the_end"]) {
    let list; try { list = world.getDimension(d).getEntities({ type }); } catch { continue; }
    for (const e of list) {
      try {
        if (!isTame(e) || isDown(e) || e.getDynamicProperty("thewilds:mode") !== "wander") continue;
        const h = JSON.parse(e.getDynamicProperty("thewilds:home") ?? "null"); if (!h || h.dim !== e.dimension.id) continue;
        const dx = h.x + 0.5 - e.location.x, dz = h.z + 0.5 - e.location.z, dd = Math.hypot(dx, dz);
        if (dd <= HOME_RADIUS) continue;
        e.applyImpulse({ x: (dx / dd) * 0.12, y: 0, z: (dz / dd) * 0.12 });
        e.setRotation({ x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI });
      } catch (err) { dbg(`home ${e.id}: ${err}`); }
    }
  }
}), 5);

// TW-82 (0.0.28): owned creatures take ordinary vanilla name tags (minecraft:nameable; nothing intercepts a name tag).
// The registry picks up the new name at once instead of at the next 5 s refresh.
world.afterEvents.playerInteractWithEntity.subscribe(guard("companion.named", (e) => {
  if (e.itemStack?.typeId !== "minecraft:name_tag" && e.beforeItemStack?.typeId !== "minecraft:name_tag") return;
  const t = e.target; if (!SPECIES.has(t?.typeId)) return;
  system.runTimeout(() => { try { if (t.isValid) note(t); } catch { /* */ } }, 2);
}));

// ---- Companion Whistle (works with or without Guilds+)
const WHISTLE = "thewilds:companion_whistle";
const DIM_NAME = { "minecraft:overworld": "Overworld", "minecraft:nether": "Nether", "minecraft:the_end": "The End" };
const ago = (t) => { const m = Math.round((Date.now() - (t ?? Date.now())) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
// TW33-24 (0.0.34): "nearby" only when it is loaded, in your dimension and within 32 blocks; "loaded, N blocks away"
// or "in the Nether" when loaded elsewhere; otherwise when it was last seen.
const whereIs = (c, p) => {
  const e = c.id && entityById(c.id);
  if (!e?.isValid) return `out of reach, seen ${ago(c.seen)}`;
  if (p && e.dimension.id !== p.dimension.id) return `in the ${DIM_NAME[e.dimension.id] ?? e.dimension.id}`;
  const d = p ? Math.round(Math.hypot(e.location.x - p.location.x, e.location.z - p.location.z)) : 0;
  return d <= 32 ? "nearby" : `${d} blocks away`;
};
const COAT_NAME = { "thewilds:frost_lynx": ["Silver", "Snow White", "Copperwood"] };
const line = (c, p) => `${c.name ?? SPECIES.get(c.sp)?.name ?? c.sp}${COAT_NAME[c.sp] ? ` (${COAT_NAME[c.sp][c.variant] ?? COAT_NAME[c.sp][0]})` : ""}${c.gone ? " §4(gone)" : c.down ? " §c(knocked out)" : ""}§r\n§8` +
  (c.gone ? `lost ${ago(c.gone)}` : `${c.hp} health, ${c.mode}, ${DIM_NAME[c.last.dim] ?? c.last.dim} ${c.last.x} ${c.last.y} ${c.last.z}, ${whereIs(c, p)}${c.recall ? ", coming to you" : ""}`);
// TW-84 (0.0.29): the Whistle is the whole standalone companion manager: every owned companion with name, species,
// health, mode, last place and whether it is loaded. Tap one: Recall, or (only for a companion confirmed dead) Dismiss
// its record. Unloaded is never gone: nothing is deleted or replaced because a lookup failed. Owner only.
async function whistleMenu(p) {
  const list = STORE.entries().filter(([, c]) => c.owner === p.id);
  if (!list.length) return p.sendMessage("§7You have no companions yet. Tame a Frost Lynx with raw meat.");
  const f = new ActionFormData().title("Companions").body("Tap one to call it or see more. A knocked-out one keeps its health when called.");
  for (const [, c] of list) f.button(line(c, p));
  const res = await f.show(p);
  if (res.canceled || res.selection === undefined || !p.isValid) return;
  const [u] = list[res.selection], c = STORE.get(u);
  if (!c || c.owner !== p.id) return p.sendMessage("§eThat companion is no longer yours.");
  const g = new ActionFormData().title(c.name ?? SPECIES.get(c.sp)?.name ?? "Companion").body(line(c, p).replace("\n", "\n\n"));
  const acts = [];
  if (!c.gone) { g.button("§2Call it to me§r\n§8Safe ground next to you"); acts.push(async () => {
    p.sendMessage("§7Calling...");
    const msg = await bringTo(u, undefined, p);
    p.sendMessage(msg === "recalled" ? "§aIt's here!" : `§e${msg}`);
  }); }
  else { g.button("§cDismiss this record§r\n§8It is gone for good"); acts.push(async () => { const now = STORE.get(u); if (now?.gone && now.owner === p.id) { STORE.del(u); p.sendMessage("§7Record dismissed."); } }); }
  g.button("Back"); acts.push(async () => whistleMenu(p));
  const r2 = await g.show(p);
  if (r2.canceled || r2.selection === undefined || !p.isValid) return;
  await acts[r2.selection]();
}
world.afterEvents.itemUse.subscribe(guard("whistle", (e) => {
  if (e.itemStack?.typeId !== WHISTLE) return;
  try { e.source.playSound("note.flute", { volume: 0.8 }); } catch { /* */ }
  whistleMenu(e.source).catch((err) => console.warn(`[wilds] whistle: ${err}`));
}));

// ---- Guilds+ link (optional, by script events; see GUILDS_PATCH_PROPOSAL.md part 5)
//   wilds:companions <playerId>                       -> reply guilds:wilds_companions { player, list: [...] }
//   wilds:recall <playerId> <uid> <dimId> <x> <y> <z>  -> reply guilds:wilds_recall { player, uid, result }
// TW-70/TW-71 (0.0.26): only accepted from another pack's script (source "Server"), never from a player's or block's
// /scriptevent. The player id in the message is not trusted on its own: the player must be online, own the companion,
// and the destination must be within 6 blocks of that player in their dimension (so a recall can only ever bring a pet
// to its own owner). Anything else is refused and changes nothing.
const fromPack = (e) => String(e.sourceType) === "Server" && !e.sourceEntity && !e.sourceBlock;
system.afterEvents.scriptEventReceive.subscribe(guard("companion.api", (e) => {
  if (e.id !== "wilds:companions" && e.id !== "wilds:recall") return;
  if (!fromPack(e)) { dbg(`refused ${e.id} from ${e.sourceType}`); return; }
  if (e.id === "wilds:companions") {
    const pid = (e.message ?? "").trim(), p = world.getAllPlayers().find((x) => x.id === pid);
    if (!p) return system.sendScriptEvent("guilds:wilds_companions", JSON.stringify({ player: pid, list: [], result: "player not online" }));
    system.sendScriptEvent("guilds:wilds_companions", JSON.stringify({ player: pid, list: companionsOf(pid).map(([u, c]) => ({ uid: u, ...c })) }));
  } else {
    const [pid, u, dimId, x, y, z] = (e.message ?? "").trim().split(/\s+/);
    const reply = (result) => system.sendScriptEvent("guilds:wilds_recall", JSON.stringify({ player: pid, uid: u, result }));
    const p = world.getAllPlayers().find((q) => q.id === pid);
    const r = STORE.get(u);
    if (!p || !r || r.owner !== pid) return reply("not yours");
    if (p.dimension.id !== dimId || Math.hypot(p.location.x - +x, p.location.y - +y, p.location.z - +z) > 6) return reply("destination must be next to the owner");
    bringTo(u, { x: +x, y: +y, z: +z, dim: p.dimension, dimId }, p).then(reply).catch(() => reply("failed"));
  }
}), { namespaces: ["wilds"] });
world.afterEvents.worldLoad.subscribe(guard("companion.hello", () => system.runTimeout(() => {
  try { system.sendScriptEvent("guilds:wilds_hello", JSON.stringify({ version: VERSION, caps: ["companions.v1", "recall.v1"] })); } catch { /* */ }
}, 60)));
