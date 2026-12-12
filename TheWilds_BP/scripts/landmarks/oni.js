// The Oni Cairn trial (0.0.34; master §18.4, handoff Part II section 4). First-pass numbers from the handoff.
//   Calm: paces under its cherry trees, can't be hurt, warns players within 10 blocks (landmarks/beings.js).
//   Challenge: tap it holding an amethyst shard and confirm: the shard is spent (once, when the trial really starts).
//     Other players join by tapping it and confirming (before or during the trial, within 32 blocks).
//   Trial: 240 HP, boss bar, its arena is 32 blocks around where it lives (it never chases beyond). Only participants
//     can hurt it and only participants are attacked. At least 1 s between attacks; one hit per attack per target.
//     Above 60%: kanabo sweep (6 HP within 4, 1 s tell, 3 s cooldown), kanabo slam (10 HP within 3, 1.5 s tell, 5 s).
//     60% to 25%: also a petal volley (4 HP to each participant in sight within 14, 1 s tell, 5 s).
//     25% and below: also a petal ring (8 HP and a push within 6, 1.5 s tell, 7 s).
//     If every participant is dead, gone or outside the arena for 30 s, the trial resets (full health, calm again; the
//     shard stays spent, no reward).
//   Defeat: it never dies. The blow that would finish it is stopped at 1 HP; it sheathes its kanabo and rests for good
//     (dormant). Exactly ONE Oni Heart, to the challenger if online, else the first participant who hurt it. It is never
//     dropped on the ground: a full inventory or an offline winner keeps it owed until there is room (core/txn.js giveKept).
// 0.0.35 (QA TW34-02/15): only a participant who is alive and inside the arena (32 blocks of its home, same dimension)
//   can hurt it, by hand or by their own arrow; each trial has its start time as its id, so a late defeat or contributor
//   note from an older trial is ignored. The trial remembers when it was last watched (seen); one that comes back after
//   being unloaded longer than the reset time is reset before anything else happens.
// State lives on the Oni itself (dynamic properties), so it survives saving, unloading and restarts.
import { world, system, ItemStack, MolangVariableMap } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dist, dbg, sfx } from "../core/util.js";
import { registerFighter, engage, disengage, fighting, play } from "../core/fight.js";
import { pay, giveKept } from "../core/txn.js";
import { onDamage } from "../core/damage.js";

const ONI = "thewilds:oni_cairn", SHARD = "minecraft:amethyst_shard", ARENA = 32, RESET_MS = 30000;
export const oniStats = { started: 0, joined: 0, resets: 0, defeated: 0, hearts: 0, blocked: 0 };
const getJ = (e, k, d) => { try { const v = e.getDynamicProperty(k); return v === undefined ? d : JSON.parse(v); } catch { return d; } };
const setJ = (e, k, v) => { try { e.setDynamicProperty(k, v === undefined ? undefined : JSON.stringify(v)); } catch { /* */ } };
export const oniState = (e) => getJ(e, "thewilds:oni", { s: "calm" });
const save = (e, st) => setJ(e, "thewilds:oni", st);
const anchorOf = (e) => { let a = getJ(e, "thewilds:anchor", null); if (!a) { a = { x: e.location.x, y: e.location.y, z: e.location.z }; setJ(e, "thewilds:anchor", a); } return a; };
const anchorRead = (e) => getJ(e, "thewilds:anchor", null) ?? e.location;     // read-only (safe inside a before event)
const frac = (e) => { try { const h = e.getComponent("minecraft:health"); return h.currentValue / h.effectiveMax; } catch { return 1; } };
const online = (id) => world.getAllPlayers().find((p) => p.id === id);
const inArena = (e, p) => { try { return p.isValid && p.dimension.id === e.dimension.id && dist(p.location, anchorRead(e)) <= ARENA; } catch { return false; } };
/** TW34-15: a trial that was not watched (unloaded) for longer than the reset time is over. Returns true if it reset. */
function stale(e) {
  const st = oniState(e); if (st.s !== "trial") return false;
  const last = st.seen ?? st.t ?? 0;
  if (Date.now() - last <= RESET_MS) return false;
  reset(e, "unloaded too long"); return true;
}
const alive = (p) => { try { return p.getComponent("minecraft:health").currentValue > 0; } catch { return false; } };
const isPart = (e, p) => p?.typeId === "minecraft:player" && (oniState(e).p ?? []).includes(p.id);

