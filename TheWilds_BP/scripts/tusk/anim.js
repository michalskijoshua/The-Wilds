// Tuskbeast animations and the behaviours behind them (TW-88, 0.0.30, Director 26 Nov 2026). Codex's existing clips on
// all six models (savanna/badlands/tundra, plain/howdah); the script picks the clip for the beast's kind and howdah.
//   Grazing: eat_grass now and then while it stands idle (no block is eaten). Never while moving, ridden, wounded,
//            kneeling, charging or just hurt.
//   Shake:   a wild one shakes once when its health first drops to half or less; again only after it heals above.
//   Trumpet: now and then (long cooldown), and when it starts a charge.
//   Kneel:   kneels when its menu opens, holds while any menu on it is open, rises when the last one closes (cancel,
//            timeout or a player leaving included). It can't walk while kneeling. Not while moving or in a fight.
//   Charge:  a WILD Tuskbeast hurt by a player charges that player only: wind-up, charge, ram. One hit per charge.
//   Stomp:   the driver presses jump (space / mobile jump button / controller A) -> it rears and stomps; on impact
//            monsters within 4 blocks in front take damage and knockback, once. Never its riders, players, guards or
//            tamed animals. 5 s cooldown.
// Numbers are first-pass tuning (Director: not locked).
import { world, system, EntityDamageCause } from "@minecraft/server";
import { guard, dbg, dist, sfx, isGuardType } from "../core/util.js";
import { sees } from "../core/fight.js";

const TB = "thewilds:tuskbeast";
const KINDS = ["savanna", "badlands", "tundra"];
export const TUNE = { grazeChance: 0.3, trumpetCooldownMs: 90000, ramDamage: 6, ramKnock: 1.2, chargeCooldownMs: 8000,
  stompDamage: 8, stompKnock: 1.6, stompLift: 0.45, stompRadius: 4, stompCooldownMs: 5000 };
export const animStats = { grazes: 0, shakes: 0, trumpets: 0, kneels: 0, charges: 0, rams: 0, stomps: 0, stompHits: 0 };

const clipFor = (b, clip) => {
  let kind = 0, howdah = false;
  try { kind = b.getComponent("minecraft:mark_variant")?.value ?? 0; howdah = b.getComponent("minecraft:variant")?.value === 1; } catch { /* */ }
  return `animation.${KINDS[kind] ?? "savanna"}_tuskbeast${howdah ? "_armored" : ""}.${clip}`;
};
export function play(b, clip, opts = {}) { try { b.playAnimation(clipFor(b, clip), { blendOutTime: 0.25, ...opts }); return true; } catch { return false; } }

const state = new Map();   // beast id -> { busyUntil, lastHurt, shaken, lastTrumpet, charging, lastCharge, lastStomp, onGround, kneelers:Set, kneelLoop }
const st = (b) => { let s = state.get(b.id); if (!s) { s = { busyUntil: 0, lastHurt: 0, shaken: false, lastTrumpet: 0, lastCharge: 0, lastStomp: 0, onGround: true, kneelers: new Set() }; state.set(b.id, s); } return s; };
const isTame = (b) => { try { return !!b.getComponent("minecraft:is_tamed"); } catch { return false; } };
const wounded = (b) => { try { return !!b.getProperty("thewilds:wounded"); } catch { return false; } };
const riders = (b) => { try { return b.getComponent("minecraft:rideable")?.getRiders() ?? []; } catch { return []; } };
const speed = (b) => { try { const v = b.getVelocity(); return Math.hypot(v.x, v.z); } catch { return 0; } };
const healthFrac = (b) => { try { const h = b.getComponent("minecraft:health"); return h.currentValue / h.effectiveMax; } catch { return 1; } };

function trumpet(b) {
  const s = st(b); s.lastTrumpet = Date.now();
  play(b, "trumpet"); sfx(b.dimension, "mob.ravager.roar", b.location, 0.8); animStats.trumpets++;
}

