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
import { world, system, BlockVolume, BlockPermutation } from "@minecraft/server";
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

// ================================================================ wave 5 (handoff Part II section 5, first-pass values)
// Shelltortoise (8 looks): grazes, rests and walks (0.12). Hurt: it tucks into its shell and comes out after 4 s of
//   calm. Never fights back, no drops.
const ST = "wilds:shelltortoise", calmAt = new Map();
world.afterEvents.entityHurt.subscribe(guard("shell.hurt", (e) => {
  const t = e.hurtEntity; if (t?.typeId !== ST) return;
  calmAt.set(t.id, Date.now() + 4000); if (mode(t) !== 1) ev(t, "wilds:mode_1");
}), { entityTypes: [ST] });
// Tumbletusk (12 looks): a herd grazer (0.20): forages, lies down to rest now and then, flees when hurt (native panic).
const TT = "wilds:tumbletusk", restUntil = new Map();
world.afterEvents.entityHurt.subscribe(guard("tumble.hurt", (e) => {
  const t = e.hurtEntity; if (t?.typeId !== TT) return;
  restUntil.delete(t.id); if (mode(t) === 1) ev(t, "wilds:ground");
}), { entityTypes: [TT] });
let grazeBeat = 0;
system.runInterval(guard("grazers", () => {
  grazeBeat++;
  const now = Date.now();
  for (const t of all(ST)) {
    const c = calmAt.get(t.id);
    if (c !== undefined) { if (now > c) { calmAt.delete(t.id); ev(t, "wilds:ground"); } continue; }
    if (mode(t) === 1 && !calmAt.has(t.id)) { ev(t, "wilds:ground"); continue; }      // tucked by a reload: come out
    if ((grazeBeat + t.id.length) % 6 === 0 && Math.random() < 0.5) play(t, "shelltortoise", "graze");
  }
  for (const t of all(TT)) {
    const r = restUntil.get(t.id);
    if (r !== undefined) { if (now > r) { restUntil.delete(t.id); ev(t, "wilds:ground"); } continue; }
    if (mode(t) === 1) { ev(t, "wilds:ground"); continue; }
    if ((grazeBeat + t.id.length) % 6 !== 0) continue;
    const roll = Math.random();
    if (roll < 0.12) { restUntil.set(t.id, now + 20000 + Math.random() * 20000); ev(t, "wilds:mode_1"); }
    else if (roll < 0.55) play(t, "tumbletusk", "forage");
  }
}), 40);
world.afterEvents.entityRemove.subscribe((e) => { calmAt.delete(e.removedEntityId); restUntil.delete(e.removedEntityId); });

// Cliffjaw (4 looks): a rare flying cliff predator. Hostile near its own ground: it picks a player within 16 blocks who
//   is out in the open (sky above), warns for 1 s, then bites (5 HP) on the ground or strikes from the air (7 HP),
//   at least 4 s apart; gives up beyond 20 blocks or after 12 s. Never chases into caves or buildings, never attacks
//   pets or other animals, none in Peaceful. No special drops.
const CJ = "wilds:cliffjaw";
const openSky = (p) => { try { const top = p.dimension.getTopmostBlock({ x: p.location.x, z: p.location.z }); return !top || top.location.y <= p.location.y + 1; } catch { return false; } };
registerFighter(CJ, {
  sp: "cliffjaw", hostile: true, acquire: 16, leash: 20, forgetMs: 12000, warn: { clip: "warning", ticks: 20 },
  allow: (e, t) => t.typeId !== "minecraft:player" || openSky(t),
  valid: (e, p) => openSky(p),
  onEnd: (e) => land(e),
  attacks: [
    { name: "air", clip: "attack_air", reach: 3, hit: 14, recover: 28, cd: 80, dmg: 7, knock: [0.6, 0.3], when: (e, t, s) => !!s.air },
    { name: "bite", clip: "attack", reach: 2.8, hit: 11, recover: 24, cd: 80, dmg: 5, knock: [0.5, 0.2], when: (e, t, s) => !s.air },
  ],
  move: (e, t, s) => {
    if (s.air === undefined) s.air = t.location.y > e.location.y + 1 || Math.random() < 0.5;
    if (s.air) { if (mode(e) !== 1) ev(e, "wilds:air"); push(e, { x: t.location.x, y: t.location.y + 2, z: t.location.z }, 0.1, true); }
    else { if (mode(e) === 1) ev(e, "wilds:ground"); push(e, t.location, 0.13); }
  },
});
// when idle a Cliffjaw sometimes glides about its cliffs (air group: native hovering), then lands again
system.runInterval(guard("cliffjaw.idle", () => {
  for (const e of all(CJ)) {
    if (fighting(e)) continue;
    if (mode(e) === 1) { if (Math.random() < 0.35) ev(e, "wilds:ground"); }
    else if (Math.random() < 0.2) { ev(e, "wilds:air"); play(e, "cliffjaw", "launch"); }
  }
}), 400);

