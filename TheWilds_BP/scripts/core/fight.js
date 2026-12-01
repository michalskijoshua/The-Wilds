// A shared, bounded fight controller for The Wilds' creatures (0.0.34, Phase II Part II sections 2, 4, 5).
// Native wandering stays in the entity files; a fight is run here so every creature follows the same rules:
//   - Neutral creatures only answer the one who actually hurt them (a player or a hostile mob; never a tamed animal,
//     a Guilds+ guard or another of The Wilds' creatures). Hostile ones pick the nearest player they can see in their
//     territory (never in Peaceful, never Creative/Spectator).
//   - First a visible warning (its clip) before the first strike; each attack has a tell, lands once per target at its
//     impact time only if the target is still in reach and in sight, then a cooldown; at least 1 s between attacks.
//   - It gives up beyond its leash distance, or after a while without a valid target (default 16 blocks / 12 s).
//   - Movement while fighting is small physics pushes (walls still stop it); flyers switch to their air group.
// Nothing here breaks blocks, summons, or hurts bystanders.
import { world, system, EntityDamageCause } from "@minecraft/server";
import { guard, dist, peaceful } from "./util.js";
import { WILD } from "../wildlife_data.js";

export const fightStats = { engaged: 0, warned: 0, attacks: 0, hits: 0, misses: 0, gaveUp: 0 };
const FIGHTERS = new Map();      // typeId -> cfg
const state = new Map();         // entity id -> { t (target id), warned, busy, cd: {}, last, n }
export const fighting = (e) => state.has(e.id);

/** cfg: { sp (wildlife_data key), hostile?, acquire (blocks), leash = 16, forgetMs = 12000, warn: { clip, ticks },
 *  push = 0.12 (per 2 ticks), fly?: (e, t, s) => bool, attacks: [{ name, clip, reach, hit (ticks), recover (ticks),
 *  cd (ticks), dmg, knock?: [h, v], area?: radius, when?: (e, t, s) => bool, air? }], maxAttacks?, valid?: (e, p) => bool,
 *  onStart?, onEnd? } */
export function registerFighter(type, cfg) { FIGHTERS.set(type, { leash: 16, forgetMs: 12000, push: 0.12, ...cfg }); }

const spOf = (e) => FIGHTERS.get(e.typeId)?.sp;
/** The full animation id of one of a species' clips for this entity's look. */
export function clipId(e, sp, clip) {
  const w = WILD[sp]; if (!w) return `animation.wilds_${sp}.${clip}`;            // landmark creatures: plain clip names
  let v = 0; try { v = e.getComponent("minecraft:variant")?.value ?? 0; } catch { /* */ }
  const bb = w.clips[clip]; if (!bb) return undefined;
  return `animation.wilds_${sp}.${w.sets[v] ?? w.sets[0]}.${bb}`;
}
export function play(e, sp, clip, blend = 0.2) { const id = clipId(e, sp, clip); if (!id) return false; try { e.playAnimation(id, { blendOutTime: blend }); return true; } catch { return false; } }

const survival = (p) => { try { const m = String(p.getGameMode()).toLowerCase(); return m !== "creative" && m !== "spectator"; } catch { return false; } };
const isGuard = (x) => x.typeId.startsWith("guilds:merc_");
const tamed = (x) => { try { return !!x.getComponent("minecraft:is_tamed"); } catch { return false; } };
/** May this creature fight this entity at all? Players in survival/adventure, or hostile vanilla-style mobs. */
export function fair(e, t) {
  if (!t?.isValid || t.id === e.id) return false;
  if (t.typeId === "minecraft:player") return survival(t);
  if (isGuard(t) || tamed(t) || t.typeId.startsWith("wilds:")) return false;
  try { return t.matches({ families: ["monster"] }); } catch { return false; }
}
function sees(e, t) {
  try {
    const from = { x: e.location.x, y: e.location.y + 0.8, z: e.location.z }, to = { x: t.location.x, y: t.location.y + 1, z: t.location.z };
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, len = Math.hypot(d.x, d.y, d.z); if (len < 0.5) return true;
    const hit = e.dimension.getBlockFromRay(from, { x: d.x / len, y: d.y / len, z: d.z / len }, { maxDistance: len, includeLiquidBlocks: false, includePassableBlocks: false });
    return !hit;
  } catch { return true; }
}
export const face = (e, t) => { try { const dx = t.location.x - e.location.x, dz = t.location.z - e.location.z; e.setRotation({ x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI }); } catch { /* */ } };
export function push(e, to, k, vertical = false) {
  const dx = to.x - e.location.x, dy = vertical ? to.y - e.location.y : 0, dz = to.z - e.location.z, n = Math.hypot(dx, dy, dz) || 1;
  try { e.applyImpulse({ x: (dx / n) * k, y: vertical ? (dy / n) * k : 0, z: (dz / n) * k }); } catch { /* */ }
}

