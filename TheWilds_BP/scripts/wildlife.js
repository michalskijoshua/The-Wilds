// Phase II wildlife behaviours (0.0.34). Models, looks and spawn rules come from tools/wildlife_build.py; fights use
// core/fight.js. First-pass numbers are from the v0.0.33 handoff Part II (sections 2 and 5) unless marked "Claude".
//
// Carapex (7 colours by biome): a neutral flower-visiting insect. Walks (0.22), takes short flights to flowers.
//   Neutral: after a 1 s warning it answers only whoever hurt it: ground bite 4 HP, or an aerial strike 6 HP when its
//   attacker is above it (or 1 time in 3); 3 s between attacks; gives up beyond 16 blocks or after 12 s.
//   Flower visits: every ~20 s it looks for a small flower within 8 blocks, flies over, lands beside it for 2-4 s and
//   grooms. In daylight a finished visit has a 10% chance to plant one more of that flower within 2 blocks (at most one
//   per Carapex per minute; only into air on grass/dirt, never on farmland, never near lights, chests, beds or work
//   blocks). Drops 2-4 scutes of its colour when a player kills it.
// Gloom Moth: a nocturnal drifter. Drawn to lit lanterns (vanilla, soul, copper, a lit Kindlesprite lantern) within 8
//   blocks: it hovers by one for 3-6 s, then drifts off (a lantern is left alone for 60 s). Sometimes perches on a
//   block for a while. Hurt: a startled retreat, then ONE gust (2 HP, about 3 blocks of push) if its attacker is
//   within 5 blocks and in sight, 0.8 s tell, 5 s cooldown. Drops 2-4 Gloomwing Membranes when a player kills it.
// Natural spawning caps (handoff numbers): native spawn rules plus a local check: a newly spawned wild creature over its
//   species cap within its radius is removed again at once (spawn eggs near a Creative player are left alone).
import { world, system, BlockVolume } from "@minecraft/server";
import { guard, dist, dbg } from "./core/util.js";
import { registerFighter, engage, disengage, fighting, play, push, face } from "./core/fight.js";
import { glideToward } from "./core/move.js";

export const wildStats = { capped: 0, visits: 0, planted: 0, mothLights: 0, perches: 0, gusts: 0 };
const all = (type) => { const out = []; for (const d of ["overworld", "nether", "the_end"]) { try { out.push(...world.getDimension(d).getEntities({ type })); } catch { /* */ } } return out; };
const mode = (e) => { try { return e.getComponent("minecraft:mark_variant")?.value ?? 0; } catch { return 0; } };
const ev = (e, name) => { try { e.triggerEvent(name); return true; } catch { return false; } };
const isDay = () => { try { const t = world.getTimeOfDay(); return t < 12500 || t > 23500; } catch { return true; } };

// ---------------------------------------------------------------- spawn caps
export const CAPS = { "wilds:carapex": [3, 48], "wilds:gloom_moth": [3, 48], "wilds:shelltortoise": [6, 48], "wilds:tumbletusk": [6, 48],
  "wilds:cliffjaw": [2, 64], "wilds:sprucewarden": [2, 64], "wilds:timberhorn": [3, 48], "wilds:vinecrawler": [1, 64] };
const creativeNear = (e) => world.getAllPlayers().some((p) => { try { return p.dimension.id === e.dimension.id && dist(p.location, e.location) < 10 && String(p.getGameMode()).toLowerCase() === "creative"; } catch { return false; } });
world.afterEvents.entitySpawn.subscribe(guard("wild.cap", (e) => {
  const c = e.entity, cap = CAPS[c?.typeId]; if (!cap || String(e.cause) !== "Spawned") return;
  system.runTimeout(guard("wild.cap2", () => {
    if (!c.isValid || c.getComponent("minecraft:persistent")) return;          // scripted / kept spawns are exempt
    if (creativeNear(c)) return;
    const n = c.dimension.getEntities({ type: c.typeId, location: c.location, maxDistance: cap[1] }).length;
    if (n > cap[0]) { try { c.remove(); wildStats.capped++; } catch { /* */ } }
  }), 2);
}));

