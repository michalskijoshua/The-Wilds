// The Wilds: shared helpers. Every world key, event id and tag starts with "thewilds:" (Guilds+ uses guilds*: and ih_*).
import { world, system, EntityTypes } from "@minecraft/server";

export const NS = "wilds";
export const VERSION = "0.0.43";

/** Errors are always reported, but the same one at most once a minute (with a count), so a broken entity can't flood
 *  the log (TW-53/54). */
const errSeen = new Map();
export function report(label, err) {
  const k = `${label}: ${err}`, now = Date.now(), r = errSeen.get(k);
  if (r && now - r.t < 60000) { r.n++; return; }
  console.warn(`[wilds] ${k}${r?.n ? ` (and ${r.n} more times)` : ""}`);
  errSeen.set(k, { t: now, n: 0 });
  if (errSeen.size > 200) errSeen.clear();
}
/** Wrap a callback so one error never kills a loop or an event subscription. */
export const guard = (label, fn) => (...a) => {
  try { return fn(...a); } catch (err) { report(label, err); }
};
/** TW-54: runs fn for each item on its own, so one bad (invalid, unloaded) entity never stops the others. */
export function each(label, list, fn) {
  for (const x of list) { try { fn(x); } catch (err) { report(label, err); } }
}

export const jget = (key, dflt) => {
  try { const v = world.getDynamicProperty(key); return v === undefined ? dflt : JSON.parse(v); } catch { return dflt; }
};
export const jset = (key, val) => world.setDynamicProperty(key, val === undefined ? undefined : JSON.stringify(val));

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Guilds+ ids (0.0.43): Guilds+ 0.9.46 moved from guilds: / guilds_farming: to the one namespace guildsplus:. We accept
 *  both spellings so the pair works with either build. Only ever read, never edited. */
export const GUILDS_NS = ["guildsplus", "guilds"];
export const RANGED_GUARDS = GUILDS_NS.flatMap((n) => [`${n}:merc_archer`, `${n}:merc_crossbowman`]);
export const isGuardType = (id) => typeof id === "string" && GUILDS_NS.some((n) => id.startsWith(`${n}:merc_`));
/** "guildsplus:merc_archer" and "guilds:merc_archer" both give "merc_archer" (key for per-guard tables). */
export const guardKind = (id) => (isGuardType(id) ? id.slice(id.indexOf(":") + 1) : undefined);
/** The namespace this guard belongs to, for its own stop event ("guildsplus:stop" / "guilds:stop"). */
export const guardNs = (id) => id.slice(0, id.indexOf(":"));
/** The guard types that exist in this world (an unknown type id must never reach an entityTypes filter). */
export function liveGuardTypes() { return RANGED_GUARDS.filter((t) => { try { return !!EntityTypes.get(t); } catch { return false; } }); }

/** Runtime check: is Guilds+ loaded? Never imports or edits anything of theirs, only asks the engine. */
let guildsCache;
export function guildsPresent() {
  if (guildsCache === undefined) {
    try { guildsCache = RANGED_GUARDS.some((t) => !!EntityTypes.get(t)); } catch { return false; }   // too early: ask again later
  }
  return guildsCache;
}

/** Debug log (TW-53): off by default. "/scriptevent thewilds:log on" (operators) writes it to the content log; players with
 *  the thewilds:debug tag also see it in chat. Errors are not affected (see report). */
let logOn, logCheck = -1e9;
export const logging = () => { if (Date.now() - logCheck > 5000) { logCheck = Date.now(); try { logOn = !!world.getDynamicProperty("thewilds:log"); } catch { /* */ } } return logOn; };
export function setLogging(on) { world.setDynamicProperty("thewilds:log", on ? true : undefined); logCheck = -1e9; }
export function dbg(msg) {
  if (logging()) console.info(`[wilds] ${msg}`);
  for (const p of world.getAllPlayers()) if (p.hasTag("thewilds:debug")) p.sendMessage(`§7[wilds] ${msg}`);
}

/** Plays one of The Wilds' sounds (TheWilds_RP/sounds/sound_definitions.json) at a spot; never throws. */
export function sfx(dim, id, at, volume = 1) { try { dim.playSound(id, at, { volume, pitch: 0.92 + Math.random() * 0.16 }); } catch { /* */ } }

/** TW34-12/13 (0.0.35): one entity query per type per dimension, shared by every loop that runs within `maxAge` ticks
 *  of it (positions are live; callers still check isValid). Saves the same three-dimension scan being repeated. */
const qCache = new Map();   // type -> { tick, list }
export function entitiesOf(type, maxAge = 0) {
  const c = qCache.get(type), t = system.currentTick;
  if (c && t - c.tick <= maxAge) return c.list.filter((e) => e.isValid);
  const list = [];
  for (const d of ["overworld", "nether", "the_end"]) { try { list.push(...world.getDimension(d).getEntities({ type })); } catch { /* */ } }
  qCache.set(type, { tick: t, list });
  return list;
}
/** A stable spread of an entity id over 0..n-1 (the whole id, so ids of the same length don't all land together). */
export function slotOf(id, n) { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % n; }

/** world.getEntity that never throws (ids from records may be stale or not entity ids at all). */
export function entityById(id) { if (!id) return undefined; try { return world.getEntity(String(id)); } catch { return undefined; } }

export const OVERWORLD = () => world.getDimension("overworld");
export const now = () => Date.now();
export { world, system };

// TW-87 (0.0.28): vanilla world settings. Scripted natural spawns follow the doMobSpawning game rule (bred, released,
// caged and existing creatures are untouched); hostile summons stop in Peaceful.
export const naturalSpawning = () => { try { return world.gameRules.doMobSpawning !== false; } catch { return true; } };
export const peaceful = () => { try { return String(world.getDifficulty()) === "Peaceful"; } catch { return false; } };
