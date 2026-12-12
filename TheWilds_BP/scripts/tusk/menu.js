// The Tuskbeast menu (0.0.7, Director 24 Nov 2026; replaces the Howdah Flag): sneak and tap your Tuskbeast with an
// empty hand.
//   Owner:    Build a Howdah (costs below) | Climb aboard with my guards | Send guards down | Riders (invite / remove)
//   Invited:  Climb aboard with my guards
//   Wild:     a hint on how to tame it
// The chest and the tower only come with the howdah.
import { world, system, guard, guildsPresent, isGuardType } from "../core/util.js";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import { ownerOf, ownerNameOf, mayRide, invites, toggleInvite, uninvite } from "./owners.js";
import { boardCrew, dismountCrew, hasHowdah, isTame } from "./seats.js";
import { lock, unlock, payAny } from "../core/txn.js";
import { kneelOpen, kneelClose } from "./anim.js";
import { modeOf, setModeOf, MODE_NAME } from "./target.js";
import { diplomacyKnown } from "../core/diplomacy.js";
// TW36-17 (0.0.37): one check for "still here" at every final step: same dimension, within 10 blocks (3D), or driving it
const within = (p, b, r = 10) => { try { return p.isValid && b.isValid && p.dimension.id === b.dimension.id && Math.hypot(p.location.x - b.location.x, p.location.y - b.location.y, p.location.z - b.location.z) <= r; } catch { return false; } };
const drives = (p, b) => { try { return b.getComponent("minecraft:rideable").getRiders()[0]?.id === p.id; } catch { return false; } };

// Howdah cost (Director 24 Nov 2026: emeralds only; it costs the same in Creative)
export const HOWDAH_COST = [
  { name: "Emeralds", n: 20, is: (it) => it.typeId === "minecraft:emerald" },
];
const costText = () => HOWDAH_COST.map((c) => `${c.n} ${c.name}`).join(", ");

function have(player) {
  const inv = player.getComponent("minecraft:inventory")?.container, got = HOWDAH_COST.map(() => 0);
  if (!inv) return got;
  for (let i = 0; i < inv.size; i++) { const it = inv.getItem(i); if (it) HOWDAH_COST.forEach((c, k) => { if (c.is(it)) got[k] += it.amount; }); }
  return got;
}
/** Build the howdah (TW-90, 0.0.26): one build per beast at a time, owner and state checked at the moment of paying,
 *  the exact emeralds taken once, and given back exactly if the howdah doesn't appear. Returns a message. */
export function buildHowdah(beast, player) {
  if (!beast.isValid || !player.isValid) return "§eThe Tuskbeast is gone.";
  if (!isTame(beast)) return "§eTame it first.";
  if (ownerOf(beast) !== player.id) return "§eOnly its owner can build a howdah.";
  if (hasHowdah(beast) || beast.getDynamicProperty("thewilds:howdah_building")) return "§7It already carries a howdah.";
  if (!lock(beast)) return "§7Someone is already doing something with this Tuskbeast.";
  try {
    const got = have(player), short = HOWDAH_COST.filter((c, k) => got[k] < c.n).map((c) => `${c.n - got[HOWDAH_COST.indexOf(c)]} more ${c.name}`);
    if (short.length) return `§eYou need ${short.join(", ")} to build a howdah.`;
    const refunds = [];
    for (const c of HOWDAH_COST) { const r = payAny(player, c.is, c.n); if (!r) { refunds.forEach((f) => f()); return "§eYou don't have enough any more."; } refunds.push(r); }
    beast.setDynamicProperty("thewilds:howdah_building", true);           // blocks a second build in the same tick
    try { beast.triggerEvent("thewilds:build_howdah"); } catch { beast.setDynamicProperty("thewilds:howdah_building", undefined); refunds.forEach((f) => f()); return "§eThe howdah couldn't be built. Your emeralds are back."; }
    system.runTimeout(guard("howdah.check", () => {                     // the event applies on the next tick: confirm it
      let ok = false; try { ok = beast.isValid && hasHowdah(beast); } catch { /* */ }
      try { if (beast.isValid) beast.setDynamicProperty("thewilds:howdah_building", undefined); } catch { /* */ }
      if (!ok) { refunds.forEach((f) => f()); try { player.sendMessage("§eThe howdah couldn't be built. Your emeralds are back."); } catch { /* */ } }
    }), 5);
    try { player.playSound("random.anvil_use", { volume: 0.6 }); } catch { /* */ }
    return "§aThe howdah is built! Up to 4 riders or guards fit in it. Open your inventory while driving to fill its arrow chest.";
  } finally { unlock(beast); }
}

async function ridersMenu(p) {
  const online = world.getAllPlayers().filter((x) => x.id !== p.id), list = invites(p.id);
  const offline = list.filter((i) => !online.some((o) => o.id === i.id));
  const f = new ActionFormData().title("Riders")
    .body("Invited players may ride all your Tuskbeasts.\nTap a name to invite or remove.\nYou can also type /thewilds:invite <name>.");
  const rows = [];
  for (const o of online) { const yes = list.some((i) => i.id === o.id); f.button(`${o.name}\n${yes ? "§2Invited: tap to remove" : "§8Not invited: tap to invite"}`); rows.push(() => toggleInvite(p, o)); }
  for (const i of offline) { f.button(`${i.name} (away)\n§2Invited: tap to remove`); rows.push(() => uninvite(p, i.name)); }
  if (!rows.length) return p.sendMessage("§7Nobody else is here right now. Type /thewilds:invite <name> when they are.");
  const r = await f.show(p);
  if (!r.canceled && r.selection !== undefined) rows[r.selection]();
}

