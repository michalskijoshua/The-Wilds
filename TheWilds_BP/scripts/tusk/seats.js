// P0-2 Tuskbeast riders and the howdah tower (0.0.7, Director 24 Nov 2026).
//
// A wild Tuskbeast has one seat (the neck) and is tamed like a horse (tusk/tame.js). A tamed one gets a howdah from its
// menu (tusk/menu.js): then the neck seat (driver, steers) plus 4 passenger seats in the howdah's corners, for the
// owner's or an invited player's Guilds+ archers and crossbowmen, or invited players. Guards sit (Mojang's riding pose).
//
// The tower: guards can't aim well from inside the howdah, so the tower shoots for them. Every seated archer or
// crossbowman adds shots: archer 1 arrow every 1.5 s; crossbowman 1 bolt every 2.5 s, faster and +2 damage on a hit.
// Arrows leave from the top of the howdah at the nearest target in sight (24 blocks) that the beast's mode allows
// (tusk/target.js: Defensive = hostile mobs, Attack = also enemies; 0.0.35), and come out of the Howdah chest (open your
// inventory while driving). The guards' own arrows follow the same rule (tusk/crewguard.js).
import { world, system, guard, dist, guildsPresent, dbg, entityById, each, RANGED_GUARDS, liveGuardTypes, guardKind } from "../core/util.js";
import { ownerOf, ownerNameOf, claim, mayRide } from "./owners.js";
import { mayShoot, modeOf } from "./target.js";
import { invites } from "./owners.js";
import { safeNear } from "../companions.js";

const BEAST = "thewilds:tuskbeast";
const RANGED = new Set(RANGED_GUARDS);   // 0.0.43: Guilds+ 0.9.45 (guilds:) and 0.9.46 (guildsplus:)
const CREW = "thewilds:crew";              // beast dynamic property: JSON [merc entity ids]
const BOARD_RANGE = 24, SEATS = 5;      // driver + 4 passengers

const isPlayer = (e) => e?.typeId === "minecraft:player";
// TW-57: Guilds+ 0.9.18 has no wounded or knocked-out state for guards (checked), so The Wilds uses its own rule: a guard
// at a quarter of his health or less is not fit to man the howdah (he isn't boarded and the tower doesn't count him).
// If Guilds+ later announces "wounded.v1", its guilds_wounded tag counts too.
export const unfit = (m) => { try { const h = m.getComponent("minecraft:health"); if (h && h.currentValue <= h.effectiveMax * 0.25) return true; return m.hasTag("guilds_wounded"); } catch { return true; } };
const isCrewType = (e) => RANGED.has(e?.typeId) || (e?.isValid && e.matches({ families: ["wilds_archer"] }));
const rideable = (b) => b.getComponent("minecraft:rideable");
const ridingOn = (e) => { try { return e.getComponent("minecraft:riding")?.entityRidingOn; } catch { return undefined; } };
const crewOf = (b) => { try { return JSON.parse(b.getDynamicProperty(CREW) ?? "[]"); } catch { return []; } };
/** Wild (0), tamed (0, is_tamed) or with a howdah (variant 1). */
export const hasHowdah = (b) => b.getComponent("minecraft:variant")?.value === 1;
export const isTame = (b) => !!b.getComponent("minecraft:is_tamed");
const setCrew = (b, ids) => b.setDynamicProperty(CREW, ids.length ? JSON.stringify(ids) : undefined);

export function allBeasts() {
  const out = [];
  for (const d of ["overworld", "nether", "the_end"]) { try { out.push(...world.getDimension(d).getEntities({ type: BEAST })); } catch { /* */ } }
  return out;
}

/** A point on the beast, given in its own frame (x right, y up, z forward), in world coordinates. */
function onBeast(beast, ox, oy, oz) {
  const r = (beast.getRotation().y * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), l = beast.location;
  return { x: l.x + ox * c - oz * s, y: l.y + oy, z: l.z + ox * s + oz * c };
}