// ---- grazing, shake, ambient trumpet (every 5 s)
system.runInterval(guard("tusk.anim", () => {
  const now = Date.now();
  for (const d of ["overworld", "nether", "the_end"]) {
    let list; try { list = world.getDimension(d).getEntities({ type: TB }); } catch { continue; }
    for (const b of list) {
      if (!b.isValid) continue;
      unstick(b);
      const s = st(b);
      // shake: wild, crossing half health (reset once healed above half)
      if (!isTame(b)) {
        const f = healthFrac(b);
        if (f > 0.5) s.shaken = false;
        else if (!s.shaken && f > 0) { s.shaken = true; if (!s.charging) { play(b, "shake"); s.busyUntil = now + 2500; animStats.shakes++; } }
      }
      if (now < s.busyUntil || s.charging || s.kneelers.size) continue;
      const idle = speed(b) < 0.03 && !riders(b).length && !wounded(b) && now - s.lastHurt > 10000;
      if (idle && Math.random() < TUNE.grazeChance) { play(b, "eat_grass"); s.busyUntil = now + 5200; animStats.grazes++; continue; }
      if (now - s.lastTrumpet > TUNE.trumpetCooldownMs && Math.random() < 0.08) { trumpet(b); s.busyUntil = now + 1600; }
    }
  }
  for (const [id, s] of state) if (!world.getEntity(id)) {                 // forget beasts that are gone or unloaded
    if (s.kneelLoop !== undefined) system.clearRun(s.kneelLoop);          // TW33-18: and their kneel loops
    state.delete(id);
  }
}), 100);

// ---- kneel while a menu is open (reference-counted by player)
export function kneelOpen(b, p) {
  if (!b.isValid) return false;
  const s = st(b);
  if (s.charging || speed(b) > 0.15 || Date.now() - s.lastHurt < 3000) return false;   // unsafe: the menu still opens
  const first = s.kneelers.size === 0; s.kneelers.add(p.id);
  if (first) {
    try { b.triggerEvent("thewilds:kneel_on"); b.setDynamicProperty("thewilds:kneeling", true); } catch { /* */ }
    play(b, "kneel"); animStats.kneels++;
    s.kneelLoop = system.runInterval(() => {
      if (!b.isValid || !s.kneelers.size) { system.clearRun(s.kneelLoop); s.kneelLoop = undefined; return; }   // TW33-18: never left running
      play(b, "kneel_hold");
    }, 58);
    system.runTimeout(() => { if (b.isValid && s.kneelers.size) play(b, "kneel_hold"); }, 24);
    system.runTimeout(() => { if (s.kneelers.has(p.id)) kneelClose(b, p); }, 20 * 60);   // safety: never kneels forever
  }
  return true;
}
export function kneelClose(b, p) {
  const s = state.get(b.id); if (!s || !s.kneelers.delete(p.id) || s.kneelers.size) return;
  if (s.kneelLoop !== undefined) { system.clearRun(s.kneelLoop); s.kneelLoop = undefined; }
  if (!b.isValid) return;
  play(b, "kneel_rise"); s.busyUntil = Date.now() + 1300;
  try { b.triggerEvent("thewilds:kneel_off"); b.setDynamicProperty("thewilds:kneeling", undefined); } catch { /* */ }
}
// TW33-18 (0.0.34): the kneel lives in the saved entity (movement 0), the menus that hold it only in memory. A beast
// that loads (or is found by the 5 s loop) kneeling with no open menu on it stands up again.
function unstick(b) {
  try {
    if (!b.isValid || !b.getDynamicProperty("thewilds:kneeling")) return;
    const s = state.get(b.id); if (s?.kneelers.size) return;
    if (s?.kneelLoop !== undefined) { system.clearRun(s.kneelLoop); s.kneelLoop = undefined; }
    b.triggerEvent("thewilds:kneel_off"); b.setDynamicProperty("thewilds:kneeling", undefined); animStats.unstuck = (animStats.unstuck ?? 0) + 1;
  } catch { /* */ }
}
world.afterEvents.entityLoad.subscribe(guard("tusk.unstick", (e) => { if (e.entity?.typeId === TB) system.runTimeout(() => unstick(e.entity), 20); }));
world.afterEvents.entitySpawn.subscribe(guard("tusk.unstick2", (e) => { if (e.entity?.typeId === TB) system.runTimeout(() => unstick(e.entity), 20); }));
world.afterEvents.playerLeave.subscribe((e) => {                         // a player who leaves mid-menu releases the kneel
  for (const [id, s] of state) if (s.kneelers.has(e.playerId)) { const b = world.getEntity(id); if (b) kneelClose(b, { id: e.playerId }); else s.kneelers.delete(e.playerId); }
});

