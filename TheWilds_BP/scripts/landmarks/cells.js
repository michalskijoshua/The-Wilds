// P0-5 Landmark placement and Oni persistence.
// The overworld is cut into fixed 1,500 x 1,500 cells. A hash of the cell coordinates (no world seed: scripts cannot read
// it) decides which landmark kinds the cell holds and an anchor point for each. The first time a player stands in the
// cell, its plan is written to world data (one small property per cell: thewilds:lm:<cx>,<cz>). A kind is placed the first
// time a player is in a fitting biome inside that cell: at the anchor if the anchor is loaded and fits, otherwise at a
// fitting spot near the player on the side toward the anchor. The record is written BEFORE the spawn, so a crash,
// a second player or a Realm restart can never place it twice. A felled landmark returns after 3 real days (Director
// 24 Nov 2026). Tuskbeasts are no longer landmarks: they are solitary, one per square (tusk/wild.js).
// TW33-31 (0.0.34): Stormmantle is withdrawn (Director, master §18.7): it is not planned, placed or reconciled, and the
// placeholder marker entity is gone. Old cell records may still name it: those entries are simply ignored.
import { world, system, guard, jget, jset, dbg, dist2d, naturalSpawning } from "../core/util.js";

export const CELL = 1500;
export const RETURN_FELLED = true, RETURN_MS = 3 * 24 * 3600 * 1000;   // default: felled wonders return after 3 real days
// Per species (TW-43/44/45, 0.0.22): footprint w x w and height h that must be free (and dry, solid ground under a
// ground creature), flying creatures appear `air` blocks above the ground, never closer than minPlayer blocks to any
// player, and their own return time and role. Numbers other than the 3-day default are Claude's proposals.
export const KINDS = [
  // chance = share of cells that hold this kind (proposal, except Oni: cherry groves only, approved)
  { key: "oni", name: "Oni Cairn", chance: 1.0, biomes: ["cherry_grove"], role: "solitary guardian (paces under its trees)", w: 5, h: 5, minPlayer: 40, returnMs: RETURN_MS },
  { key: "colossus", name: "Meadow Colossus", chance: 0.5, biomes: ["meadow", "plains", "sunflower_plains", "flower_forest"], role: "peaceful giant (wanders, curls up when hurt)", w: 11, h: 12, minPlayer: 48, returnMs: RETURN_MS },
  { key: "serpent", name: "Serpentwreath", chance: 0.15, biomes: ["jagged_peaks", "frozen_peaks", "stony_peaks", "snowy_slopes"], role: "rare high-altitude wonder (not a boss, not tameable)", w: 9, h: 6, flying: true, air: 24, minPlayer: 64, returnMs: RETURN_MS },
];
// TW-42: plans differ per world (the world seed, or a saved random salt if a seed can't be read) and stay the same in
// one world (a cell's plan is saved the first time it is seen, so older records are never re-planned).
let saltCache;
export function worldSalt() {
  if (saltCache !== undefined) return saltCache;
  let seed = ""; try { seed = String(world.seed ?? ""); } catch { /* */ }
  if (seed) { let h = 0x811c9dc5; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193); saltCache = h | 0; }
  else { saltCache = world.getDynamicProperty("thewilds:world_salt") ?? (Math.random() * 2 ** 31) | 0; world.setDynamicProperty("thewilds:world_salt", saltCache); }
  return saltCache;
}
// 0.0.31: Codex models (landmarks/beings.js)
const TYPE = { oni: "thewilds:oni_cairn", colossus: "thewilds:meadow_colossus", serpent: "thewilds:serpentwreath" };
const TYPES = [...new Set(Object.values(TYPE))];

/** Deterministic 0..1 from integers (32-bit mix). Same cell, same answer, on every device and every restart. */
export function hash01(a, b, salt) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const cellOf = (x, z) => ({ cx: Math.floor(x / CELL), cz: Math.floor(z / CELL) });
const recKey = (cx, cz) => `thewilds:lm:${cx},${cz}`;

export function plan(cx, cz) {
  const kinds = {}, w = worldSalt();
  KINDS.forEach((k, i) => {
    const present = hash01(cx, cz, (100 + i) ^ w) < k.chance;
    const ax = cx * CELL + 100 + Math.floor(hash01(cx, cz, (200 + i) ^ w) * (CELL - 200));
    const az = cz * CELL + 100 + Math.floor(hash01(cx, cz, (300 + i) ^ w) * (CELL - 200));
    kinds[k.key] = present ? { state: "pending", ax, az } : { state: "absent" };
  });
  return { v: 2, kinds };
}