// TW36-18 (0.0.37): a guard is only put down on checked ground (floor, two open blocks, no lava or fire) within 2 blocks
// of his spot beside the beast; never inside a wall, never over a drop, never on the surface far away.
const besideBeast = (beast, i) => onBeast(beast, i % 2 ? 3 : -3, 0.5, i < 2 ? 0 : -2);
const landingBeside = (beast, i) => { try { return safeNear(beast.dimension, besideBeast(beast, i), 2, false); } catch { return undefined; } };
/** TW36-16: one rule for seating a guard, when boarding and when re-seating after a reload: an archer or crossbowman,
 *  fit, in the beast's dimension, on a beast that has its howdah, hired by its owner or by a player the owner invited. */
export function crewEligible(beast, m) {
  try {
    if (!m?.isValid || !beast?.isValid || !isCrewType(m) || unfit(m) || !hasHowdah(beast) || m.dimension.id !== beast.dimension.id) return false;
    const hirer = m.getTags().find((t) => t.startsWith("ih_merc:"))?.slice(8), owner = ownerOf(beast);
    return !!hirer && (hirer === owner || invites(owner).some((i) => i.id === hirer));
  } catch { return false; }
}

/** Guards climb down. TW-12 (0.0.19): the beast's owner sends down every guard; anyone else only their own guards
 *  (tag ih_merc:<their id>). The crew record drops them at once, so they are never pulled back on (TW-13). */
export function dismountCrew(beast, player) {
  boardRound.set(beast.id, (boardRound.get(beast.id) ?? 0) + 1);            // TW33-27: guards on their way stop
  const rd = rideable(beast), mine = !player || ownerOf(beast) === player.id;
  const crew = rd.getRiders().filter((m) => isCrewType(m) && (mine || m.hasTag(`ih_merc:${player.id}`)));
  const down = [];
  crew.forEach((m, i) => {
    try { rd.ejectRider(m); } catch { /* */ }
    if (ridingOn(m)?.id === beast.id) return;                                  // still aboard: his record stays
    down.push(m.id);
    const at = landingBeside(beast, i); if (at) { try { m.teleport(at); } catch { /* */ } }   // else he stays where the game put him
  });
  const gone = new Set(down);
  setCrew(beast, crewOf(beast).filter((id) => !gone.has(id)));
  if (!player) return;
  if (!crew.length) player.sendMessage("§7None of the guards aboard are yours to send down.");
  else player.sendMessage(down.length === crew.length ? `§7${down.length} guard${down.length === 1 ? "" : "s"} climbed down.` : `§e${down.length} of ${crew.length} guards climbed down; move the Tuskbeast into the open and try again.`);
}

/** The driver's seat (seat 0) is for players only (Director 24 Nov 2026). With a player aboard, a player sits there.
 *  With only guards aboard, an invisible seat keeper holds it, so the guards stay in the howdah. When a rider gets off,
 *  Minecraft slides everyone forward one seat; this puts them back within half a second. */
const KEEPER = "thewilds:seat_keeper";
const isKeeper = (e) => e?.typeId === KEEPER;
const shuffling = new Set();                               // beasts whose riders are being put back in order
function arrange(beast) {
  const rd = rideable(beast), riders = rd.getRiders();
  const players = riders.filter(isPlayer), keepers = riders.filter(isKeeper), others = riders.filter((r) => !isPlayer(r) && !isKeeper(r));
  if (players.length) {
    if (isPlayer(riders[0]) && !keepers.length) return;                        // a player drives: all well
    for (const k of keepers) { try { rd.ejectRider(k); k.remove(); } catch { /* */ } }
    if (isPlayer(riders[0])) return;
  } else if (others.length) {
    if (isKeeper(riders[0]) && keepers.length === 1) return;                   // the keeper holds the driver's seat
    for (const k of keepers.slice(1)) { try { rd.ejectRider(k); k.remove(); } catch { /* */ } }
  } else {
    for (const k of keepers) { try { rd.ejectRider(k); k.remove(); } catch { /* */ } }   // nobody aboard: no keeper
    return;
  }
  let keeper = players.length ? undefined : keepers[0];
  [...players, ...others, ...(keeper ? [keeper] : [])].forEach((r) => { try { rd.ejectRider(r); } catch { /* */ } });
  shuffling.add(beast.id);
  system.runTimeout(guard("reorder", () => {
    shuffling.delete(beast.id);
    if (!beast.isValid) return;
    if (!players.length && !keeper?.isValid) keeper = beast.dimension.spawnEntity(KEEPER, beast.location);
    for (const r of [...players, ...(keeper ? [keeper] : []), ...others]) if (r.isValid) rd.addRider(r);
  }), 2);
}
const playerFirst = arrange;