// The Howdah's two modes (tusk/target.js). Switching is confirmed, then checked again: same beast, still a howdah, the
// player is still its owner or its driver. The choice is saved on the beast (kept through unloading and reboarding).
async function modeMenu(p, beast, to) {
  const shown = modeOf(beast);
  // TW36-01: say plainly when other guilds can't be targeted (Guilds+ hasn't shared who is friend or enemy)
  const limited = guildsPresent() && !diplomacyKnown() ? "\n\n§eRight now other guilds' players and hires are left alone: Guilds+ hasn't told The Wilds which guilds are your friends or enemies.§r" : "";
  const text = to === "attack"
    ? `§cAttack mode§r: the howdah's guards shoot every creature in reach and every player or guild hire who is not your friend: neutral and enemy guilds too, even in their towns. Your own guild, allied guilds, your riders, pets, and villagers and farm animals in a town are never targets.${limited}\n\nThis is not the world's Peaceful setting.`
    : "§2Defensive mode§r: the howdah's guards only shoot hostile mobs (zombies, skeletons, pillagers, Cliffjaws, Vinecrawlers...). Never players or anyone's hires.";
  const r = await new MessageFormData().title(`${MODE_NAME[to]} mode?`).body(text).button1(`Switch to ${MODE_NAME[to]}`).button2("Keep it").show(p);
  if (r.canceled || r.selection !== 0) return;
  if (!p.isValid || !beast.isValid || !hasHowdah(beast)) return;
  const own = ownerOf(beast) === p.id, driving = drives(p, beast);
  if (!own && !(driving && mayRide(p, beast))) return p.sendMessage("§eOnly its owner or its driver can change that.");
  if (!driving && !within(p, beast)) return p.sendMessage("§eYou are too far from the Tuskbeast now. Go back to it and open its menu again.");
  if (modeOf(beast) !== shown) return p.sendMessage(`§eSomeone already switched it: it is in ${MODE_NAME[modeOf(beast)]} mode now.`);
  setModeOf(beast, to);
  p.sendMessage(to === "attack" ? "§cAttack mode: the guards will fight anyone who is not your friend." : "§2Defensive mode: the guards only shoot hostile mobs.");
}

async function openMenu(p, beast) {
  if (!isTame(beast)) return p.sendMessage("§eThis Tuskbeast is wild. Ride it until it stops throwing you off, or feed it hay bales to calm it first.");
  const own = ownerOf(beast) === p.id;
  if (!own && !mayRide(p, beast)) return p.sendMessage(`§eThis Tuskbeast belongs to ${ownerNameOf(beast)}. Ask them to invite you.`);
  const howdah = hasHowdah(beast), crewAboard = beast.getComponent("minecraft:rideable").getRiders().some((r) => isGuardType(r.typeId));
  const f = new ActionFormData().title("Tuskbeast").body(own ? "Your Tuskbeast." : `${ownerNameOf(beast)}'s Tuskbeast. You are invited.`);
  const acts = [];
  if (own && !howdah) { f.button(`§6Build a Howdah§r\n§8${costText()}`); acts.push(() => p.sendMessage(buildHowdah(beast, p))); }
  // TW33-13: without Guilds+ there are no guards: the same button just seats the player
  if (howdah) { if (guildsPresent()) f.button("§2Climb aboard with my guards§r\n§8Your archers and crossbowmen nearby"); else f.button("§2Climb aboard§r\n§8Take a seat on its back"); acts.push(() => boardCrew(beast, p)); }
  if (howdah && crewAboard) { f.button(`§9Send guards down§r\n§8${own ? "Every guard climbs down" : "Your own guards climb down"}`); acts.push(() => dismountCrew(beast, p)); }
  // Howdah mode (Director 1 Dec 2026): the owner, or an invited player who is driving it, may switch it
  const driving = beast.getComponent("minecraft:rideable").getRiders()[0]?.id === p.id;
  if (howdah && (own || driving)) {
    const m = modeOf(beast), other = m === "attack" ? "defend" : "attack";
    f.button(`${m === "attack" ? "§cAttack" : "§2Defensive"} mode§r\n§8Tap for ${MODE_NAME[other]}`); acts.push(() => modeMenu(p, beast, other));
  }
  if (own) { f.button("§bRiders§r\n§8Invite or remove players"); acts.push(() => ridersMenu(p).catch(() => {})); }
  f.button("Close"); acts.push(() => {});
  kneelOpen(beast, p);                                               // TW-88: kneels while the menu is open
  let r; try { r = await f.show(p); } finally { kneelClose(beast, p); }
  if (r.canceled || r.selection === undefined) return;
  // TW-15: the world may have changed while the menu was open; check again before acting
  if (!p.isValid || !beast.isValid || p.dimension.id !== beast.dimension.id) return;
  if (!within(p, beast) && !drives(p, beast)) return p.sendMessage("§eYou walked too far from the Tuskbeast.");
  if (ownerOf(beast) !== p.id && (!own ? !mayRide(p, beast) : true)) return p.sendMessage("§eYou can't do that with this Tuskbeast any more.");
  acts[r.selection]();
}

world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
  if (e.target?.typeId !== "thewilds:tuskbeast" || !e.player.isSneaking || e.itemStack) return;
  e.cancel = true;
  const p = e.player, beast = e.target;
  system.run(guard("menu", () => { openMenu(p, beast).catch((err) => console.warn(`[wilds] menu: ${err}`)); }));
});