function biomeAt(dim, loc) {
  try { const b = dim.getBiome(loc); return b?.id?.replace("minecraft:", ""); } catch { return undefined; }
}
function groundAt(dim, x, z) {
  try { const b = dim.getTopmostBlock({ x, z }); if (!b || b.isLiquid) return undefined; return b.location.y + 1; } catch { return undefined; }
}
function fits(dim, kind, x, z, y) { const id = biomeAt(dim, { x, y: y ?? 64, z }); return id !== undefined && kind.biomes.includes(id); }

// plants and thin cover a giant simply stands in (grass, flowers, petals, snow layers, saplings, bushes)
const PLANT = /^minecraft:(short_grass|tall_grass|fern|large_fern|pink_petals|wildflowers|leaf_litter|snow_layer|dead_bush|bush|firefly_bush|.*_flower|.*tulip|poppy|dandelion|blue_orchid|allium|azure_bluet|oxeye_daisy|cornflower|lily_of_the_valley|.*_sapling|sweet_berry_bush|vine)$/;
/** TW-43: room for this creature at (x, y, z) (y = where its feet go): loaded, free, dry, on solid ground unless flying. */
export function roomFor(dim, kind, x, y, z) {
  const r = Math.floor((kind.w ?? 1) / 2), h = kind.h ?? 2;
  try {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (!kind.flying) { const g = dim.getBlock({ x: x + dx, y: y - 1, z: z + dz }); if (!g || g.isAir || g.isLiquid || /lava|leaves/.test(g.typeId)) return false; }
      for (let dy = 0; dy < h; dy++) { const b = dim.getBlock({ x: x + dx, y: y + dy, z: z + dz }); if (!b || !(b.isAir || PLANT.test(b.typeId))) return false; }
    }
    return true;
  } catch { return false; }                                                       // not loaded
}
const farFromPlayers = (dim, kind, x, z) => world.getAllPlayers().every((q) => q.dimension.id !== dim.id || Math.hypot(q.location.x - x, q.location.z - z) >= (kind.minPlayer ?? 48));
function spotAt(dim, kind, x, z) {
  const g = groundAt(dim, x, z); if (g === undefined || !fits(dim, kind, x, z, g)) return undefined;
  const y = kind.flying ? g + (kind.air ?? 20) : g;
  return roomFor(dim, kind, x, y, z) ? { x, y, z } : undefined;
}
function chooseSpot(p, kind, entry, cx, cz) {
  const dim = p.dimension, px = Math.floor(p.location.x), pz = Math.floor(p.location.z), py = Math.floor(p.location.y);
  const min = kind.minPlayer ?? 48;
  if (dist2d({ x: entry.ax, z: entry.az }, p.location) < min + 24 && farFromPlayers(dim, kind, entry.ax, entry.az)) {   // anchor loaded and out of sight
    const s = spotAt(dim, kind, entry.ax, entry.az); if (s) return s;
  }
  if (!fits(dim, kind, px, pz, py)) return undefined;                               // player not in a fitting biome
  const d = Math.hypot(entry.ax - px, entry.az - pz) || 1;
  for (const r of [min + 8, min + 16, min, min + 24]) {                             // TW-44: never right beside a player
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, Math.PI]) {                // toward the anchor first, then around
      const a = Math.atan2(entry.az - pz, entry.ax - px) + turn, x = Math.floor(px + Math.cos(a) * r), z = Math.floor(pz + Math.sin(a) * r);
      const c = cellOf(x, z); if (c.cx !== cx || c.cz !== cz) continue;
      if (!farFromPlayers(dim, kind, x, z)) continue;
      const s = spotAt(dim, kind, x, z); if (s) return s;
    }
  }
  return undefined;
}

const busy = new Set();
function place(p, cx, cz, rec, kind, i) {
  const entry = rec.kinds[kind.key];
  const spot = chooseSpot(p, kind, entry, cx, cz); if (!spot) return;
  const key = `${cx},${cz}:${kind.key}`; if (busy.has(key)) return; busy.add(key);
  entry.state = "placed"; entry.x = spot.x; entry.y = spot.y; entry.z = spot.z; entry.t = Date.now();
  jset(recKey(cx, cz), rec);                                                          // record first, then spawn
  try {
    const m = p.dimension.spawnEntity(TYPE[kind.key], spot);
    m.setDynamicProperty("thewilds:lm_key", key);
    Object.assign(entry, { id: m.id, seen: Date.now(), miss: 0, dim: p.dimension.id, lx: spot.x, ly: spot.y, lz: spot.z });   // TW-69/TW33-32
    jset(recKey(cx, cz), rec);
    dbg(`placed ${kind.name} in cell ${cx},${cz} at ${spot.x} ${spot.y} ${spot.z}`);
  } catch (err) {
    entry.state = "pending"; jset(recKey(cx, cz), rec); dbg(`spawn failed, will retry: ${err}`);
  } finally { busy.delete(key); }
}

