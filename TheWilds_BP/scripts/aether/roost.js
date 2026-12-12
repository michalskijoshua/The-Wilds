// Aetherseed Roost (0.0.20, TW-19/TW-27, Director-approved design).
// A 1x1 block that gives one Original or Bloom Aetherseed a home. Tap the Roost (empty hand or anything but a cage):
//   - empty Roost: "Give a home to the nearest Aetherseed" (Original or Bloom, not already homed, within 8 blocks)
//   - homed Roost: "Let it go" (it keeps its form and simply wanders freely again)
// A homed Aetherseed wanders and pulses as before (radius 5, about 45 s) but stays within 2 blocks of its Roost: if it
// strays further it glides back (collision-safe, core/move.js), never snapping onto it. Breaking the Roost, caging the
// seed, or the seed dying ends the bond. Withered seeds can't be homed. Roosts must be at least 8 blocks apart.
// No cost, no guild needed, no limit on Roosts or caged seeds (population is managed by one seed per Roost + spacing).
//
// Records: world property thewilds:roosts = { "<dim>|x,y,z": { dim, x, y, z, seed: entity id | null } }; the seed carries
// thewilds:roost = that key. Both sides are checked against each other, so a seed can have one Roost and a Roost one seed.
// An unloaded seed is not "lost": its bond stays until it is seen to be gone (its death, the cage or a broken Roost).
import { give } from "../core/txn.js";
import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dbg } from "../core/util.js";
import { recordStore } from "../core/store.js";
import { glideToward } from "../core/move.js";

const ROOST = "thewilds:aetherseed_roost", SEED = "thewilds:aetherseed";
export const ROOST_RULES = { spacing: 8, home: 2, assignRange: 8 };
const keyOf = (dimId, l) => `${dimId}|${l.x},${l.y},${l.z}`;
const STORE = recordStore("roost");                     // TW-62: one record per Roost (core/store.js)
const reg = () => Object.fromEntries(STORE.entries());   // read-only view for scans
const homeOf = (r) => ({ x: r.x + 0.5, y: r.y + 1.6, z: r.z + 0.5 });
const formOf = (s) => s.getProperty("thewilds:form");
export const roostStats = { placed: 0, refused: 0, homed: 0, freed: 0, returns: 0 };

// placing: keep Roosts 8 blocks apart
world.afterEvents.playerPlaceBlock.subscribe(guard("roost.place", (e) => { if (e.block.typeId === ROOST) placeRoost(e.block, e.player); }));
/** A Roost block was placed: record it, or take it back (to the player) if it is too close to another. */
export function placeRoost(b, player) {
  const r = reg(), k = keyOf(b.dimension.id, b.location);
  // TW-66: horizontal spacing, no stacking. 0.0.37: a recorded Roost whose block is loaded and gone (an explosion just now)
  // no longer counts: its record is dropped here instead of waiting for the 10 s check. Unloaded records always count.
  const gone = (o) => { try { const ob = world.getDimension(o.dim).getBlock(o); return !!ob && ob.typeId !== ROOST; } catch { return false; } };
  const close = Object.entries(r).find(([ok, o]) => {
    if (o.dim !== b.dimension.id || Math.hypot(o.x - b.location.x, o.z - b.location.z) >= ROOST_RULES.spacing) return false;
    if (ok !== k && gone(o)) { freeRoost(ok, true); return false; }
    return true;
  })?.[1];
  if (close) {
    b.setType("minecraft:air");
    if (player) give(player, new ItemStack(ROOST, 1)); else b.dimension.spawnItem(new ItemStack(ROOST, 1), b.location);   // TW-65: never lost
    player?.sendMessage?.(`§eToo close to another Roost (at ${close.x} ${close.y} ${close.z}). Roosts need ${ROOST_RULES.spacing} blocks between them.`);
    roostStats.refused++; return "too close";
  }
  STORE.set(k, { dim: b.dimension.id, x: b.location.x, y: b.location.y, z: b.location.z, seed: null }); roostStats.placed++;
  return k;
}
/** Ends a Roost's bond (and the record if `remove`). */
export function freeRoost(k, remove = false) {
  const o = STORE.get(k); if (!o) return;
  if (o.seed) { const s = world.getEntity(o.seed); try { if (s?.isValid) s.setDynamicProperty("thewilds:roost", undefined); } catch { /* */ } roostStats.freed++; }
  if (remove) STORE.del(k); else { STORE.set(k, { ...o, seed: null }); setLook(k, 0); }
}
world.afterEvents.playerBreakBlock.subscribe(guard("roost.break", (e) => {
  if (e.brokenBlockPermutation?.type?.id !== ROOST) return;
  freeRoost(keyOf(e.block.dimension.id, e.block.location), true);
}));
/** A seed leaves its Roost (it died, was caged, or turned Withered). */
export function unhome(seed) {
  let k; try { k = seed.getDynamicProperty("thewilds:roost"); } catch { return; }
  if (!k) return;
  const o = STORE.get(k); if (o?.seed === seed.id) { STORE.set(k, { ...o, seed: null }); setLook(k, 0); roostStats.freed++; }
  try { seed.setDynamicProperty("thewilds:roost", undefined); } catch { /* */ }
}
world.afterEvents.entityDie.subscribe(guard("roost.die", (e) => unhome(e.deadEntity)), { entityTypes: [SEED] });