// ---------------------------------------------------------------- Carapex
const CX = "wilds:carapex";
const takeoff = (e) => { if (mode(e) !== 1) ev(e, "wilds:air"); };
const land = (e) => { if (mode(e) === 1) ev(e, "wilds:ground"); };
registerFighter(CX, {
  sp: "carapex", warn: { clip: "warning", ticks: 20 }, leash: 16, forgetMs: 12000, push: 0.11,
  fly: (e, t, s) => s.air,
  onStart: (e, t) => { visits.delete(e.id); },
  onEnd: (e) => land(e),
  attacks: [
    { name: "air", clip: "attack_air", reach: 2.6, hit: 12, recover: 26, cd: 60, dmg: 6, knock: [0.5, 0.25],
      when: (e, t, s) => !!s.air, start: (e) => takeoff(e) },
    { name: "bite", clip: "attack", reach: 2.2, hit: 9, recover: 20, cd: 60, dmg: 4, knock: [0.4, 0.2], when: (e, t, s) => !s.air },
  ],
  onWarn: (e, t, s) => {},
  move: (e, t, s) => {
    if (s.air === undefined) s.air = t.location.y > e.location.y + 1.5 || Math.random() < 0.34;   // Claude: 1 in 3 strikes from the air
    if (s.air) { takeoff(e); push(e, { x: t.location.x, y: t.location.y + 1.6, z: t.location.z }, 0.09, true); }
    else push(e, t.location, 0.11);
  },
});

const FLOWERS = ["minecraft:dandelion", "minecraft:poppy", "minecraft:blue_orchid", "minecraft:allium", "minecraft:azure_bluet", "minecraft:red_tulip",
  "minecraft:orange_tulip", "minecraft:white_tulip", "minecraft:pink_tulip", "minecraft:oxeye_daisy", "minecraft:cornflower", "minecraft:lily_of_the_valley"];
const SOIL = new Set(["minecraft:grass_block", "minecraft:dirt", "minecraft:podzol", "minecraft:coarse_dirt", "minecraft:moss_block"]);
const SETTLED = ["minecraft:chest", "minecraft:barrel", "minecraft:crafting_table", "minecraft:furnace", "minecraft:lantern", "minecraft:torch", "minecraft:wall_torch",
  "minecraft:soul_lantern", "minecraft:farmland", "minecraft:white_bed", "minecraft:red_bed", "minecraft:oak_planks", "minecraft:spruce_planks", "minecraft:cobblestone"];