/** Menu: "Climb aboard with my guards". The player takes a seat (the neck if free), then their own archers and
 *  crossbowmen within 24 blocks fill the free howdah seats. */
// TW33-27 (0.0.34): each guard is committed on his own: the seat, the guard and the rider are checked again when he
// sits, and only his id is merged into the crew record as it is at that moment (never an older copy). Sending guards
// down (or the boarder leaving the beast) cancels guards still on their way (the per-beast boarding round).
const boardRound = new Map();   // beast id -> round number; a new dismount bumps it
export function boardCrew(beast, player) {
  const rd = rideable(beast);
  if (!mayRide(player, beast)) return player.sendMessage(`§eThis Tuskbeast belongs to ${ownerNameOf(beast)}. Ask them to invite you.`);
  if (!hasHowdah(beast)) return player.sendMessage(guildsPresent() ? "§eGuards need a howdah to ride in. Build one from this menu first." : "§eBuild a howdah first: then up to 4 riders fit on its back.");
  if (!rd.getRiders().some((r) => r.id === player.id)) {
    if (rd.getRiders().filter((r) => !isKeeper(r)).length >= SEATS) return player.sendMessage("§eEvery seat is taken.");
    const k = rd.getRiders().find(isKeeper); if (k) { try { rd.ejectRider(k); k.remove(); } catch { /* */ } }
    if (!rd.addRider(player)) return player.sendMessage("§eCould not climb aboard here.");
    playerFirst(beast);
  }
  if (!guildsPresent()) return;
  const free = SEATS - rd.getRiders().filter((r) => !isKeeper(r)).length - (rd.getRiders().some(isPlayer) ? 0 : 1);
  if (free <= 0) return player.sendMessage("§7The howdah is full.");
  const cands = beast.dimension.getEntities({ families: ["ironhome_mercenary"], location: beast.location, maxDistance: BOARD_RANGE })
    .filter((m) => RANGED.has(m.typeId) && m.hasTag(`ih_merc:${player.id}`) && !ridingOn(m) && crewEligible(beast, m))
    .sort((a, b) => dist(a.location, beast.location) - dist(b.location, beast.location))
    .slice(0, free);
  if (!cands.length) return player.sendMessage("§7No archers or crossbowmen of yours within 24 blocks.");
  const round = boardRound.get(beast.id) ?? 0;
  cands.forEach((m, i) => {
    const at = landingBeside(beast, i); if (at) { try { m.teleport(at); } catch { /* */ } }   // no checked spot: seated from where he is
    system.runTimeout(guard("seat", () => {
      if (!m.isValid || !beast.isValid || (boardRound.get(beast.id) ?? 0) !== round) return;   // sent down meanwhile
      if (!player.isValid || !mayRide(player, beast) || !m.hasTag(`ih_merc:${player.id}`) || ridingOn(m) || !crewEligible(beast, m)) return;
      if (ridingOn(player)?.id !== beast.id) return;                                       // TW33-27: the boarder got off meanwhile
      const r = rideable(beast);
      if (r.getRiders().filter((x) => !isKeeper(x)).length >= SEATS) return player.sendMessage(`§e${m.nameTag || "A guard"} found no free seat.`);
      if (r.addRider(m)) { const crew = crewOf(beast); if (!crew.includes(m.id)) { crew.push(m.id); setCrew(beast, crew); } }
      else player.sendMessage(`§e${m.nameTag || "A guard"} could not take a seat.`);
    }), 4 + i);
  });
  player.sendMessage(`§a${cands.length} guard${cands.length === 1 ? "" : "s"} climbing into the howdah.`);
}