// ---- wild retaliation: charge the player who hurt it
world.afterEvents.entityHurt.subscribe(guard("tusk.charge", (e) => {
  const b = e.hurtEntity; if (b?.typeId !== TB || !b.isValid) return;
  const s = st(b); s.lastHurt = Date.now();
  if (isTame(b) || riders(b).length || s.charging) return;
  let a = e.damageSource?.damagingEntity; if (a?.typeId !== "minecraft:player") return;
  if (Date.now() - s.lastCharge < TUNE.chargeCooldownMs) return;
  charge(b, a);
}), { entityTypes: [TB] });

function face(b, t) { try { const dx = t.location.x - b.location.x, dz = t.location.z - b.location.z; b.setRotation({ x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI }); } catch { /* */ } }
function charge(b, target) {
  const s = st(b); s.charging = true; s.lastCharge = Date.now(); animStats.charges++;
  face(b, target); play(b, "charge_start"); trumpet(b);
  let ticks = 0, hit = false;
  const end = (clip) => { system.clearRun(run); s.charging = false; if (b.isValid && clip) play(b, clip); };
  const run = system.runInterval(() => {
    ticks++;
    if (!b.isValid || !target.isValid || target.dimension.id !== b.dimension.id) return end("charge_stop");
    if (ticks < 26) { face(b, target); return; }                         // wind-up (charge_start, 1.3 s)
    if (ticks === 26) play(b, "charge");
    const d = dist(b.location, target.location);
    if (!hit && d < 3.2) {                                                // contact: the ram, one hit
      hit = true; play(b, "ram"); animStats.rams++;
      system.runTimeout(() => {                                           // TW34-30: still wild, same dimension, close, nothing solid between
        if (!b.isValid || !target.isValid || isTame(b) || target.dimension.id !== b.dimension.id || dist(b.location, target.location) > 4 || !sees(b, target)) return;
        let landed = false; try { landed = target.applyDamage(TUNE.ramDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: b }) !== false; } catch { /* */ }
        if (!landed) return;
        const dx = target.location.x - b.location.x, dz = target.location.z - b.location.z, n = Math.hypot(dx, dz) || 1;
        try { target.applyKnockback({ x: (dx / n) * TUNE.ramKnock, z: (dz / n) * TUNE.ramKnock }, 0.4); } catch { /* */ }
        sfx(b.dimension, "mob.ravager.bite", b.location);
      }, 12);                                                             // impact at 0.6 s into ram
      system.runTimeout(() => end(null), 30);
      return;
    }
    if (hit) return;
    if (ticks > 26 + 50 || d > 24) return end("charge_stop");            // gave up
    face(b, target);
    const dx = target.location.x - b.location.x, dz = target.location.z - b.location.z, n = Math.hypot(dx, dz) || 1;
    try { b.applyImpulse({ x: (dx / n) * 0.09, y: 0, z: (dz / n) * 0.09 }); } catch { /* */ }
  }, 1);
}