function findBlocks(dim, c, r, ry, types) {
  try {
    const v = new BlockVolume({ x: Math.floor(c.x) - r, y: Math.floor(c.y) - ry, z: Math.floor(c.z) - r }, { x: Math.floor(c.x) + r, y: Math.floor(c.y) + ry, z: Math.floor(c.z) + r });
    return [...dim.getBlocks(v, { includeTypes: types }, false).getBlockLocationIterator()];
  } catch { return []; }
}
const visits = new Map();     // carapex id -> { at, until, type, phase }
const lastPlant = new Map();
let cxBeat = 0;
system.runInterval(guard("carapex", () => {
  cxBeat++;
  const now = Date.now();
  for (const e of all(CX)) {
    if (fighting(e)) continue;
    const v = visits.get(e.id);
    if (!v) {
      if ((cxBeat + e.id.length) % 20 !== 0) continue;                      // each one looks about every 20 s
      const found = findBlocks(e.dimension, e.location, 8, 3, FLOWERS);
      if (!found.length) { if (mode(e) === 1 && Math.random() < 0.5) land(e); else if (Math.random() < 0.15) play(e, "carapex", "groom"); continue; }
      const f = found[Math.floor(Math.random() * found.length)];
      let type; try { type = e.dimension.getBlock(f)?.typeId; } catch { continue; }
      visits.set(e.id, { at: f, type, until: now + 15000, phase: "go" }); wildStats.visits++;
      takeoff(e); continue;
    }
    if (now > v.until) { visits.delete(e.id); land(e); }
  }
}), 20);
// flying to a flower: small steps every 4 ticks (about 1.5 blocks a second), then a 2-4 s rest
system.runInterval(guard("carapex.fly", () => {
  const now = Date.now();
  for (const [id, v] of visits) {
    if (v.phase !== "go") continue;
    const e = world.getEntity(id); if (!e?.isValid || fighting(e)) continue;
    const to = { x: v.at.x + 0.5, y: v.at.y + 0.6, z: v.at.z + 0.5 };
    if (dist(e.location, to) > 1.6) { if (mode(e) !== 1) takeoff(e); if (glideToward(e, to, 0.3, 1.2) === "blocked") v.until = Math.min(v.until, now + 3000); continue; }
    v.phase = "rest"; v.until = now + 2000 + Math.random() * 2000; land(e); system.runTimeout(() => { if (e.isValid) play(e, "carapex", "groom"); }, 10);
  }
}), 4);
world.afterEvents.entityRemove.subscribe((e) => { visits.delete(e.removedEntityId); lastPlant.delete(e.removedEntityId); }, { entityTypes: [CX] });
// a finished visit may plant one flower (daylight, 10%, once a minute per Carapex, safe spots only)
system.runInterval(guard("carapex.plant", () => {
  const now = Date.now();
  for (const [id, v] of visits) {
    if (v.phase !== "rest" || now < v.until - 200) continue;
    visits.delete(id);
    const e = world.getEntity(id); if (!e?.isValid) continue;
    if (!isDay() || Math.random() >= 0.1 || now - (lastPlant.get(id) ?? 0) < 60000) continue;
    if (findBlocks(e.dimension, v.at, 6, 3, SETTLED).length) continue;
    for (let i = 0; i < 8; i++) {
      const x = v.at.x + Math.round((Math.random() - 0.5) * 4), z = v.at.z + Math.round((Math.random() - 0.5) * 4);
      for (const y of [v.at.y, v.at.y + 1, v.at.y - 1]) {
        let a, g; try { a = e.dimension.getBlock({ x, y, z }); g = e.dimension.getBlock({ x, y: y - 1, z }); } catch { continue; }
        if (!a?.isAir || !g || !SOIL.has(g.typeId)) continue;
        try { a.setType(v.type); lastPlant.set(id, now); wildStats.planted++; e.dimension.spawnParticle("minecraft:crop_growth_emitter", { x: x + 0.5, y: y + 0.3, z: z + 0.5 }); } catch { /* */ }
        i = 99; break;
      }
    }
  }
}), 10);

// ---------------------------------------------------------------- Gloom Moth
const GM = "wilds:gloom_moth";
const LIGHTS = ["minecraft:lantern", "minecraft:soul_lantern", "minecraft:copper_lantern", "minecraft:exposed_copper_lantern", "minecraft:weathered_copper_lantern",
  "minecraft:oxidized_copper_lantern", "minecraft:waxed_copper_lantern", "minecraft:waxed_exposed_copper_lantern", "minecraft:waxed_weathered_copper_lantern",
  "minecraft:waxed_oxidized_copper_lantern", "wilds:kindle_lantern"];
