// Frost Lynx (0.0.14, Batch C, Director 24 Nov 2026).
//   Wild: native spawn rule (0.0.24) in taiga, snowy taiga, grove, snowy plains and windswept forest; 1-2 at a time.
//         Three coats by biome: Snow White (snow), Silver (both), Copperwood (summer coat, never in snow). Flees players (at 11
//         blocks; 4 when you sneak; a sneaking player holding raw meat is not feared). Never fights back. Hunts
//         rabbits, chickens and Bloomlings at dusk and night (entity file).
//   Taming: raw meat (beef, porkchop, mutton, chicken, rabbit), about 1 in 3 per feed (vanilla tameable). The tamer owns it.
//   Tamed: tap with an empty hand for Follow / Stay / Wander. Defends its owner. Does not hunt. Raw meat from its owner
//         = a random trick (and a little health).
//   Drops Fur. Not cageable.
// Animations started from here (Entity.playAnimation), never from client conditions: pin_and_bite when it bites,
// sniff/eat while being tamed, taming_nuzzle when tamed, the tricks.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dbg, sfx, dist } from "./core/util.js";
import { entityById } from "./core/util.js";
import { near, lock, unlock, pay } from "./core/txn.js";
import { registerCompanion, isDown, healDown, note } from "./companions.js";
import { squareTaken } from "./core/spawner.js";

const LYNX = "thewilds:frost_lynx";
export const MEAT = ["minecraft:beef", "minecraft:porkchop", "minecraft:mutton", "minecraft:chicken", "minecraft:rabbit"];
export const TRICKS = ["trick_spin", "trick_offer_paw", "listen_and_peek", "hide"];   // "hide": slip into hiding, stay hidden, pop out (0.0.31)
registerCompanion("thewilds:frost_lynx", { name: "Frost Lynx", food: ["minecraft:beef", "minecraft:porkchop", "minecraft:mutton", "minecraft:chicken", "minecraft:rabbit"],
  foodName: "raw meat", heal: 4, recoverAt: 10, downEvent: "thewilds:down", upEvent: "thewilds:up", modeEvent: (m) => `thewilds:mode_${m}`,
  coat: (e) => e.getComponent("minecraft:variant")?.value ?? 0 });
export const lynxStats = { tamed: 0, tricks: 0, bites: 0, anims: 0 };
const anim = (e, clip) => {
  const name = `animation.wilds_frost_lynx.${clip}`;
  try { e.playAnimation(name, { blendOutTime: 0.2 }); lynxStats.anims++; return true; } catch { /* */ }
  try { e.runCommand(`playanimation @s ${name} default 0.2`); lynxStats.anims++; return true; } catch { return false; }
};
const tameOf = (e) => e.getComponent("minecraft:tameable");
const ownerId = (e) => { try { return e.getDynamicProperty("thewilds:owner"); } catch { return undefined; } };   // TW-59: the recorded tamer only
const isTamed = (e) => !!e.getComponent("minecraft:is_tamed");

// 0.0.24: wild lynxes come from the native spawn rule (spawn_rules/frost_lynx.json), not the one-per-square spawner.
// Coat is picked at spawn from the biome (entity file): Snow White (snow only), Silver (anywhere), Copperwood (no snow).
export const COATS = ["Silver", "Snow White", "Copperwood"];
export const coatOf = (e) => COATS[e.getComponent("minecraft:variant")?.value ?? 0] ?? "Silver";

