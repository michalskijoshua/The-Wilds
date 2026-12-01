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
//     (dormant). Exactly ONE Oni Heart, to the challenger if online, else the first participant who hurt it; a full
//     inventory drops it at their feet, an offline winner gets it when they next join (core/txn.js give). Never again.
// State lives on the Oni itself (dynamic properties), so it survives saving, unloading and restarts.
import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dist, dbg, sfx } from "../core/util.js";
import { registerFighter, engage, disengage, fighting, play } from "../core/fight.js";
import { pay, give } from "../core/txn.js";

const ONI = "wilds:oni_cairn", SHARD = "minecraft:amethyst_shard", ARENA = 32, RESET_MS = 30000;
export const oniStats = { started: 0, joined: 0, resets: 0, defeated: 0, hearts: 0, blocked: 0 };
const getJ = (e, k, d) => { try { const v = e.getDynamicProperty(k); return v === undefined ? d : JSON.parse(v); } catch { return d; } };
const setJ = (e, k, v) => { try { e.setDynamicProperty(k, v === undefined ? undefined : JSON.stringify(v)); } catch { /* */ } };
export const oniState = (e) => getJ(e, "wilds:oni", { s: "calm" });
const save = (e, st) => setJ(e, "wilds:oni", st);
const anchorOf = (e) => { let a = getJ(e, "wilds:anchor", null); if (!a) { a = { x: e.location.x, y: e.location.y, z: e.location.z }; setJ(e, "wilds:anchor", a); } return a; };
const frac = (e) => { try { const h = e.getComponent("minecraft:health"); return h.currentValue / h.effectiveMax; } catch { return 1; } };
const online = (id) => world.getAllPlayers().find((p) => p.id === id);
const inArena = (e, p) => { try { return p.isValid && p.dimension.id === e.dimension.id && dist(p.location, anchorOf(e)) <= ARENA; } catch { return false; } };
const alive = (p) => { try { return p.getComponent("minecraft:health").currentValue > 0; } catch { return false; } };
const isPart = (e, p) => p?.typeId === "minecraft:player" && (oniState(e).p ?? []).includes(p.id);