registerFighter(GM, {
  sp: "gloom_moth", leash: 12, forgetMs: 6000, maxAttacks: 1, push: 0.08,
  onHurt: (e, a) => {                                       // startled: back away first
    play(e, "gloom_moth", "retreat"); if (mode(e) !== 0) ev(e, "wilds:air"); moths.delete(e.id);
    const away = { x: 2 * e.location.x - a.location.x, y: e.location.y + 1, z: 2 * e.location.z - a.location.z };
    push(e, away, 0.5, true);
  },
  attacks: [{ name: "gust", clip: "gust", reach: 5, hit: 16, recover: 40, cd: 100, dmg: 2, knock: [1.0, 0.3],
              start: () => { wildStats.gusts++; }, after: (e) => disengage(e) }],
  move: (e, t, s) => {},                                    // it doesn't chase: if you are beyond 5 blocks nothing happens
});
const moths = new Map();         // moth id -> { light, until, phase }
const litAt = new Map();         // "dim|x,y,z" -> time it was last visited (left alone for 60 s)
let gmBeat = 0;
system.runInterval(guard("gloom", () => {
  gmBeat++;
  const now = Date.now();
  for (const e of all(GM)) {
    if (fighting(e)) continue;
    const m = moths.get(e.id);
    if (m?.perch) { if (now > m.until) { moths.delete(e.id); ev(e, "wilds:air"); } continue; }
    if (!m) {
      if ((gmBeat + e.id.length) % 15 !== 0) continue;                      // each one looks every ~15 s
      const lamps = findBlocks(e.dimension, e.location, 8, 4, LIGHTS).filter((l) => {
        const k = `${e.dimension.id}|${l.x},${l.y},${l.z}`; if (now - (litAt.get(k) ?? 0) < 60000) return false;
        try { const b = e.dimension.getBlock(l); return b.typeId !== "wilds:kindle_lantern" || b.permutation.getState("wilds:lit"); } catch { return false; }
      }).sort((a, b) => dist(a, e.location) - dist(b, e.location));
      if (lamps.length) { moths.set(e.id, { light: lamps[0], until: now + 12000, phase: "go" }); wildStats.mothLights++; continue; }
      if (Math.random() < 0.2) perch(e, now);
      else if (world.getAllPlayers().some((p) => p.dimension.id === e.dimension.id && dist(p.location, e.location) < 6)) play(e, "gloom_moth", "curious");
      continue;
    }
    if (now > m.until) { litAt.set(`${e.dimension.id}|${m.light.x},${m.light.y},${m.light.z}`, now); moths.delete(e.id); push(e, { x: e.location.x + (Math.random() - 0.5) * 8, y: e.location.y + 2, z: e.location.z + (Math.random() - 0.5) * 8 }, 0.3, true); }
  }
}), 20);
system.runInterval(guard("gloom.fly", () => {
  const now = Date.now();
  for (const [id, m] of moths) {
    if (m.perch || m.phase !== "go") continue;
    const e = world.getEntity(id); if (!e?.isValid || fighting(e)) continue;
    const at = { x: m.light.x + 0.5, y: m.light.y + 1.6, z: m.light.z + 0.5 };
    if (dist(e.location, at) > 1.2) { if (glideToward(e, at, 0.22, 0.8) === "blocked") m.until = Math.min(m.until, now + 2000); }
    else { m.phase = "hover"; m.until = now + 3000 + Math.random() * 3000; }
  }
}), 4);
function perch(e, now) {
  const below = (() => { for (let dy = 1; dy <= 4; dy++) { try { const b = e.dimension.getBlock({ x: Math.floor(e.location.x), y: Math.floor(e.location.y) - dy, z: Math.floor(e.location.z) }); if (b && !b.isAir && !b.isLiquid) return b; } catch { return undefined; } } return undefined; })();
  if (!below) return;
  try { e.teleport({ x: below.location.x + 0.5, y: below.location.y + 1, z: below.location.z + 0.5 }); } catch { return; }
  ev(e, "wilds:mode_1"); moths.set(e.id, { perch: true, until: now + 6000 + Math.random() * 6000 }); wildStats.perches++;
}
world.afterEvents.entityRemove.subscribe((e) => moths.delete(e.removedEntityId), { entityTypes: [GM] });

export function wildInfo(e) { return `${e.typeId} look ${e.getComponent("minecraft:variant")?.value} mode ${mode(e)} visit ${JSON.stringify(visits.get(e.id) ?? moths.get(e.id) ?? null)}`; }
export { engage as wildEngage };