// tamed: remember the owner (also for players who are offline) and greet.
// TW-59 (0.0.26): the owner is the player the game itself recorded as the tamer. The taming component lives in its own
// group (thewilds:tameable) that taming does not remove, so it can still be read here; then it is removed. Only if the
// game has no tamer, a single feeder in the last 2 seconds counts. Never the nearest player: unknown stays unowned.
const feeders = new Map();     // lynx id -> Map(player id -> tick)
world.afterEvents.dataDrivenEntityTrigger.subscribe(guard("lynx.tame", (e) => {
  const l = e.entity; if (!l?.isValid) return;
  let pid; try { pid = tameOf(l)?.tamedToPlayerId; } catch { /* */ }
  if (!pid) {
    const recent = [...(feeders.get(l.id) ?? new Map())].filter(([, t]) => system.currentTick - t <= 40).map(([id]) => id);
    if (recent.length === 1) pid = recent[0];
  }
  feeders.delete(l.id);
  try { l.triggerEvent("thewilds:tame_done"); } catch { /* */ }
  const p = pid && world.getAllPlayers().find((x) => x.id === pid);
  if (pid) { l.setDynamicProperty("thewilds:owner", pid); if (p) l.setDynamicProperty("thewilds:owner_name", p.name); l.setDynamicProperty("thewilds:mode", "follow"); p?.sendMessage("§aThe Frost Lynx trusts you now! Tap it with an empty hand to tell it to Follow, Stay or Wander."); }
  else { l.setDynamicProperty("thewilds:owner_unresolved", true); dbg("lynx tamed but the tamer is unknown: left unowned"); }
  anim(l, "taming_nuzzle"); lynxStats.tamed++;
  note(l);                                                 // into the companion registry
  squareTaken(l);
}), { entityTypes: [LYNX], eventTypes: ["thewilds:on_tame"] });
// ---- Phase II: injured wild Lynx rescue (0.0.30, master section 2; numbers are first-pass tuning)
// About 1 in 12 naturally spawned wild lynxes is injured (decided once, at spawn, by the entity file: group
// thewilds:injured, skin_id 3). It starts at RESCUE.startHp, rests and limps (slow), can't hunt, and doesn't heal on its
// own. Raw meat heals it RESCUE.heal per piece (paid like any exchange: exact, refunded on failure). When it reaches
// RESCUE.bondAt it bonds with the player whose meat got it there, through the game's own taming (so ownership is the
// game's record, TW-59). Hurting a healthy wild lynx never makes it "injured": the state only comes from spawning.
// It is not the tamed knocked-out state. Ordinary taming of healthy lynxes is unchanged.
export const RESCUE = { startHp: 4, heal: 4, bondAt: 12 };
const isInjured = (l) => { try { return !isTamed(l) && l.getComponent("minecraft:skin_id")?.value === 3; } catch { return false; } };
world.afterEvents.entitySpawn.subscribe(guard("lynx.injured", (e) => {
  const l = e.entity; if (l?.typeId !== LYNX) return;
  system.runTimeout(() => {
    if (!l.isValid || !isInjured(l) || l.getDynamicProperty("thewilds:injured_at")) return;
    l.setDynamicProperty("thewilds:injured_at", Date.now());
    try { l.getComponent("minecraft:health").setCurrentValue(RESCUE.startHp); } catch { /* */ }
    dbg(`an injured Frost Lynx appeared at ${Math.floor(l.location.x)} ${Math.floor(l.location.z)}`);
  }, 2);
}));
function rescueFeed(p, l, slot, item) {
  if (!l.isValid || !isInjured(l) || !near(p, l, 6) || !lock(l)) return;
  try {
    const refund = pay(p, slot, item, 1); if (!refund) return;
    const h = l.getComponent("minecraft:health"); if (!h) { refund(); return; }
    h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + RESCUE.heal));
    anim(l, "eat_treat"); sfx(l.dimension, "wilds.frost_lynx.eat", l.location);
    try { l.dimension.spawnParticle("minecraft:heart_particle", { x: l.location.x, y: l.location.y + 1, z: l.location.z }); } catch { /* */ }
    if (h.currentValue >= RESCUE.bondAt) {
      let ok = false; try { ok = l.getComponent("minecraft:tameable")?.tame(p) !== false; } catch { ok = false; }
      if (ok) { lynxStats.rescued = (lynxStats.rescued ?? 0) + 1; p.sendMessage("§aThe Frost Lynx is back on its feet, and it has chosen you. It will follow you now."); }
      else p.sendMessage("§eIt feels better, but it isn't ready to trust anyone yet.");
    } else p.sendMessage(`§7It eats gratefully. (${Math.round(h.currentValue)}/${RESCUE.bondAt} to recover)`);
  } finally { unlock(l); }
}
/** Test hook: one rescue feeding as if `p` fed raw beef. */
export function testRescueFeed(p, l) {
  if (!isInjured(l)) return "not injured";
  const h = l.getComponent("minecraft:health"); h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + RESCUE.heal));
  if (h.currentValue >= RESCUE.bondAt) { l.triggerEvent("thewilds:on_tame"); return `recovered at ${h.currentValue}`; }
  return `healed to ${h.currentValue}`;
}
export const lynxInjured = (l) => isInjured(l);