// ---- riders: only the owner and invited players; a player drives; crew dropped by a reload climbs back on
// Re-seating only happens in the first 30 s after a beast loads (that is when a reload drops riders). A guard who gets
// off later (the Guilds+ Commander's Horn "Return to posts", a command) leaves the crew for good.
const RESEAT_WINDOW = 200, RESEAT_NEAR = 4, seenAt = new Map();   // TW-13: 10 s, and only guards still beside the beast
system.runInterval(guard("riders", () => {
  each("riders", allBeasts(), (beast) => {
    const rd = rideable(beast);
    if (!isTame(beast)) return;                                              // wild: anyone may try to tame it
    for (const r of rd.getRiders()) {
      if (!isPlayer(r)) continue;
      if (!ownerOf(beast)) claim(beast, r);                                    // tamed with no owner on record
      else if (!mayRide(r, beast)) { rd.ejectRider(r); r.sendMessage(`§eThis Tuskbeast belongs to ${ownerNameOf(beast)}. Ask them to invite you.`); }
    }
    playerFirst(beast);
  });
  for (const d of ["overworld", "nether", "the_end"]) {                       // a seat keeper off its beast has no job
    try { for (const k of world.getDimension(d).getEntities({ type: KEEPER })) if (!ridingOn(k)) k.remove(); } catch { /* */ }
  }
}), 10);
system.runInterval(guard("crew", () => {
  const now = system.currentTick, beasts = allBeasts(), here = new Set(beasts.map((b) => b.id));
  for (const id of seenAt.keys()) if (!here.has(id)) seenAt.delete(id);      // unloaded: fresh again when it loads
  each("crew", beasts, (beast) => {
    if (!seenAt.has(beast.id)) seenAt.set(beast.id, now);
    const fresh = now - seenAt.get(beast.id) <= RESEAT_WINDOW;
    const ids = crewOf(beast); if (!ids.length || shuffling.has(beast.id)) return;
    const rd = rideable(beast), keep = [];
    for (const id of ids) {
      const m = entityById(id);
      if (!m) { keep.push(id); continue; }                                           // unloaded: keep the record
      if (!m.isValid) continue;
      const on = ridingOn(m);
      if (on?.id === beast.id) { keep.push(id); continue; }
      if (fresh && !on && crewEligible(beast, m) && dist(m.location, beast.location) <= RESEAT_NEAR && rd.getRiders().length < SEATS) {
        if (rd.addRider(m)) { keep.push(id); dbg(`re-seated ${m.nameTag || m.typeId} after reload`); }
      }
    }
    if (keep.length !== ids.length) setCrew(beast, keep);
  });
}), 40);

world.afterEvents.entityDie.subscribe(guard("crew.die", (e) => {
  let id; try { id = e.deadEntity.id; } catch { return; }
  for (const b of allBeasts()) { const c = crewOf(b); if (c.includes(id)) setCrew(b, c.filter((x) => x !== id)); }
}), { entityTypes: liveGuardTypes() });   // TW-52: only guards' deaths, not every death in the world

// ---- the howdah tower
export const stats = { nativeShots: 0, towerShots: 0, bolts: 0, boltHits: 0 };
const RANGE = 24, SPREAD = 4, TOWER = [0, 10.1, -0.9];   // top of the howdah roof (9.56 blocks), its middle
const GUN = {                                              // per seated guard
  merc_archer: { every: 30, speed: 2.4, bonus: 0 },
  merc_crossbowman: { every: 50, speed: 3.2, bonus: 2 },
};
const gunOf = (typeId) => GUN[guardKind(typeId)];
const nextShot = new Map();                                // guard id -> tick of his next tower shot
const lastOut = new Map();
const bolts = new Map();                                   // arrow id -> [bonus, tick fired] (the arrow is gone by the hit event)