system.runInterval(guard("landmarks", () => { if (naturalSpawning()) for (const p of world.getAllPlayers()) visit(p); }), 100);

/** One check for one visitor (a player, or a stand-in {dimension, location} in server tests). */
export function visit(p) {
  {
    if (p.dimension.id !== "minecraft:overworld") return;
    const { cx, cz } = cellOf(p.location.x, p.location.z);
    let rec = jget(recKey(cx, cz), null);
    if (!rec) { rec = plan(cx, cz); jset(recKey(cx, cz), rec); dbg(`cell ${cx},${cz} planned: ${Object.entries(rec.kinds).filter(([, v]) => v.state === "pending").map(([k]) => k).join(", ") || "nothing"}`); }
    KINDS.forEach((k, i) => {
      const e = rec.kinds[k.key];
      if (!e) return;
      if (RETURN_FELLED && e.state === "felled" && Date.now() - (e.ft ?? 0) >= (k.returnMs ?? RETURN_MS)) e.state = "pending";   // TW-45: per species
      if (e.state === "pending") place(p, cx, cz, rec, k, i);
    });
  }
}

// TW-69 (0.0.27), TW33-32 (0.0.34): reservations are checked like the square spawner's (core/spawner.js):
//   placed with no id for 60 s (a crash between record and spawn) -> pending again;
//   placed with an id: confirmed while loaded (its last confirmed place is kept up to date: lx/ly/lz, and the moment it
//   unloads); a miss only counts when that last place, in the record's own dimension (the Overworld), is loaded AND
//   an Overworld player is within 48 blocks of it, and it is nowhere (also searched by its key within 96 blocks).
//   Each record is checked once per pass however many players stand in or near its cell, and misses must be at least
//   25 s apart: 3 of them -> felled (it returns after its normal return time). Unloaded is never "gone"; a player in the
//   Nether at matching coordinates proves nothing.
const MISS_GAP_MS = 25000;
function reconcileCell(p, done) {
  if (p.dimension.id !== "minecraft:overworld") return;
  const ow = world.getDimension("overworld");
  const { cx, cz } = cellOf(p.location.x, p.location.z), ck = recKey(cx, cz);
  if (done?.has(ck)) return; done?.add(ck);
  const rec = jget(ck, null); if (!rec) return;
  let changed = false; const now = Date.now();
  for (const k of KINDS) {
    const e = rec.kinds[k.key]; if (e?.state !== "placed") continue;
    if (!e.id) { if (now - (e.t ?? 0) > 60000) { e.state = "pending"; changed = true; } continue; }
    const m = world.getEntity(e.id);
    if (m?.isValid) {
      const l = m.location;
      if (e.miss || Math.hypot(l.x - (e.lx ?? e.x), l.z - (e.lz ?? e.z)) > 8 || now - (e.seen ?? 0) > 300000) { Object.assign(e, { miss: 0, mt: undefined, lx: l.x, ly: l.y, lz: l.z, seen: now }); changed = true; }
      continue;
    }
    const at = { x: e.lx ?? e.x, y: e.ly ?? e.y, z: e.lz ?? e.z }; let loaded = false; try { loaded = !!ow.getBlock(at); } catch { /* */ }
    const watched = world.getAllPlayers().some((q) => q.dimension.id === "minecraft:overworld" && dist2d(q.location, at) <= 48);
    if (!loaded || !watched) continue;
    const key = `${cx},${cz}:${k.key}`, found = ow.getEntities({ location: at, maxDistance: 96 }).filter((x) => TYPES.includes(x.typeId)).find((x) => x.getDynamicProperty("thewilds:lm_key") === key);
    if (found) { Object.assign(e, { id: found.id, miss: 0, mt: undefined, lx: found.location.x, ly: found.location.y, lz: found.location.z, seen: now }); changed = true; continue; }
    if (now - (e.mt ?? 0) < MISS_GAP_MS) continue;                                 // independent observations only
    e.miss = (e.miss ?? 0) + 1; e.mt = now; changed = true;
    if (e.miss >= 3) { e.state = "felled"; e.ft = now; e.lost = true; delete e.id; dbg(`${k.key} in cell ${cx},${cz} lost (3 checks): returns later`); }
  }
  if (changed) jset(ck, rec);
}
system.runInterval(guard("lm.reconcile", () => { const done = new Set(); for (const p of world.getAllPlayers()) reconcileCell(p, done); }), 600);
// the moment a landmark creature unloads, its record gets that exact spot (TW33-32)
world.beforeEvents.entityRemove.subscribe((ev) => {
  const e = ev.removedEntity; if (!TYPES.includes(e?.typeId)) return;
  let key, l, id; try { key = e.getDynamicProperty("thewilds:lm_key"); l = { ...e.location }; id = e.id; } catch { return; }
  if (!key) return;
  system.run(guard("lm.unload", () => {
    const [cell, kind] = key.split(":"), [cx, cz] = cell.split(",").map(Number), rec = jget(recKey(cx, cz), null), en = rec?.kinds?.[kind];
    if (en?.state !== "placed" || en.id !== id) return;
    Object.assign(en, { lx: l.x, ly: l.y, lz: l.z, seen: Date.now() }); jset(recKey(cx, cz), rec);
  }));
});
export const landmarkReconcile = (p) => reconcileCell(p, new Set());