export function setMode(l, mode) {
  endHide(l, false);                                         // TW34-29: a new order ends a hiding trick first
  l.setDynamicProperty("thewilds:mode", mode);
  if (isDown(l)) return;                                     // knocked out: it takes the mode when it gets up
  if (mode === "wander") {                                   // TW-32: home = where it is now (the entity file's home radius is 12)
    const h = l.location; l.setDynamicProperty("thewilds:home", JSON.stringify({ dim: l.dimension.id, x: Math.floor(h.x), y: Math.floor(h.y), z: Math.floor(h.z) }));
  }
  l.triggerEvent(`thewilds:mode_${mode}`);
  if (mode === "stay") anim(l, "sit_down");
  note(l);
}
async function menu(p, l) {
  const cur = l.getDynamicProperty("thewilds:mode") ?? "follow";
  const f = new ActionFormData().title("Frost Lynx").body(`Now: ${cur === "follow" ? "following you" : cur === "stay" ? "staying put" : "wandering"}.\nRaw meat makes it do a trick.`)
    .button("§2Follow§r\n§8Walks with you").button("§6Stay§r\n§8Sits right here").button("§9Wander§r\n§8Roams nearby");
  const r = await f.show(p);
  if (r.canceled || r.selection === undefined || !near(p, l, 12) || ownerId(l) !== p.id) return;   // still valid when it closes
  setMode(l, ["follow", "stay", "wander"][r.selection]);
}
// The hiding trick (Director 30 Nov 2026: hiding is a trick): slip_into_hiding (1.33 s, holds), hidden_idle for about
// 3 s, then emerge_from_hiding. Purely a show: it isn't invisible or safe while hidden, and it doesn't move.
// TW33-20 (0.0.34): while hiding it holds still (the stay group, its saved mode untouched) and no other trick starts;
// afterwards its own mode comes back. Getting hurt or knocked out ends the trick at once.
// TW34-29 (0.0.35): the trick is also marked on the lynx (thewilds:hiding_until), so a lynx saved, unloaded or reloaded
// mid-trick is put back in its own saved mode the next time it is seen (deliberate Stay and knocked out are kept).
const hiding = new Map();   // lynx id -> run ids
function endHide(l, emerge) {
  const h = hiding.get(l.id); if (!h) return;
  hiding.delete(l.id); for (const r of h) system.clearRun(r);
  if (!l.isValid) return;
  try { l.setDynamicProperty("thewilds:hiding_until", undefined); } catch { /* */ }
  if (emerge && !isDown(l)) anim(l, "emerge_from_hiding");
  if (!isDown(l)) { try { l.triggerEvent(`thewilds:mode_${l.getDynamicProperty("thewilds:mode") ?? "follow"}`); } catch { /* */ } }
}
function hideTrick(l) {
  anim(l, "slip_into_hiding");
  try { l.setDynamicProperty("thewilds:hiding_until", Date.now() + 6000); l.triggerEvent("thewilds:mode_stay"); } catch { /* */ }
  hiding.set(l.id, [
    system.runTimeout(() => { if (l.isValid && !isDown(l)) anim(l, "hidden_idle"); }, 27),
    system.runTimeout(() => endHide(l, true), 27 + 70),
  ]);
}
world.afterEvents.entityHurt.subscribe((e) => { const l = e.hurtEntity; if (l?.typeId === LYNX && hiding.has(l.id)) endHide(l, false); }, { entityTypes: [LYNX] });
/** Test hook: a lynx left mid-trick by a reload (marker set, stay group on, no timers). */
export function testHideLeft(l) { l.setDynamicProperty("thewilds:hiding_until", Date.now() + 6000); l.triggerEvent("thewilds:mode_stay"); }
/** A lynx marked as hiding with no trick running here (it was reloaded): back to its own mode. */
function unhide(l) {
  try {
    if (!l?.isValid || hiding.has(l.id) || l.getDynamicProperty("thewilds:hiding_until") === undefined) return;
    l.setDynamicProperty("thewilds:hiding_until", undefined);
    if (!isDown(l) && isTamed(l)) l.triggerEvent(`thewilds:mode_${l.getDynamicProperty("thewilds:mode") ?? "follow"}`);
    lynxStats.unhidden = (lynxStats.unhidden ?? 0) + 1;
  } catch { /* */ }
}
world.afterEvents.entityLoad.subscribe(guard("lynx.load", (e) => { if (e.entity?.typeId === LYNX) system.runTimeout(() => unhide(e.entity), 10); }));
export function reward(p, l) {
  const h = l.getComponent("minecraft:health"); if (h) h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + 4));
  if (hiding.has(l.id)) { sfx(l.dimension, "wilds.frost_lynx.eat", l.location); return "eating"; }   // no trick on top of a trick
  const t = TRICKS[Math.floor(Math.random() * TRICKS.length)];
  if (t === "hide") hideTrick(l); else anim(l, t);
  lynxStats.tricks++;
  sfx(l.dimension, "wilds.frost_lynx.eat", l.location);
  system.runTimeout(() => { if (l.isValid) sfx(l.dimension, "wilds.frost_lynx.trick", l.location); }, 16);
  return t;
}
world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
  const l = e.target, p = e.player; if (l?.typeId !== LYNX) return;
  const item = e.itemStack?.typeId;
  if (!isTamed(l) && item && MEAT.includes(item) && isInjured(l)) {   // Phase II rescue: healing, not ordinary taming
    e.cancel = true; const slot = p.selectedSlotIndex;
    system.run(guard("lynx.rescue", () => rescueFeed(p, l, slot, item)));
    return;
  }
  if (!isTamed(l)) {                                       // vanilla taming does the rest; we remember who fed it (TW-04)
    if (item && MEAT.includes(item)) {
      const f = feeders.get(l.id) ?? new Map(); f.set(p.id, system.currentTick); feeders.set(l.id, f);
      system.run(() => { if (l.isValid) { anim(l, "sniff_offered_food"); sfx(l.dimension, "wilds.frost_lynx.eat", l.location); } });
    }
    return;
  }
  if (ownerId(l) !== p.id) return;
  if (!item) { e.cancel = true; system.run(guard("lynx.menu", () => { if (isDown(l)) p.sendMessage("§eIt's knocked out. Feed it raw meat to help it up."); else menu(p, l).catch(() => {}); })); }
  else if (MEAT.includes(item)) {
    e.cancel = true; const slot = p.selectedSlotIndex;
    system.run(guard("lynx.treat", () => {                   // TW-03: same slot, same meat, close by, one at a time
      if (!near(p, l, 6) || ownerId(l) !== p.id || !lock(l)) return;
      try {
        if (!pay(p, slot, item, 1)) return;
        if (isDown(l)) { const hp = healDown(l); sfx(l.dimension, "wilds.frost_lynx.eat", l.location); p.sendMessage(isDown(l) ? `§7${hp} health. A little more...` : "§aIt's back on its feet!"); }
        else reward(p, l);                                     // TW-30: knocked out = healing only, no trick
      } finally { unlock(l); }
    }));
  }
});
// the bite
world.afterEvents.entityHurt.subscribe(guard("lynx.bite", (e) => {
  const a = e.damageSource?.damagingEntity; if (a?.typeId !== LYNX) return;
  anim(a, isTamed(a) ? "pin_and_bite" : "rabbit_pounce"); lynxStats.bites++;
  sfx(a.dimension, "wilds.frost_lynx.pounce", a.location);
}));
export const lynxInfo = (l) => `lynx (${coatOf(l)}) ${Math.floor(l.location.x)},${Math.floor(l.location.y)},${Math.floor(l.location.z)}: tamed ${isTamed(l)}, owner ${ownerId(l) ?? "-"}, mode ${l.getDynamicProperty("thewilds:mode") ?? "-"}, staying ${l.getComponent("minecraft:skin_id")?.value === 1}, speed ${l.getComponent("minecraft:movement")?.defaultValue ?? l.getComponent("minecraft:movement")?.currentValue}, hp ${l.getComponent("minecraft:health")?.currentValue}`;

