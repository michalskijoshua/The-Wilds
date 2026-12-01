// Landmark creatures (0.0.31): Codex's models replace the placeholder markers. Placed by landmarks/cells.js.
//   Oni Cairn: paces slowly under its cherry trees (home radius 10). A player who comes within 10 blocks gets its
//     warning gesture (tree_warning), at most every 20 s. It can't be hurt: its boss fight isn't designed yet.
//   Meadow Colossus: a peaceful giant that wanders slowly. Every minute or so it may give a "meadow blessing": a few
//     flowers spring up on grass around it. When something hurts it, it curls into a boulder (can't be hurt) for
//     30 s, then uncurls. It never attacks.
//   Serpentwreath: circles high above where it appeared (radius 24), never lands, can't be hurt.
import { world, system } from "@minecraft/server";
import { guard, dist } from "../core/util.js";

const ONI = "wilds:oni_cairn", COLOSSUS = "wilds:meadow_colossus", SERPENT = "wilds:serpentwreath";
export const beingStats = { warnings: 0, blessings: 0, flowers: 0, curls: 0 };
const anim = (e, key, clip) => { try { e.playAnimation(`animation.wilds_${key}.${clip}`, { blendOutTime: 0.3 }); } catch { /* */ } };
const all = (type) => { const out = []; for (const d of ["overworld", "nether", "the_end"]) { try { out.push(...world.getDimension(d).getEntities({ type })); } catch { /* */ } } return out; };
const lastWarn = new Map(), curledUntil = new Map();
const FLOWERS = ["minecraft:dandelion", "minecraft:poppy", "minecraft:azure_bluet", "minecraft:oxeye_daisy", "minecraft:cornflower", "minecraft:allium"];

system.runInterval(guard("beings", () => {
  const now = Date.now(), players = world.getAllPlayers();
  for (const o of all(ONI)) {
    const p = players.find((x) => x.dimension.id === o.dimension.id && dist(x.location, o.location) < 10);
    if (p && now - (lastWarn.get(o.id) ?? 0) > 20000) { lastWarn.set(o.id, now); anim(o, "oni_cairn", "tree_warning"); beingStats.warnings++; }
  }
  for (const c of all(COLOSSUS)) if (!curledUntil.has(c.id) && !c.getDynamicProperty("wilds:curl_until") && Math.random() < 0.25) bless(c);
}), 400);   // every 20 s
// TW33-16 (0.0.34): the curl's deadline is saved on the Colossus (wilds:curl_until, real time), so a Colossus saved or
// unloaded while curled uncurls when it is back and its 30 s are over. Checked every second.
function uncurl(c) {
  curledUntil.delete(c.id);
  try { c.setDynamicProperty("wilds:curl_until", undefined); } catch { /* */ }
  anim(c, "meadow_colossus", "uncurl");
  system.runTimeout(() => { try { if (c.isValid) c.triggerEvent("wilds:uncurl"); } catch { /* */ } }, 54);
}
system.runInterval(guard("colossus.curl", () => {
  const now = Date.now();
  for (const c of all(COLOSSUS)) {
    const until = c.getDynamicProperty("wilds:curl_until");
    if (until === undefined) { if (curledUntil.has(c.id)) curledUntil.delete(c.id); continue; }
    curledUntil.set(c.id, until);
    if (now > until) uncurl(c);
  }
}), 20);

function bless(c) {
  anim(c, "meadow_colossus", "meadow_blessing"); beingStats.blessings++;
  system.runTimeout(guard("colossus.bless", () => {
    if (!c.isValid) return;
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

world.afterEvents.entityHurt.subscribe(guard("colossus.hurt", (e) => {
  const c = e.hurtEntity; if (c?.typeId !== COLOSSUS || curledUntil.has(c.id)) return;
  curledUntil.set(c.id, Date.now() + 30000); c.setDynamicProperty("wilds:curl_until", Date.now() + 30000); beingStats.curls++;
  anim(c, "meadow_colossus", "curl");
  system.runTimeout(() => { try { if (c.isValid) c.triggerEvent("wilds:curl"); } catch { /* */ } }, 40);
}), { entityTypes: [COLOSSUS] });

// Serpentwreath: a slow wide circle around its anchor (set where it first appeared)
system.runInterval(guard("serpent", () => {
  for (const s of all(SERPENT)) {
    let a = s.getDynamicProperty("wilds:anchor");
    if (!a) { a = JSON.stringify({ x: s.location.x, y: s.location.y, z: s.location.z }); s.setDynamicProperty("wilds:anchor", a); }
    const c = JSON.parse(a), t = (system.currentTick / 20) * 0.08 + (s.id.length % 7);
    const next = { x: c.x + Math.cos(t) * 24, y: c.y + Math.sin(t * 0.5) * 3, z: c.z + Math.sin(t) * 24 };
    const ahead = { x: c.x + Math.cos(t + 0.2) * 24, y: next.y, z: c.z + Math.sin(t + 0.2) * 24 };
    try { s.teleport(next, { facingLocation: ahead }); } catch { /* unloaded ahead: wait */ }
  }
}), 2);
