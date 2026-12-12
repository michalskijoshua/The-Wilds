// Landmark creatures (0.0.31): Codex's models replace the placeholder markers. Placed by landmarks/cells.js.
//   Oni Cairn: paces slowly under its cherry trees (home radius 10). A player who comes within 10 blocks gets its
//     warning gesture (tree_warning), at most every 20 s, while it is calm. Its trial: landmarks/oni.js.
//   Meadow Colossus: a peaceful giant that wanders slowly. Every minute or so it may give a "meadow blessing": a few
//     flowers spring up on grass around it. The first deliberate hit: a warning, then it curls into a boulder (can't
//     be hurt) for 30 s. If the SAME attacker hits it again within 60 s of it uncurling: after a 1 s tell, one
//     defensive fist smash (or a kick when they are very close): 4 HP and about 4 blocks of push, to that attacker
//     only, then it curls again. No chasing, no rocks, no block damage (handoff Part II section 4, first pass).
//     Small peaceful Wilds creatures that happen to be within 16 blocks may wander over to it for a while.
//   Serpentwreath: circles high above where it appeared (radius 24), never lands, can't be hurt.
import { world, system } from "@minecraft/server";
import { guard, dist, entitiesOf, sfx } from "../core/util.js";
import { oniState } from "./oni.js";
import { sees } from "../core/fight.js";

const ONI = "thewilds:oni_cairn", COLOSSUS = "thewilds:meadow_colossus", SERPENT = "thewilds:serpentwreath";
export const beingStats = { warnings: 0, blessings: 0, flowers: 0, curls: 0 };
const anim = (e, key, clip) => { try { e.playAnimation(`animation.wilds_${key}.${clip}`, { blendOutTime: 0.3 }); } catch { /* */ } };
const all = (type) => entitiesOf(type, 10);
const lastWarn = new Map();
const FLOWERS = ["minecraft:dandelion", "minecraft:poppy", "minecraft:azure_bluet", "minecraft:oxeye_daisy", "minecraft:cornflower", "minecraft:allium"];

system.runInterval(guard("beings", () => {
  const now = Date.now(), players = world.getAllPlayers();
  for (const o of all(ONI)) {
    if (oniState(o).s !== "calm") continue;
    const p = players.find((x) => x.dimension.id === o.dimension.id && dist(x.location, o.location) < 10);
    if (p && now - (lastWarn.get(o.id) ?? 0) > 20000) { lastWarn.set(o.id, now); anim(o, "oni_cairn", "tree_warning"); beingStats.warnings++; }
  }
  for (const c of all(COLOSSUS)) if (calm(c) && Math.random() < 0.25) bless(c);
  for (const [id, t] of lastWarn) if (now - t > 60000) lastWarn.delete(id);   // TW34-19
}), 400);   // every 20 s
function bless(c) {
  anim(c, "meadow_colossus", "meadow_blessing"); beingStats.blessings++;
  system.runTimeout(guard("colossus.bless", () => {
    if (!c.isValid || !calm(c)) { beingStats.blessCancelled = (beingStats.blessCancelled ?? 0) + 1; return; }   // hit during the clip: no flowers
    let n = 0;
    for (let i = 0; i < 24 && n < 6; i++) {
      const x = Math.floor(c.location.x + (Math.random() - 0.5) * 12), z = Math.floor(c.location.z + (Math.random() - 0.5) * 12);
      for (let dy = 2; dy >= -3; dy--) {
        const y = Math.floor(c.location.y) + dy;
        let g, a; try { g = c.dimension.getBlock({ x, y: y - 1, z }); a = c.dimension.getBlock({ x, y, z }); } catch { break; }
        if (g?.typeId === "minecraft:grass_block" && a?.isAir) {
          a.setType(FLOWERS[Math.floor(Math.random() * FLOWERS.length)]); n++;
          try { c.dimension.spawnParticle("minecraft:crop_growth_emitter", { x: x + 0.5, y: y + 0.3, z: z + 0.5 }); } catch { /* */ }
          break;
        }
      }
    }
    beingStats.flowers += n;
  }), 40);
}