world.afterEvents.entityDie.subscribe(guard("lm.die", (e) => {
  const key = e.deadEntity.getDynamicProperty("thewilds:lm_key"); if (!key) return;
  const [cell, kind] = key.split(":"); const [cx, cz] = cell.split(",").map(Number);
  const rec = jget(recKey(cx, cz), null), en = rec?.kinds?.[kind]; if (!en) return;
  if (en.state !== "placed" || (en.id && en.id !== e.deadEntity.id)) return;           // TW33-32: only the record's own creature
  rec.kinds[kind].state = "felled"; rec.kinds[kind].ft = Date.now(); jset(recKey(cx, cz), rec);
  dbg(`${kind} in cell ${cell} felled; it will ${RETURN_FELLED ? "return in 3 days" : "not return"}`);
}), { entityTypes: TYPES });

export function landmarkInfo(player) {
  const { cx, cz } = cellOf(player.location.x, player.location.z);
  const rec = jget(recKey(cx, cz), null), biome = biomeAt(player.dimension, player.location);
  const lines = [`§bCell ${cx},${cz} (x ${cx * CELL}..${cx * CELL + CELL - 1}, z ${cz * CELL}..${cz * CELL + CELL - 1}). Biome here: ${biome ?? "§cunreadable§b"}`];
  if (!rec) lines.push("No record yet (walk a moment).");
  else for (const k of KINDS) {
    const e = rec.kinds[k.key]; if (!e) continue;
    lines.push(`${k.name}: ${e.state}${e.state === "placed" || e.state === "felled" ? ` at ${e.x} ${e.y} ${e.z}` : e.state === "pending" ? ` (anchor ${e.ax} ${e.az})` : ""}`);
  }
  player.sendMessage(lines.join("\n"));
}

/** Count markers per kind among loaded entities and the records, to spot duplicates. */
export function landmarkAudit(player) {
  const seen = {};
  for (const m of player.dimension.getEntities().filter((x) => TYPES.includes(x.typeId))) { const k = m.getDynamicProperty("thewilds:lm_key"); seen[k] = (seen[k] ?? 0) + 1; }
  const dups = Object.entries(seen).filter(([, n]) => n > 1);
  const cells = world.getDynamicPropertyIds().filter((id) => id.startsWith("thewilds:lm:")).length;
  player.sendMessage(`§bRecorded cells: ${cells}. Loaded markers: ${Object.keys(seen).length}. Duplicates: ${dups.length ? dups.map(([k, n]) => `${k} x${n}`).join(", ") : "none"}.`);
}

/** Test hook: why each candidate spot around a visitor is (not) usable. */
export function explainSpots(p, key) {
  const kind = KINDS.find((k) => k.key === key), dim = p.dimension, px = Math.floor(p.location.x), pz = Math.floor(p.location.z);
  const { cx, cz } = cellOf(px, pz), rec = jget(recKey(cx, cz), null), entry = rec?.kinds?.[key]; if (!entry) return "no plan";
  const out = [], min = kind.minPlayer ?? 48;
  for (const r of [min + 8, min + 16, min, min + 24]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, Math.PI]) {
    const a = Math.atan2(entry.az - pz, entry.ax - px) + turn, x = Math.floor(px + Math.cos(a) * r), z = Math.floor(pz + Math.sin(a) * r);
    const g = groundAt(dim, x, z), b = g === undefined ? "?" : biomeAt(dim, { x, y: g, z });
    out.push(`${x},${z}: ground ${g ?? "none"} ${b} room ${g === undefined ? "-" : roomFor(dim, kind, x, kind.flying ? g + (kind.air ?? 20) : g, z)}`);
  }
  return out.join(" | ");
}