// ---- sounds (Codex, 0.0.18): a hiss when a wild lynx bolts from a player, a purr near its owner now and then
const lastHiss = new Map();
system.runInterval(guard("lynx.sounds", () => {
  const now = Date.now(), players = world.getAllPlayers();
  for (const d of ["overworld", "nether", "the_end"]) {
    let ls; try { ls = world.getDimension(d).getEntities({ type: LYNX }); } catch { continue; }
    for (const l of ls) {
      if (!l.isValid) continue;
      unhide(l);
      if (!isTamed(l)) {
        const near = players.some((p) => p.dimension.id === l.dimension.id && !p.isSneaking && dist(p.location, l.location) <= 11);
        if (near && now - (lastHiss.get(l.id) ?? 0) > 12000) { lastHiss.set(l.id, now); sfx(l.dimension, "wilds.frost_lynx.flee", l.location); }
      } else {
        const owner = entityById(ownerId(l) ?? "");
        const due = l.getDynamicProperty("thewilds:next_purr") ?? 0;
        if (!isDown(l) && owner?.isValid && owner.dimension.id === l.dimension.id && dist(owner.location, l.location) <= 4 && now >= due) {
          if (due) sfx(l.dimension, "wilds.frost_lynx.purr", l.location, 0.9);
          l.setDynamicProperty("thewilds:next_purr", now + 15000 + Math.random() * 20000);
        }
      }
    }
  }
}), 20);

system.runInterval(guard("lynx.tidy", () => { for (const id of lastHiss.keys()) if (!entityById(id)?.isValid) lastHiss.delete(id); }), 1200);   // TW-50

// ---- TW-91 (0.0.30): now and then an idle lynx stops to listen and peek (a short clip; bounded, 15 s checks)
system.runInterval(guard("lynx.listen", () => {
  for (const d of ["overworld", "nether", "the_end"]) {
    let ls; try { ls = world.getDimension(d).getEntities({ type: LYNX }); } catch { continue; }
    for (const l of ls) {
      try {
        const v = l.getVelocity(), skin = l.getComponent("minecraft:skin_id")?.value ?? 0;
        if (Math.hypot(v.x, v.z) > 0.02 || skin !== 0 || Math.random() > 0.15) continue;   // only standing, not sitting/down/injured
        anim(l, "listen_and_peek");
      } catch { /* */ }
    }
  }
}), 300);