// ---- the Roost's look follows its occupant (TW-86, 0.0.29): state thewilds:occupant 0 empty, 1 Original, 2 Bloom
const FORM_NAME = ["Original", "Bloom", "Withered"];
export function setLook(k, occupant) {
  const o = STORE.get(k); if (!o) return;
  let b; try { b = world.getDimension(o.dim).getBlock(o); } catch { return; }
  if (b?.typeId !== ROOST) return;                                        // unloaded: put right when next seen
  try { if (b.permutation.getState("thewilds:occupant") !== occupant) b.setPermutation(b.permutation.withState("thewilds:occupant", occupant)); } catch { /* */ }
}
/** Seeds that may move into the Roost at k: Original or Bloom, no home, within 8 blocks; nearest first. */
export function candidates(k) {
  const o = STORE.get(k); if (!o) return [];
  return world.getDimension(o.dim).getEntities({ type: SEED, location: homeOf(o), maxDistance: ROOST_RULES.assignRange })
    .filter((x) => formOf(x) !== 2 && !x.getDynamicProperty("thewilds:roost"))
    .sort((a, b) => Math.hypot(a.location.x - o.x, a.location.z - o.z) - Math.hypot(b.location.x - o.x, b.location.z - o.z));
}
/** Homes this seed at the Roost at key k, re-checking everything now. Returns a message. */
export function assign(k, seedId) {
  const o = STORE.get(k); if (!o) return "§eThis Roost isn't recorded. Break it and place it again.";
  // TW-60: a stored occupant is "home" even when it is unloaded; only death, a cage, Withering or "Let it go" ends it
  if (o.seed) return world.getEntity(o.seed)?.isValid ? "§7This Roost already has an Aetherseed." : "§7This Roost's Aetherseed is away (too far to see). Let it go first to give the home to another.";
  const s = candidates(k).find((x) => x.id === seedId);
  if (!s) return "§eThat Aetherseed can't move in any more (it left, found another home, or withered).";
  STORE.set(k, { ...o, seed: s.id }); s.setDynamicProperty("thewilds:roost", k); roostStats.homed++;
  setLook(k, formOf(s) + 1);
  return `§aThe ${FORM_NAME[formOf(s)]} Aetherseed has a home now. It will stay close to this Roost.`;
}
export function assignNearest(k) {
  const c = candidates(k)[0];
  if (!c) { const o = STORE.get(k); if (o?.seed) return assign(k, ""); return "§eNo Original or Bloom Aetherseed without a home within 8 blocks. (A Withered one needs bone meal first.)"; }
  return assign(k, c.id);
}

