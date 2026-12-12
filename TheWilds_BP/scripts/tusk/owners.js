// Who may ride a Tuskbeast (0.0.7, Director 24 Nov 2026).
// The player who tames a beast owns it. The owner invites other players from the Tuskbeast menu (sneak + tap the beast
// with an empty hand) or by typing /thewilds:invite <name> (also /thewilds:uninvite <name> and /thewilds:invites).
// An invite covers every Tuskbeast the owner has. Anyone else who climbs on is put down with a message.
// Guild friends: if Guilds+ one day tags its members "guilds_member:<guild owner id>" (see GUILDS_PATCH_PROPOSAL.md,
// part 4), members of the owner's guild may ride without an invite. Until then the tag never exists and this is idle.
import { world, system, guard } from "../core/util.js";
import { hasCap } from "../core/integration.js";
import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from "@minecraft/server";

const OWNER = "thewilds:owner", OWNER_NAME = "thewilds:owner_name";
const invKey = (ownerId) => `thewilds:inv:${ownerId}`;

export const ownerOf = (beast) => beast.getDynamicProperty(OWNER);
export const ownerNameOf = (beast) => beast.getDynamicProperty(OWNER_NAME) ?? "someone";
export function claim(beast, player) {
  beast.setDynamicProperty(OWNER, player.id); beast.setDynamicProperty(OWNER_NAME, player.name);
  player.sendMessage("§aThis Tuskbeast is now yours! Sneak and tap it with an empty hand for its menu.");
}
export const invites = (ownerId) => { try { return JSON.parse(world.getDynamicProperty(invKey(ownerId)) ?? "[]"); } catch { return []; } };
const saveInvites = (ownerId, list) => world.setDynamicProperty(invKey(ownerId), list.length ? JSON.stringify(list) : undefined);

/** May this player ride this beast? Unowned beasts: yes (the first rider claims it). */
export function mayRide(player, beast) {
  const o = ownerOf(beast);
  // TW-55: the guild-member tag does not exist in Guilds+ 0.9.18, so it only counts once Guilds+ says it supports it
  return !o || o === player.id || invites(o).some((i) => i.id === player.id) || (hasCap("membership") && !!player.hasTag?.(`guilds_member:${o}`));
}

export function invite(owner, target) {
  if (target.id === owner.id) return owner.sendMessage("§eYou can always ride your own Tuskbeasts.");
  const list = invites(owner.id);
  if (list.some((i) => i.id === target.id)) return owner.sendMessage(`§7${target.name} is already invited.`);
  list.push({ id: target.id, name: target.name }); saveInvites(owner.id, list);
  owner.sendMessage(`§a${target.name} may now ride your Tuskbeasts.`);
  target.sendMessage(`§a${owner.name} invited you to ride their Tuskbeasts.`);
}
export function uninvite(owner, name) {
  const list = invites(owner.id), low = name.toLowerCase();
  const gone = list.find((i) => i.name.toLowerCase() === low || i.id === name);
  if (!gone) return owner.sendMessage(`§e${name} was not on your list.`);
  saveInvites(owner.id, list.filter((i) => i !== gone));
  owner.sendMessage(`§7${gone.name} may no longer ride your Tuskbeasts.`);
}
export function toggleInvite(owner, target) {
  if (invites(owner.id).some((i) => i.id === target.id)) uninvite(owner, target.name); else invite(owner, target);
}
export function listInvites(player) {
  const l = invites(player.id);
  player.sendMessage(l.length ? `§bAllowed on your Tuskbeasts: ${l.map((i) => i.name).join(", ")}` : "§7Nobody is invited yet. Use the Tuskbeast menu, or type /thewilds:invite <name>.");
}
const onlineNamed = (name) => { const low = name.toLowerCase(); return world.getAllPlayers().find((p) => p.name.toLowerCase() === low); };

// ---- typed invites: /thewilds:invite <name>, /thewilds:uninvite <name>, /thewilds:invites (no cheats needed)
system.beforeEvents.startup.subscribe((ev) => {
  const reg = ev.customCommandRegistry; if (!reg) return;
  const run = (fn) => (origin, ...a) => {
    const p = origin.sourceEntity;
    if (p?.typeId !== "minecraft:player") return { status: CustomCommandStatus.Failure, message: "Only a player can use this." };
    system.run(guard("cmd", () => fn(p, ...a)));
    return { status: CustomCommandStatus.Success };
  };
  const nameArg = [{ name: "name", type: CustomCommandParamType.String }];
  const base = { permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false };
  try {
    reg.registerCommand({ ...base, name: "thewilds:invite", description: "Let a player ride your Tuskbeasts", mandatoryParameters: nameArg },
      run((p, name) => { const t = onlineNamed(name); if (t) invite(p, t); else p.sendMessage(`§eNo player called ${name} is here right now.`); }));
    reg.registerCommand({ ...base, name: "thewilds:uninvite", description: "Stop a player riding your Tuskbeasts", mandatoryParameters: nameArg },
      run((p, name) => uninvite(p, name)));
    reg.registerCommand({ ...base, name: "thewilds:invites", description: "Who may ride your Tuskbeasts" }, run((p) => listInvites(p)));
  } catch (err) { console.warn(`[wilds] commands: ${err}`); }
});