// ---- Meadow Colossus defence (TW34-01/16, 0.0.35): ONE saved state machine on the Colossus (thewilds:colossus), with a
// real-time deadline and a token, so saving, reopening or unloading at any moment never strands it:
//   calm -> warning (1 s) -> curling (2 s clip) -> curled (30 s, can't be hurt) -> uncurling (2.7 s clip) -> calm
//   calm -> striking (1 s tell + the blow) -> curling ...      (the same attacker again within 60 s of uncurling)
// The first hit locks it: further hits during any of these steps change nothing. A blow is only dealt by the timer that
// queued it (same token), to that attacker only, if they are still close, in the same dimension and not behind solid
// cover; a blow whose moment passed while unloaded is dropped, never replayed. The once-a-second loop moves each loaded
// Colossus on when its deadline passes and puts its native group (skin_id 1 = curled) in line with the state.
const CST = "thewilds:colossus";
const cget = (c) => { try { const v = c.getDynamicProperty(CST); return v ? JSON.parse(v) : { s: "calm" }; } catch { return { s: "calm" }; } };
const cset = (c, st) => { try { c.setDynamicProperty(CST, JSON.stringify(st)); } catch { /* */ } };
const calm = (c) => cget(c).s === "calm";
const curledNow = (c) => { try { return c.getComponent("minecraft:skin_id")?.value === 1; } catch { return false; } };
let ctok = 0;
function to(c, st, next, ms, extra = {}) { const n = { ...st, ...extra, s: next, until: Date.now() + ms, tok: ++ctok }; cset(c, n); return n; }
function beginCurl(c, st) { anim(c, "meadow_colossus", "curl"); beingStats.curls++; return to(c, st, "curling", 2000); }
function step(c) {
  const st = cget(c), now = Date.now();
  // native group in line with the state (idempotent): only curled/uncurling hold the boulder
  const wantCurled = st.s === "curled" || st.s === "uncurling";
  if (wantCurled !== curledNow(c)) { try { c.triggerEvent(wantCurled ? "thewilds:curl" : "thewilds:uncurl"); } catch { /* */ } }
  if (st.s === "calm" || now < (st.until ?? 0)) return;
  switch (st.s) {
    case "warning": beginCurl(c, st); break;
    case "striking": beginCurl(c, { ...st, target: undefined }); beingStats.strikesDropped = (beingStats.strikesDropped ?? 0) + 1; break;   // its timer was lost: no replay
    case "curling": to(c, st, "curled", 30000); try { c.triggerEvent("thewilds:curl"); } catch { /* */ } break;
    case "curled": to(c, st, "uncurling", 2700); anim(c, "meadow_colossus", "uncurl"); break;
    case "uncurling": cset(c, { s: "calm", aggr: st.aggr, upAt: now }); try { c.triggerEvent("thewilds:uncurl"); } catch { /* */ } break;
    default: cset(c, { s: "calm" });
  }
}
system.runInterval(guard("colossus.state", () => { for (const c of all(COLOSSUS)) step(c); }), 20);
world.afterEvents.entityLoad.subscribe(guard("colossus.load", (e) => { if (e.entity?.typeId === COLOSSUS) step(e.entity); }));
beingStats.strikes = 0;
world.afterEvents.entityHurt.subscribe(guard("colossus.hurt", (e) => {
  const c = e.hurtEntity; if (c?.typeId !== COLOSSUS) return;
  const st = cget(c); if (st.s !== "calm") return;                       // locked from the first hit on
  const a = e.damageSource?.damagingEntity;
  if (a && a.id === st.aggr && Date.now() - (st.upAt ?? 0) <= 60000) { strike(c, a, st); return; }
  to(c, st, "warning", 1000, { aggr: a?.id ?? st.aggr });
  anim(c, "meadow_colossus", "warn"); sfx(c.dimension, "wilds.meadow_colossus.rumble", c.location);                                    // the first deliberate hit: a warning, then the boulder
}), { entityTypes: [COLOSSUS] });
/** One defensive blow at the attacker only: smash, or a kick when they are within 3 blocks. Then it curls up. */
function strike(c, a, st0) {
  const kick = dist(a.location, c.location) <= 3, clip = kick ? "kick" : "fist_smash", hitAt = 20 + (kick ? 16 : 22);
  const st = to(c, st0, "striking", (hitAt / 20) * 1000 + 1500, { target: a.id });
  const tok = st.tok; beingStats.strikes++;
  try { const dx = a.location.x - c.location.x, dz = a.location.z - c.location.z; c.setRotation({ x: 0, y: (Math.atan2(-dx, dz) * 180) / Math.PI }); } catch { /* */ }
  anim(c, "meadow_colossus", "warn"); sfx(c.dimension, "wilds.meadow_colossus.rumble", c.location);   // the 1 s tell
  system.runTimeout(() => { if (c.isValid && cget(c).tok === tok) anim(c, "meadow_colossus", clip); }, 20);
  system.runTimeout(guard("colossus.strike", () => {
    if (!c.isValid) return;
    const now = cget(c); if (now.s !== "striking" || now.tok !== tok) return;   // superseded or reset: nothing lands
    const contact = { x: c.location.x + (a.location.x - c.location.x) * 0.6, y: a.location.y + 0.2, z: c.location.z + (a.location.z - c.location.z) * 0.6 };
    sfx(c.dimension, "wilds.meadow_colossus.smash", contact);
    try { c.dimension.spawnParticle("thewilds:colossus_dust", contact); } catch { /* */ }
    let survival = true; try { survival = a.typeId !== "minecraft:player" || !["creative", "spectator"].includes(String(a.getGameMode()).toLowerCase()); } catch { /* */ }
    if (a.isValid && survival && a.dimension.id === c.dimension.id && dist(a.location, c.location) <= (kick ? 4.5 : 7) && sees(c, a)) {
      let landed = false; try { landed = a.applyDamage(4, { cause: "entityAttack", damagingEntity: c }) !== false; } catch { /* */ }
      if (landed) {
        const dx = a.location.x - c.location.x, dz = a.location.z - c.location.z, n = Math.hypot(dx, dz) || 1;
        try { a.applyKnockback({ x: (dx / n) * 1.6, z: (dz / n) * 1.6 }, 0.45); } catch { /* */ }
      }
    } else beingStats.strikesMissed = (beingStats.strikesMissed ?? 0) + 1;
    beginCurl(c, { ...now, target: undefined });
  }), hitAt);
}
export const colossusState = (c) => JSON.stringify({ ...cget(c), curled: curledNow(c) });
// small peaceful Wilds creatures nearby may wander over for a while (no spawning, no teleport; every 20 s)
const VISITORS = ["thewilds:bloomling", "thewilds:shelltortoise", "thewilds:tumbletusk"];
system.runInterval(guard("colossus.visitors", () => {
  for (const c of all(COLOSSUS)) {
    if (!calm(c)) continue;                                               // not during its defence
    let n = 0;
    for (const v of c.dimension.getEntities({ location: c.location, maxDistance: 16 })) {
      if (n >= 3 || !VISITORS.includes(v.typeId) || dist(v.location, c.location) < 8) continue;
      const dx = c.location.x - v.location.x, dz = c.location.z - v.location.z, d = Math.hypot(dx, dz) || 1;
      try { v.applyImpulse({ x: (dx / d) * 0.25, y: 0.05, z: (dz / d) * 0.25 }); n++; } catch { /* */ }
    }
  }
}), 400);

// Serpentwreath: a slow wide circle around its anchor (set where it first appeared)
system.runInterval(guard("serpent", () => {
  for (const s of entitiesOf(SERPENT, 0)) {
    let a = s.getDynamicProperty("thewilds:anchor");
    if (!a) { a = JSON.stringify({ x: s.location.x, y: s.location.y, z: s.location.z }); s.setDynamicProperty("thewilds:anchor", a); }
    const c = JSON.parse(a), t = (system.currentTick / 20) * 0.08 + (s.id.length % 7);
    const next = { x: c.x + Math.cos(t) * 24, y: c.y + Math.sin(t * 0.5) * 3, z: c.z + Math.sin(t) * 24 };
    const ahead = { x: c.x + Math.cos(t + 0.2) * 24, y: next.y, z: c.z + Math.sin(t + 0.2) * 24 };
    try { s.teleport(next, { facingLocation: ahead }); } catch { /* unloaded ahead: wait */ }
  }
}), 2);