/** Start (or refresh) a fight against t. Returns false if not allowed. */
export function engage(e, t) {
  const cfg = FIGHTERS.get(e.typeId); if (!cfg || !fair(e, t) || (cfg.allow && !cfg.allow(e, t))) return false;
  const s = state.get(e.id);
  if (s) { if (s.t === t.id) s.last = Date.now(); return true; }               // already busy with someone: keep that one
  state.set(e.id, { t: t.id, warned: false, busy: 0, cd: {}, last: Date.now(), n: 0 });
  fightStats.engaged++; cfg.onStart?.(e, t);
  return true;
}
export function disengage(e, why = "") {
  const cfg = FIGHTERS.get(e.typeId); if (!state.delete(e.id)) return;
  if (why) fightStats.gaveUp++;
  try { if (e.isValid) cfg?.onEnd?.(e); } catch { /* */ }
}
world.afterEvents.entityRemove.subscribe((ev) => state.delete(ev.removedEntityId));

// neutral: answer the one who hurt it (projectiles count by their shooter)
world.afterEvents.entityHurt.subscribe(guard("fight.hurt", (ev) => {
  const e = ev.hurtEntity; const cfg = FIGHTERS.get(e?.typeId); if (!cfg || cfg.retaliate === false) return;
  const a = ev.damageSource?.damagingEntity; if (!a) return;
  cfg.onHurt?.(e, a);
  engage(e, a);
}));

// hostile: look for a target near players every second
system.runInterval(guard("fight.look", () => {
  if (peaceful()) return;
  const hostiles = [...FIGHTERS].filter(([, c]) => c.hostile);
  if (!hostiles.length) return;
  for (const p of world.getAllPlayers()) {
    if (!survival(p)) continue;
    for (const [type, cfg] of hostiles) {
      let list; try { list = p.dimension.getEntities({ type, location: p.location, maxDistance: cfg.acquire ?? 16 }); } catch { continue; }
      for (const e of list) if (!state.has(e.id) && (cfg.valid?.(e, p) ?? true) && sees(e, p)) engage(e, p);
    }
  }
}), 20);

system.runInterval(guard("fight.tick", () => {
  const tick = system.currentTick, now = Date.now();
  for (const [id, s] of state) {
    const e = world.getEntity(id); if (!e?.isValid) { state.delete(id); continue; }
    const cfg = FIGHTERS.get(e.typeId), t = world.getEntity(s.t);
    let ok = false; try { ok = !!t?.isValid && t.dimension.id === e.dimension.id && fair(e, t) && (!cfg.allow || cfg.allow(e, t)) && dist(e.location, t.location) <= cfg.leash && !(cfg.hostile && peaceful()); } catch { /* */ }
    if (!ok || now - s.last > cfg.forgetMs || (cfg.maxAttacks && s.n >= cfg.maxAttacks && tick >= s.busy)) { disengage(e, "gave up"); continue; }
    if (tick < s.busy) continue;
    face(e, t);
    if (!s.warned && cfg.warn) {
      s.warned = true; s.busy = tick + cfg.warn.ticks; fightStats.warned++;
      play(e, cfg.sp, cfg.warn.clip); cfg.onWarn?.(e, t); continue;
    }
    const d = dist(e.location, t.location);
    const a = cfg.attacks.find((x) => d <= x.reach && tick >= (s.cd[x.name] ?? 0) && tick >= (s.cd.any ?? 0) && (x.when?.(e, t, s) ?? true));
    if (a) {
      s.busy = tick + Math.max(20, a.recover ?? a.hit + 10); s.cd[a.name] = tick + a.cd; s.cd.any = tick + 20; s.n++;
      fightStats.attacks++; play(e, cfg.sp, a.clip); a.start?.(e, t, s);
      system.runTimeout(guard("fight.hit", () => impact(e, t, a, cfg, s)), a.hit);
      continue;
    }
    const air = cfg.fly?.(e, t, s);
    if (cfg.move) cfg.move(e, t, s, air);
    else if (d > 1.5) push(e, air ? { x: t.location.x, y: t.location.y + 2, z: t.location.z } : t.location, air ? cfg.push * 0.8 : cfg.push, air);
  }
}), 2);

function impact(e, t, a, cfg, s) {
  if (!e?.isValid || !state.has(e.id)) return;
  const targets = a.area ? e.dimension.getEntities({ location: e.location, maxDistance: a.area }).filter((x) => (cfg.areaValid ? cfg.areaValid(e, x) : x.id === t?.id) && fair(e, x)) : [t];
  let hit = 0;
  for (const x of targets) {
    if (!x?.isValid || x.dimension.id !== e.dimension.id || dist(e.location, x.location) > (a.area ?? a.reach + 1) || !sees(e, x)) continue;
    if (a.dmg <= 0) continue;
    try { x.applyDamage(a.dmg, { cause: EntityDamageCause.entityAttack, damagingEntity: e }); hit++; } catch { /* */ }
    if (a.knock) {
      const dx = x.location.x - e.location.x, dz = x.location.z - e.location.z, n = Math.hypot(dx, dz) || 1;
      try { x.applyKnockback({ x: (dx / n) * a.knock[0], z: (dz / n) * a.knock[0] }, a.knock[1]); } catch { /* */ }
    }
  }
  if (hit) { fightStats.hits += hit; s.last = Date.now(); } else fightStats.misses++;
  a.after?.(e, t, s, hit);
}
/** Test hook: the fight state of an entity. */
export const fightInfo = (e) => JSON.stringify(state.get(e.id) ?? null);