// Sprucewarden (plain, or armoured 1 in 5: the same creature): a neutral spruce guardian (40 HP). It sniffs the snow and
//   roams. Hurt: a 1 s bellow, then a paw swipe (6 HP) or a bite (5 HP) on its attacker only, 3 s apart; gives up beyond
//   16 blocks or after 10 s. Never hunts players or pets. No drops.
const SW = "wilds:sprucewarden";
registerFighter(SW, {
  sp: "sprucewarden", leash: 16, forgetMs: 10000, warn: { clip: "warning", ticks: 20 }, push: 0.13,
  attacks: [
    { name: "swipe", clip: "swipe", reach: 3.2, hit: 14, recover: 30, cd: 60, dmg: 6, knock: [0.7, 0.3], when: () => Math.random() < 0.6 },
    { name: "bite", clip: "bite", reach: 3, hit: 16, recover: 30, cd: 60, dmg: 5, knock: [0.4, 0.2] },
  ],
});
system.runInterval(guard("sprucewarden.idle", () => { for (const e of all(SW)) if (!fighting(e) && Math.random() < 0.3) play(e, "sprucewarden", "sniff"); }), 300);

// Timberhorn: a neutral bark feeder (36 HP). Every 30 s or so it may walk to an oak or spruce log within 6 blocks and
//   strip it: that one log becomes its stripped log, same direction (Director: on purpose, even in buildings). Nothing
//   else is touched; nothing drops. Hurt: a 1 s warning stomp, then a charge at its attacker: 6 HP and a push, once per
//   charge, 5 s apart; never beyond 16 blocks.
const TH = "wilds:timberhorn";
const LOGS = { "minecraft:oak_log": "minecraft:stripped_oak_log", "minecraft:spruce_log": "minecraft:stripped_spruce_log" };
registerFighter(TH, {
  sp: "timberhorn", leash: 16, forgetMs: 10000, warn: { clip: "warning", ticks: 20 }, push: 0.16,
  onStart: (e) => { bark.delete(e.id); },
  attacks: [{ name: "charge", clip: "charge", reach: 2.8, hit: 4, recover: 28, cd: 100, dmg: 6, knock: [1.2, 0.35], start: (e) => play(e, "timberhorn", "brake") }],
  move: (e, t, s) => { if (!s.wound) { s.wound = true; play(e, "timberhorn", "windup"); s.busy = system.currentTick + 20; return; } push(e, t.location, 0.18); },
});
const bark = new Map(), lastStrip = new Map();
system.runInterval(guard("timberhorn", () => {
  const now = Date.now();
  for (const e of all(TH)) {
    if (fighting(e)) continue;
    const job = bark.get(e.id);
    if (!job) {
      if (now - (lastStrip.get(e.id) ?? 0) < 30000 || Math.random() > 0.5) { if (Math.random() < 0.2) play(e, "timberhorn", Math.random() < 0.5 ? "graze" : "look"); continue; }
      const logs = findBlocks(e.dimension, e.location, 6, 2, Object.keys(LOGS)); if (!logs.length) continue;
      bark.set(e.id, { at: logs[Math.floor(Math.random() * logs.length)], until: now + 12000 }); wildStats.barkTrips = (wildStats.barkTrips ?? 0) + 1; continue;
    }
    if (now > job.until) { bark.delete(e.id); lastStrip.set(e.id, now); }
  }
}), 20);
system.runInterval(guard("timberhorn.walk", () => {
  const now = Date.now();
  for (const [id, job] of bark) {
    const e = world.getEntity(id); if (!e?.isValid || fighting(e)) continue;
    const c = { x: job.at.x + 0.5, y: e.location.y, z: job.at.z + 0.5 };
    if (Math.hypot(e.location.x - c.x, e.location.z - c.z) > 2.4) { push(e, c, 0.2); face(e, { location: c }); continue; }
    face(e, { location: c }); play(e, "timberhorn", "strip"); bark.delete(e.id); lastStrip.set(e.id, now);
    system.runTimeout(guard("timberhorn.strip", () => {                       // the bite lands about halfway through the clip
      if (!e.isValid) return;
      let b; try { b = e.dimension.getBlock(job.at); } catch { return; }
      const to = LOGS[b?.typeId]; if (!to) return;                            // changed meanwhile: nothing happens
      try { const axis = b.permutation.getState("pillar_axis"); b.setPermutation(axis ? BlockPermutation.resolve(to, { pillar_axis: axis }) : BlockPermutation.resolve(to)); wildStats.stripped = (wildStats.stripped ?? 0) + 1; } catch { /* */ }
    }), 38);
  }
}), 4);