// ---- interaction: challenge, join, or a word about its state
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  if (ev.target?.typeId !== ONI) return;
  ev.cancel = true;
  const p = ev.player, e = ev.target, slot = p.selectedSlotIndex, holding = ev.itemStack?.typeId;
  system.run(guard("oni.tap", () => tap(p, e, slot, holding).catch(() => {})));
});
async function tap(p, e, slot, holding) {
  const st = oniState(e);
  if (st.s === "dormant") return p.sendMessage("§7The Oni Cairn rests, its kanabo sheathed. Its heart has already been given.");
  if (st.s === "trial") {
    if (isPart(e, p)) return p.sendMessage("§7You are already in this trial.");
    const r = await new ActionFormData().title("Oni Cairn").body("A trial is under way. Join it? The guardian will fight you too.").button("§cJoin the trial").button("Not now").show(p);
    if (r.canceled || r.selection !== 0) return;
    const now = oniState(e);
    if (!e.isValid || now.s !== "trial" || !inArena(e, p)) return p.sendMessage("§7The trial is over, or you are too far away.");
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
  save(e, { s: "trial", c: p.id, cn: p.name, p: [p.id], hit: [], t: Date.now(), away: 0 });
  try { e.triggerEvent("wilds:trial"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "tree_warning"); sfx(e.dimension, "mob.ravager.roar", e.location);
  oniStats.started++;
  p.sendMessage("§cThe Oni Cairn draws its kanabo. The trial begins!");
  dbg(`oni trial started by ${p.name}`);
}
function reset(e, why) {
  const st = oniState(e);
  save(e, { s: "calm" }); disengage(e);
  try { e.triggerEvent("wilds:calm"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "sheathe");
  for (const id of st.p ?? []) online(id)?.sendMessage("§7The Oni Cairn lowers its kanabo. The trial is over: the guardian waits for a new challenge.");
  oniStats.resets++; dbg(`oni reset: ${why}`);
}
function defeat(e) {
  const st = oniState(e); if (st.s !== "trial") return;
  st.s = "dormant"; st.won = Date.now();
  const winner = online(st.c) ?? (st.hit ?? []).map(online).find((x) => x && inArena(e, x));
  const to = winner?.id ?? st.c;
  st.heartTo = to; save(e, st);                                           // record first: one heart, ever
  disengage(e);
  try { e.triggerEvent("wilds:dormant"); e.getComponent("minecraft:health").resetToMaxValue(); } catch { /* */ }
  play(e, "oni_cairn", "sheathe");
  const heart = new ItemStack("wilds:oni_heart", 1);
  if (winner) give(winner, heart); else give({ isValid: false, id: to }, heart, undefined, to);
  oniStats.defeated++; oniStats.hearts++;
  for (const id of st.p) online(id)?.sendMessage(`§6The Oni Cairn sheathes its kanabo and bows. ${winner ? `${winner.name} receives` : `${st.cn} will receive`} the Oni Heart.`);
}

// ---- only participants can hurt it; the finishing blow is stopped
world.beforeEvents.entityHurt.subscribe((ev) => {
  const e = ev.hurtEntity; if (e?.typeId !== ONI) return;
  const st = oniState(e);
  if (st.s !== "trial") { ev.cancel = true; return; }
  const a = ev.damageSource?.damagingEntity;
  if (!isPart(e, a)) { ev.cancel = true; oniStats.blocked++; return; }
  let hp = 0; try { hp = e.getComponent("minecraft:health").currentValue; } catch { /* */ }
  if (!(st.hit ?? []).includes(a.id)) system.run(() => { const n = oniState(e); if (n.s === "trial" && !n.hit.includes(a.id)) { n.hit.push(a.id); save(e, n); } });
  if (hp - ev.damage <= 1) { ev.cancel = true; system.run(guard("oni.defeat", () => { try { e.getComponent("minecraft:health").setCurrentValue(1); } catch { /* */ } defeat(e); })); }
});

// ---- the fight
// petals: vanilla particles until Codex's petal effect arrives (Codex handoff, OPTIONAL)
const petals = (e, r, n = 16) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; try { e.dimension.spawnParticle("minecraft:crop_growth_emitter", { x: e.location.x + Math.cos(a) * r, y: e.location.y + 1.5, z: e.location.z + Math.sin(a) * r }); } catch { /* */ } } };
const phase = (e) => { const f = frac(e); return f > 0.6 ? 1 : f > 0.25 ? 2 : 3; };
registerFighter(ONI, {
  sp: "oni_cairn", retaliate: false, leash: ARENA + 8, forgetMs: 20000, push: 0.14,
  allow: (e, t) => isPart(e, t) && inArena(e, t),
  areaValid: (e, x) => isPart(e, x) && inArena(e, x),
  attacks: [
    { name: "ring", clip: "petal_ring", reach: 6, area: 6, hit: 30, recover: 50, cd: 140, dmg: 8, knock: [1.4, 0.45], when: (e) => phase(e) === 3,
      start: (e) => petals(e, 2, 12), after: (e) => { petals(e, 3, 20); petals(e, 6, 28); } },
    { name: "slam", clip: "kanabo_slam", reach: 3, area: 3, hit: 30, recover: 48, cd: 100, dmg: 10, knock: [0.8, 0.3] },
    { name: "sweep", clip: "kanabo_sweep", reach: 4, area: 4, hit: 20, recover: 34, cd: 60, dmg: 6, knock: [0.9, 0.25] },
    { name: "volley", clip: "petal_volley", reach: 14, area: 14, hit: 20, recover: 52, cd: 100, dmg: 4, when: (e, t) => phase(e) >= 2 && dist(e.location, t.location) > 4,
      after: (e) => { for (const p of world.getAllPlayers()) if (isPart(e, p) && inArena(e, p)) { try { e.dimension.spawnParticle("minecraft:critical_hit_emitter", { x: p.location.x, y: p.location.y + 1, z: p.location.z }); } catch { /* */ } } } },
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
      const st = oniState(e); if (st.s !== "trial") continue;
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