// ---- interaction: challenge, join, or a word about its state
world.afterEvents.entityLoad.subscribe(guard("oni.load", (ev) => { if (ev.entity?.typeId === ONI) stale(ev.entity); }));
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  if (ev.target?.typeId !== ONI) return;
  ev.cancel = true;
  const p = ev.player, e = ev.target, slot = p.selectedSlotIndex, holding = ev.itemStack?.typeId;
  system.run(guard("oni.tap", () => tap(p, e, slot, holding).catch(() => {})));
});
async function tap(p, e, slot, holding) {
  stale(e);
  const st = oniState(e);
  if (st.s === "dormant") return p.sendMessage("§7The Oni Cairn rests, its kanabo sheathed. Its heart has already been given.");
  if (st.s === "trial") {
    if (isPart(e, p)) return p.sendMessage("§7You are already in this trial.");
    const r = await new ActionFormData().title("Oni Cairn").body("A trial is under way. Join it? The guardian will fight you too.").button("§cJoin the trial").button("Not now").show(p);
    if (r.canceled || r.selection !== 0) return;
    const now = oniState(e);
    if (!e.isValid || stale(e) || now.s !== "trial" || !inArena(e, p)) return p.sendMessage("§7The trial is over, or you are too far away.");
    if (!now.p.includes(p.id)) { now.p.push(p.id); save(e, now); oniStats.joined++; }
    return p.sendMessage("§cYou join the trial!");
  }
  if (holding !== SHARD) return p.sendMessage("§7The guardian watches you. §dOffer it an amethyst shard§7 to challenge it.");
  const r = await new ActionFormData().title("Oni Cairn").body("Offer an amethyst shard to challenge the guardian?\n\nThe shard is spent. Friends can join by tapping it. If everyone falls or leaves, the trial ends and you can try again with another shard.")
    .button("§cChallenge it").button("Not now").show(p);
  if (r.canceled || r.selection !== 0) return;
  // checked again now: still calm, still close, the shard still in that slot
  if (!e.isValid || oniState(e).s !== "calm" || !p.isValid || p.dimension.id !== e.dimension.id || dist(p.location, e.location) > 10) return p.sendMessage("§7You can't challenge it right now.");
  if (!pay(p, slot, SHARD, 1)) return p.sendMessage("§eHold the amethyst shard in your hand to offer it.");
  start(e, p);
}
function start(e, p) {
  anchorOf(e);
  save(e, { s: "trial", c: p.id, cn: p.name, p: [p.id], hit: [], t: Date.now(), seen: Date.now(), away: 0 });
  try { e.triggerEvent("thewilds:trial"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "tree_warning"); sfx(e.dimension, "wilds.oni_cairn.challenge", e.location);
  oniStats.started++;
  p.sendMessage("§cThe Oni Cairn draws its kanabo. The trial begins!");
  dbg(`oni trial started by ${p.name}`);
}
function reset(e, why) {
  const st = oniState(e);
  save(e, { s: "calm" }); disengage(e);
  try { e.triggerEvent("thewilds:calm"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "sheathe");
  for (const id of st.p ?? []) online(id)?.sendMessage("§7The Oni Cairn lowers its kanabo. The trial is over: the guardian waits for a new challenge.");
  oniStats.resets++; dbg(`oni reset: ${why}`);
}
function defeat(e, tok) {
  const st = oniState(e); if (st.s !== "trial" || (tok !== undefined && st.t !== tok)) return;
  st.s = "dormant"; st.won = Date.now();
  const winner = online(st.c) ?? (st.hit ?? []).map(online).find((x) => x && inArena(e, x));
  const to = winner?.id ?? st.c;
  st.heartTo = to; save(e, st);                                           // record first: one heart, ever
  disengage(e);
  try { e.triggerEvent("thewilds:dormant"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "sheathe"); sfx(e.dimension, "wilds.oni_cairn.defeat", e.location);
  const heart = new ItemStack("thewilds:oni_heart", 1);
  const where = giveKept(winner ?? { isValid: false }, heart, to);
  oniStats.defeated++; oniStats.hearts++;
  const who = winner?.name ?? st.cn;
  const msg = where === "inventory" ? `${who} receives the Oni Heart.` : winner ? `${who}'s Oni Heart waits until there is room in their inventory.` : `${who} will receive the Oni Heart when they return.`;
  for (const id of st.p) online(id)?.sendMessage(`§6The Oni Cairn sheathes its kanabo and bows. ${msg}`);
}

// ---- only participants can hurt it (gate); the finishing blow, on the final number after every armour and weapon
// bonus, becomes its defeat (final stage, TW36-09)
onDamage("gate", "oni.participants", (ev) => {
  const e = ev.hurtEntity; if (e?.typeId !== ONI) return;
  const st = oniState(e);
  if (st.s !== "trial") { ev.cancel = true; return; }
  // TW34-02: a participant, alive, in this dimension and inside the arena (their arrows count as theirs); TW34-15: not stale
  const a = ev.damageSource?.damagingEntity;
  if (!isPart(e, a) || !alive(a) || !inArena(e, a) || Date.now() - (st.seen ?? st.t ?? 0) > RESET_MS) { ev.cancel = true; oniStats.blocked++; }
});
onDamage("final", "oni.defeat", (ev) => {
  const e = ev.hurtEntity; if (e?.typeId !== ONI) return;
  const st = oniState(e), a = ev.damageSource?.damagingEntity; if (st.s !== "trial" || !a) return;
  let hp = 0; try { hp = e.getComponent("minecraft:health").currentValue; } catch { /* */ }
  const tok = st.t, aid = a.id;
  if (!(st.hit ?? []).includes(aid)) system.run(() => { const n = oniState(e); if (n.s === "trial" && n.t === tok && !n.hit.includes(aid)) { n.hit.push(aid); save(e, n); } });
  if (hp - ev.damage <= 1) { ev.cancel = true; system.run(guard("oni.defeat", () => { const n = oniState(e); if (n.s !== "trial" || n.t !== tok) return; try { e.getComponent("minecraft:health").setCurrentValue(1); } catch { /* */ } defeat(e, tok); })); }
});

// ---- the fight
// petals: Codex's thewilds:oni_petals (0.0.34 delivery). The ring: once at the Oni (40 petals out to 6 blocks in 1.5 s).
// The volley: once per target, aimed at it (variable.wilds_volley, wilds_targets, wilds_dx/dy/dz).
const petalRing = (e) => { try { e.dimension.spawnParticle("thewilds:oni_petals", { x: e.location.x, y: e.location.y + 1.5, z: e.location.z }); } catch { /* */ } };
function petalVolley(e, targets) {
  for (const p of targets) {
    try {
      const d = { x: p.location.x - e.location.x, y: p.location.y + 1 - (e.location.y + 2), z: p.location.z - e.location.z }, n = Math.hypot(d.x, d.y, d.z) || 1, m = new MolangVariableMap();
      m.setFloat("variable.wilds_volley", 1); m.setFloat("variable.wilds_targets", targets.length);
      m.setFloat("variable.wilds_dx", d.x / n); m.setFloat("variable.wilds_dy", d.y / n); m.setFloat("variable.wilds_dz", d.z / n);
      e.dimension.spawnParticle("thewilds:oni_petals", { x: e.location.x, y: e.location.y + 2, z: e.location.z }, m);
    } catch { /* */ }
  }
}
const phase = (e) => { const f = frac(e); return f > 0.6 ? 1 : f > 0.25 ? 2 : 3; };
registerFighter(ONI, {
  sp: "oni_cairn", retaliate: false, leash: ARENA + 8, forgetMs: 20000, push: 0.14,
  allow: (e, t) => isPart(e, t) && inArena(e, t),
  areaValid: (e, x) => isPart(e, x) && inArena(e, x),
  attacks: [
    { name: "ring", clip: "petal_ring", reach: 6, area: 6, hit: 30, recover: 50, cd: 140, dmg: 8, knock: [1.4, 0.45], when: (e) => phase(e) === 3,
      startSfx: "wilds.oni_cairn.petals", start: (e) => petalRing(e) },
    { name: "slam", clip: "kanabo_slam", reach: 3, area: 3, hit: 30, recover: 48, cd: 100, dmg: 10, knock: [0.8, 0.3], sfx: "wilds.oni_cairn.slam" },
    { name: "sweep", clip: "kanabo_sweep", reach: 4, area: 4, hit: 20, recover: 34, cd: 60, dmg: 6, knock: [0.9, 0.25], startSfx: "wilds.oni_cairn.sweep" },
    { name: "volley", clip: "petal_volley", reach: 14, area: 14, hit: 20, recover: 52, cd: 100, dmg: 4, when: (e, t) => phase(e) >= 2 && dist(e.location, t.location) > 4,
      startSfx: "wilds.oni_cairn.petals", start: (e) => petalVolley(e, world.getAllPlayers().filter((p) => isPart(e, p) && inArena(e, p))) },
  ],
  move: (e, t) => {
    const a = anchorOf(e), toward = dist(t.location, a) <= ARENA ? t.location : a;
    const dx = toward.x - e.location.x, dz = toward.z - e.location.z, n = Math.hypot(dx, dz) || 1;
    if (n > 2.5) try { e.applyImpulse({ x: (dx / n) * 0.14, y: 0, z: (dz / n) * 0.14 }); } catch { /* */ }
  },
});
system.runInterval(guard("oni.trial", () => {
  for (const d of ["overworld", "nether", "the_end"]) {
    let list; try { list = world.getDimension(d).getEntities({ type: ONI }); } catch { continue; }
    for (const e of list) {
      if (stale(e)) continue;                                                  // TW34-15: came back after too long away
      const st = oniState(e); if (st.s !== "trial") continue;
      const nowMs = Date.now(); if (nowMs - (st.seen ?? 0) > 2000) { st.seen = nowMs; save(e, st); }
      const a = anchorOf(e);
      if (dist(e.location, a) > ARENA - 4) { try { e.teleport({ x: a.x, y: a.y, z: a.z }, { facingLocation: e.location }); } catch { /* */ } }   // never leaves its arena
      const here = st.p.map(online).filter((p) => p && alive(p) && inArena(e, p));
      if (!here.length) { st.away = st.away || Date.now(); save(e, st); if (Date.now() - st.away >= RESET_MS) reset(e, "everyone gone"); continue; }
      if (st.away) { st.away = 0; save(e, st); }
      if (!fighting(e)) { const near = here.sort((x, y) => dist(x.location, e.location) - dist(y.location, e.location))[0]; engage(e, near); }
    }
  }
}), 10);
/** Test hooks: start a trial for a stand-in, add a participant, finish it. */
export function testOni(e, p, what) {
  if (what === "start") { start(e, p); return JSON.stringify(oniState(e)); }
  if (what === "join") { const st = oniState(e); st.p.push(p.id); save(e, st); return JSON.stringify(st); }
  if (what === "defeat") { defeat(e); return JSON.stringify(oniState(e)); }
  if (what === "reset") { reset(e, "test"); return JSON.stringify(oniState(e)); }
  return `${JSON.stringify(oniState(e))} hp ${e.getComponent("minecraft:health")?.currentValue} skin ${e.getComponent("minecraft:skin_id")?.value} ${JSON.stringify(oniStats)}`;
}