// Vinecrawler (40 HP) and its Broodlings (12 HP): jungle horror. Hostile within 12 blocks of a player it can see: the
//   adult awakens and threatens (1 s), then bites with a lunge (6 HP, 4 s apart) or slams the roots (8 HP, 6 s apart);
//   gives up beyond 20 blocks or after 12 s. When an adult first appears it brings at most 2 Broodlings, once (they
//   remember their parent; unloading never makes more). A Broodling freezes, then pounces (3 HP, 0.6 s tell, 3 s apart);
//   hurt below half health it runs back toward its parent. They never target pets; none in Peaceful; no drops.
const VC = "wilds:vinecrawler", VB = "wilds:vinecrawler_broodling";
registerFighter(VC, {
  sp: "vinecrawler", hostile: true, acquire: 12, leash: 20, forgetMs: 12000, warn: { clip: "warning", ticks: 20 }, push: 0.12,
  onStart: (e) => play(e, "vinecrawler", "awaken"),
  attacks: [
    { name: "slam", clip: "slam", reach: 3, hit: 24, recover: 44, cd: 120, dmg: 8, knock: [0.9, 0.4], when: () => Math.random() < 0.5 },
    { name: "bite", clip: "bite", reach: 3.5, hit: 16, recover: 30, cd: 80, dmg: 6, knock: [0.5, 0.2] },
  ],
});
registerFighter(VB, {
  sp: "vinecrawler_broodling", hostile: true, acquire: 10, leash: 16, forgetMs: 10000, warn: { clip: "freeze", ticks: 12 }, push: 0.12,
  attacks: [{ name: "pounce", clip: "pounce", reach: 2.2, hit: 12, recover: 30, cd: 60, dmg: 3, knock: [0.3, 0.2] }],
  onHurt: (e) => {
    let f = 1; try { const h = e.getComponent("minecraft:health"); f = h.currentValue / h.effectiveMax; } catch { /* */ }
    if (f >= 0.5) return;
    const parent = world.getEntity(e.getDynamicProperty("wilds:parent") ?? ""); if (!parent?.isValid) return;
    disengage(e); push(e, parent.location, 0.4);
  },
});
world.afterEvents.entitySpawn.subscribe(guard("vine.brood", (ev) => {
  const a = ev.entity; if (a?.typeId !== VC) return;
  system.runTimeout(guard("vine.brood2", () => {
    if (!a.isValid || a.getDynamicProperty("wilds:brood")) return;
    a.setDynamicProperty("wilds:brood", true);                                  // once, ever
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, x = a.location.x + Math.cos(ang) * 3, z = a.location.z + Math.sin(ang) * 3;
      let y; try { const top = a.dimension.getTopmostBlock({ x, z }); y = top ? top.location.y + 1 : undefined; } catch { /* */ }
      if (y === undefined || Math.abs(y - a.location.y) > 6) continue;
      try { const b = a.dimension.spawnEntity(VB, { x, y, z }); b.setDynamicProperty("wilds:parent", a.id); wildStats.brood = (wildStats.brood ?? 0) + 1; } catch { /* */ }
    }
  }), 10);
}));