function takeArrow(beast) {
  const c = beast.getComponent("minecraft:inventory")?.container; if (!c) return false;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (it?.typeId !== "minecraft:arrow") continue;
    if (it.amount > 1) { it.amount -= 1; c.setItem(i, it); } else c.setItem(i, undefined);
    return true;
  }
  return false;
}
// TW34-26 (0.0.35): one rule for every shot (tusk/target.js); The Wilds' own hostile creatures count now.
function clearLine(beast, from, t) {
  const dim = beast.dimension, to = { x: t.location.x, y: t.location.y + 1, z: t.location.z };
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, len = Math.hypot(d.x, d.y, d.z);
  const dir = { x: d.x / len, y: d.y / len, z: d.z / len };
  if (dim.getBlockFromRay(from, dir, { maxDistance: len, includeLiquidBlocks: false, includePassableBlocks: false })) return false;
  try {                                                                        // nobody protected in the way (as far as a ray can tell)
    for (const h of dim.getEntitiesFromRay(from, dir, { maxDistance: len })) {
      const x = h.entity; if (!x?.isValid || x.id === t.id || x.id === beast.id || h.distance > len - 0.5) continue;
      if (rideable(beast).getRiders().some((r) => r.id === x.id)) continue;
      if (!mayShoot(beast, x)) return false;
    }
  } catch { /* */ }
  return true;
}
function towerTarget(beast, from) {
  const dim = beast.dimension, mode = modeOf(beast);
  const q = mode === "attack" ? { location: from, maxDistance: RANGE } : { location: from, maxDistance: RANGE, families: ["monster"] };
  return dim.getEntities(q).filter((x) => mayShoot(beast, x, mode))
    .sort((a, b) => dist(a.location, from) - dist(b.location, from))
    .find((x) => clearLine(beast, from, x));
}
function fire(beast, from, t, shooter, gun) {
  const dim = beast.dimension;
  const aim = { x: t.location.x - from.x, y: t.location.y + 1 - from.y, z: t.location.z - from.z };
  const len = Math.hypot(aim.x, aim.y, aim.z);
  aim.y += len * 0.02;                                                         // arc for gravity
  const n = Math.hypot(aim.x, aim.y, aim.z), dir = { x: aim.x / n, y: aim.y / n, z: aim.z / n };
  const arrow = dim.spawnEntity("minecraft:arrow", { x: from.x + dir.x * 0.6, y: from.y + dir.y * 0.6, z: from.z + dir.z * 0.6 });
  arrow.setDynamicProperty("thewilds:scripted", true); arrow.setDynamicProperty("thewilds:beast", beast.id);   // TW36-02: its rules travel with it
  if (gun.bonus) { bolts.set(arrow.id, [gun.bonus, system.currentTick, beast.id]); stats.bolts++; }
  const pr = arrow.getComponent("minecraft:projectile");
  pr.owner = shooter;                                                          // the guard: friendly-fire guard and Guilds+ know him
  pr.shoot({ x: dir.x * gun.speed, y: dir.y * gun.speed, z: dir.z * gun.speed }, { uncertainty: SPREAD });
  stats.towerShots++;
}
system.runInterval(guard("tower", () => {
  const now = system.currentTick;
  each("tower", allBeasts(), (beast) => {
    const crew = rideable(beast).getRiders().filter((r) => gunOf(r.typeId) && !unfit(r));   // TW-57
    if (!crew.length) return;
    const ready = crew.filter((m) => (nextShot.get(m.id) ?? 0) <= now);
    if (!ready.length) return;
    const from = onBeast(beast, ...TOWER), t = towerTarget(beast, from);
    if (!t || !mayShoot(beast, t)) return;                                       // checked again as it fires
    for (const m of ready) {
      if (!takeArrow(beast)) {
        if (now - (lastOut.get(beast.id) ?? -9999) > 1200) {
          lastOut.set(beast.id, now);
          rideable(beast).getRiders().find(isPlayer)?.sendMessage("§eThe Howdah chest is out of arrows. Open your inventory while driving to fill it.");
        }
        break;
      }
      const gun = gunOf(m.typeId);
      fire(beast, from, t, m, gun);
      nextShot.set(m.id, now + gun.every);
    }
  });
}), 5);
system.runInterval(() => { const old = system.currentTick - 200; for (const [k, v] of bolts) if (v[1] < old) bolts.delete(k); }, 200);
// crossbow bolts hit harder (+2), on top of their faster flight. TW34-27 (0.0.35): only when the bolt's own hit really
// landed (an after-hurt event: a hit that was cancelled by any rule never gets here) on something the beast's mode
// allows, checked again when the extra damage lands half a second later.
world.afterEvents.entityHurt.subscribe(guard("bolt", (e) => {
  let id; try { id = e.damageSource?.damagingProjectile?.id; } catch { return; }
  const b = id && bolts.get(id); if (!b) return;
  bolts.delete(id);
  const hit = e.hurtEntity, src = e.damageSource?.damagingEntity, beast = entityById(b[2]);
  if (!beast?.isValid || !mayShoot(beast, hit)) return;
  // half a second later: a mob ignores most of a second hit inside its 0.5 s hurt cooldown
  system.runTimeout(guard("bolt2", () => {
    if (!hit.isValid || !beast.isValid || !mayShoot(beast, hit)) return;
    hit.applyDamage(b[0], src?.isValid ? { cause: "entityAttack", damagingEntity: src } : { cause: "entityAttack" });
    stats.boltHits++;
  }), 11);
}));