// ---- the driver's stomp: jump while driving
const isGuard = (e) => isGuardType(e.typeId);
system.runInterval(guard("tusk.stomp", () => {
  const now = Date.now();
  for (const d of ["overworld", "nether", "the_end"]) {
    let list; try { list = world.getDimension(d).getEntities({ type: TB }); } catch { continue; }
    for (const b of list) {
      const rs = riders(b), driver = rs[0];
      const s = st(b), was = s.onGround; let on = true; try { on = b.isOnGround; } catch { /* */ }
      s.onGround = on;
      if (driver?.typeId !== "minecraft:player" || !isTame(b)) continue;
      let vy = 0; try { vy = b.getVelocity().y; } catch { /* */ }
      if (!(was && !on && vy > 0.12)) continue;                           // the jump input just lifted it
      if (now - s.lastStomp < TUNE.stompCooldownMs || wounded(b)) continue;
      s.lastStomp = now; animStats.stomps++;
      play(b, "rear_stomp"); s.busyUntil = now + 2400;
      const tok = s.stompTok = (s.stompTok ?? 0) + 1, dimId = b.dimension.id;
      system.runTimeout(guard("tusk.stomp.hit", () => stompImpact(b, rs.map((r) => r.id), { tok, driver: driver.id, dimId })), 30);   // front feet land at 1.5 s
    }
  }
}), 2);
// TW34-30 (0.0.35): the stomp lands only if it is still the same stomp, the same driver is still in the driver's seat,
// the beast is in the same dimension and not wounded; each monster must be in reach and not behind solid blocks.
// Targets are unchanged (monsters only; never riders, guards or tamed animals) and the Howdah's mode doesn't apply.
function stompImpact(b, riderIds, chk) {
  if (!b.isValid) return;
  if (chk) {
    const s = state.get(b.id), d = riders(b)[0];
    if (!s || s.stompTok !== chk.tok || d?.id !== chk.driver || b.dimension.id !== chk.dimId || wounded(b)) { animStats.stompVoid = (animStats.stompVoid ?? 0) + 1; return; }
  }
  let r = 0; try { r = (b.getRotation().y * Math.PI) / 180; } catch { /* */ }
  const front = { x: b.location.x - Math.sin(r) * 2, y: b.location.y, z: b.location.z + Math.cos(r) * 2 };
  try { b.dimension.spawnParticle("minecraft:large_explosion", front); } catch { /* */ }
  sfx(b.dimension, "mob.ravager.stun", front);
  for (const m of b.dimension.getEntities({ location: front, maxDistance: TUNE.stompRadius, families: ["monster"] })) {
    if (riderIds.includes(m.id) || isGuard(m) || m.getComponent("minecraft:is_tamed") || !seesFrom(b, front, m)) continue;
    let landed = false; try { landed = m.applyDamage(TUNE.stompDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: b }) !== false; } catch { /* */ }
    if (!landed) continue;
    const dx = m.location.x - b.location.x, dz = m.location.z - b.location.z, n = Math.hypot(dx, dz) || 1;
    try { m.applyKnockback({ x: (dx / n) * TUNE.stompKnock, z: (dz / n) * TUNE.stompKnock }, TUNE.stompLift); } catch { /* */ }
    animStats.stompHits++;
  }
  dbg(`stomp: ${animStats.stompHits} hits so far`);
}
/** Nothing solid between the stomp's landing spot (a little above it) and the monster. */
function seesFrom(b, front, m) {
  try {
    const from = { x: front.x, y: front.y + 1, z: front.z }, to = { x: m.location.x, y: m.location.y + 0.8, z: m.location.z };
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, len = Math.hypot(d.x, d.y, d.z); if (len < 0.5) return true;
    return !b.dimension.getBlockFromRay(from, { x: d.x / len, y: d.y / len, z: d.z / len }, { maxDistance: len, includeLiquidBlocks: false, includePassableBlocks: false });
  } catch { return false; }
}
/** Test hook: a stomp as if the driver pressed jump. */
export function testStomp(b) { const s = st(b); s.lastStomp = Date.now(); play(b, "rear_stomp"); system.runTimeout(() => stompImpact(b, riders(b).map((r) => r.id)), 30); }
export const testCharge = (b, target) => charge(b, target);