world.beforeEvents.playerInteractWithBlock.subscribe((e) => {
  if (e.block.typeId !== ROOST || !e.isFirstEvent || e.itemStack?.typeId?.startsWith("thewilds:cage")) return;
  if (e.player.isSneaking && e.itemStack) return;                                  // sneak + item: normal block use
  e.cancel = true;
  const p = e.player, k = keyOf(e.block.dimension.id, e.block.location);
  system.run(guard("roost.menu", () => menu(p, k).catch(() => {})));
});
async function menu(p, k) {
  const o = STORE.get(k), homed = !!o?.seed, here = homed && world.getEntity(o.seed)?.isValid;   // TW-60: unloaded still counts
  const f = new ActionFormData().title("Aetherseed Roost")
    .body(!homed ? "Empty. Bring an Original or Bloom Aetherseed close, then give it a home." : here ? "An Aetherseed lives here. It helps the plants around it." : "An Aetherseed lives here, but it is too far away to see right now.");
  const acts = [];
  // TW33-09 (0.0.34): the menu remembers which seed it showed; "Let it go" only frees that seed, and an empty Roost's
  // choice only fills it if it is still empty (assign checks again).
  if (homed) { const shown = o.seed; f.button("§6Let it go§r\n§8It wanders freely again"); acts.push(() => {
    const now = STORE.get(k);
    if (now?.seed !== shown) return p.sendMessage("§eSomeone changed this Roost while you were looking. Tap it again to see who lives here now.");
    freeRoost(k); p.sendMessage("§7The Aetherseed is free to wander."); }); }
  else {                                                                  // TW-86: pick one by name, form and distance
    const list = candidates(k);
    if (!list.length) f.body("Empty. Bring an Original or Bloom Aetherseed within 8 blocks, then give it a home.\n§8(A Withered one needs bone meal first.)");
    for (const c of list.slice(0, 6)) {
      const d = Math.round(Math.hypot(c.location.x - o.x, c.location.z - o.z));
      f.button(`§2${c.nameTag || `${FORM_NAME[formOf(c)]} Aetherseed`}§r\n§8${FORM_NAME[formOf(c)]}, ${d} blocks away`);
      acts.push(() => { if (STORE.get(k)?.seed) return p.sendMessage("§eSomeone gave this Roost a seed while you were choosing. Tap it again to see."); p.sendMessage(assign(k, c.id)); });
    }
  }
  f.button("Close"); acts.push(() => {});
  const r = await f.show(p);
  if (r.canceled || r.selection === undefined) return;
  const o2 = STORE.get(k); if (!o2 || !p.isValid || p.dimension.id !== o2.dim || Math.hypot(p.location.x - o2.x, p.location.z - o2.z) > 10) return;   // re-checked
  acts[r.selection]();
}

// homed seeds stay within 2 blocks; records are kept honest
let beat = 0;
system.runInterval(guard("roost.home", () => {
  beat++;
  const r = reg();
  for (const [k, o] of Object.entries(r)) {
    if (!o.seed) continue;
    const s = world.getEntity(o.seed);
    if (!s?.isValid) continue;                                                    // unloaded: leave the bond alone
    try {
      if (s.getDynamicProperty("thewilds:roost") !== k || formOf(s) === 2) { freeRoost(k); if (formOf(s) === 2) s.setDynamicProperty("thewilds:roost", undefined); continue; }
      setLook(k, formOf(s) + 1);                                                 // Original <-> Bloom by bone meal: the look follows
      const h = homeOf(o), d = Math.hypot(s.location.x - h.x, s.location.y - h.y, s.location.z - h.z);
      if (d > ROOST_RULES.home) { glideToward(s, h, 0.35, ROOST_RULES.home - 0.5); roostStats.returns++; }
    } catch (err) { dbg(`roost ${k}: ${err}`); }
  }
  if (beat % 20 === 0) {                                                          // every 10 s: Roost blocks still there? seeds pointing at a real Roost?
    let changed = false;
    for (const [k, o] of Object.entries(r)) {
      let b; try { b = world.getDimension(o.dim).getBlock(o); } catch { continue; }
      if (b && b.typeId !== ROOST) { freeRoost(k, true); changed = true; }          // broken by something other than a player
      else if (b && !o.seed) setLook(k, 0);                                      // TW34-17: an empty Roost freed while unloaded looks empty again
    }
    if (changed) return;
    for (const d of ["overworld", "nether", "the_end"]) {
      let list; try { list = world.getDimension(d).getEntities({ type: SEED }); } catch { continue; }
      const now = reg();
      for (const s of list) { const k = s.getDynamicProperty("thewilds:roost"); if (k && now[k]?.seed !== s.id) s.setDynamicProperty("thewilds:roost", undefined); }
    }
  }
}), 10);
export const roostList = () => reg();