// ---- measurement for the test: count arrows that seated guards still fire themselves (their own attacks)
world.afterEvents.entitySpawn.subscribe(guard("shotcount", (e) => {
  const a = e.entity;
  if (a?.typeId !== "minecraft:arrow") return;
  system.run(guard("shotcount2", () => {
    if (!a.isValid || a.getDynamicProperty("thewilds:scripted")) return;
    const owner = a.getComponent("minecraft:projectile")?.owner;
    if (!owner || !isCrewType(owner) || ridingOn(owner)?.typeId !== BEAST) return;
    stats.nativeShots++;
  }));
}));

/** Server test hook: seat an owner's ranged mercenaries on a beast with no player present. Returns the number seated. */
export function testSeat(beast, ownerId) {
  const rd = rideable(beast), crew = crewOf(beast);
  const cands = beast.dimension.getEntities({ families: ["ironhome_mercenary"], location: beast.location, maxDistance: BOARD_RANGE })
    .filter((m) => RANGED.has(m.typeId) && m.hasTag(`ih_merc:${ownerId}`) && !ridingOn(m));
  let n = 0;
  for (const m of cands) {
    if (rd.getRiders().length >= SEATS - 1) break;
    if (rd.addRider(m)) { n++; crew.push(m.id); }
  }
  setCrew(beast, crew);
  return n;
}
/** Server test hook: where the tower and the seats are, in world coordinates. */
export function towerReport(beast) {
  const f = (v) => `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.z.toFixed(1)}`;
  return `beast ${f(beast.location)} yaw ${beast.getRotation().y.toFixed(0)}, tower ${f(onBeast(beast, ...TOWER))}, head side ${f(onBeast(beast, 0, 0, 4))}`;
}
export function seatReport() {
  return allBeasts().map((b) => {
    const rs = rideable(b).getRiders().map((r) => (isPlayer(r) ? r.name : r.nameTag || r.typeId));
    return `Tuskbeast at ${Math.floor(b.location.x)} ${Math.floor(b.location.y)} ${Math.floor(b.location.z)}: seats [${rs.join(", ")}], crew record ${crewOf(b).length}, owner ${ownerNameOf(b)}`;
  });
}

// TW-50: forget guards and beasts that are gone, so these maps don't grow through a long Realm session
system.runInterval(guard("tusk.tidy", () => {
  for (const m of [nextShot, lastOut, boardRound]) for (const id of m.keys()) if (!entityById(id)?.isValid) m.delete(id);
}), 1200);
