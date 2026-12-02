// Who is friend or foe for an owner's Tuskbeast (0.0.35, Director: Howdah Defensive / Attack modes, TW34-26/27).
// Standalone it needs nothing; with Guilds+ it reads what Guilds+ already shows on entities, and (optionally) what
// Guilds+ announces about relations and land. Unknown is never taken for "neutral": anyone whose guild standing can't
// be known is protected.
//   What can be read today (Guilds+ 0.9.41):
//     - a player's guild: the badge tag guilds_member:<Master's id> (Master, Captains and Members carry it)
//     - a guard's hirer: the tag ih_merc:<player id>; a Steward's guild: ih_g:<Master's id>
//   Optional (GUILDS_PATCH_PROPOSAL.md part 6, capability "diplomacy.v1"): Guilds+ sends /scriptevent
//     wilds:guilds_diplomacy {"rel":{"<masterA>|<masterB>":"allied"|"hostile"|"war"},"lands":[{"g":"<master>","dim":"minecraft:overworld","x":0,"z":0,"r":32}]}
//     whenever a relation or a guild's land changes, and once after the world loads. Only another pack may send it.
import { world, system } from "@minecraft/server";
import { guard, report, guildsPresent } from "./util.js";

let rel = new Map();            // "a|b" (sorted) -> "allied" | "hostile" | "war"
let lands = [];                 // [{ g, dim, x, z, r }]
let announced = false;
export const diplomacyKnown = () => announced;
system.afterEvents.scriptEventReceive.subscribe(guard("guilds.diplomacy", (e) => {
  if (e.id !== "wilds:guilds_diplomacy") return;
  if (String(e.sourceType) !== "Server" || e.sourceEntity || e.sourceBlock) return;    // another pack's script only
  try {
    const m = JSON.parse(e.message || "{}"), r = new Map();
    for (const [k, v] of Object.entries(m.rel ?? {})) if (["allied", "hostile", "war"].includes(v)) r.set(k.split("|").sort().join("|"), v);
    rel = r;
    lands = (Array.isArray(m.lands) ? m.lands : []).filter((l) => typeof l?.g === "string" && Number.isFinite(l.x) && Number.isFinite(l.z) && Number.isFinite(l.r)).slice(0, 512);
    announced = true;
  } catch (err) { report("guilds diplomacy", err); }
}), { namespaces: ["wilds"] });

const BADGE = "guilds_member:";
const tagAfter = (e, prefix) => { try { const t = e.getTags().find((x) => x.startsWith(prefix)); return t?.slice(prefix.length); } catch { return undefined; } };
/** The guild (its Master's id) of a player who is online, "" for no guild, undefined if unknown. */
export function guildOfPlayer(p) {
  if (!p?.isValid) return undefined;
  if (!guildsPresent()) return "";
  return tagAfter(p, BADGE) ?? "";
}
const onlineById = (id) => world.getAllPlayers().find((p) => p.id === id);
/** For a Guilds+ hire: { hirer?, guild? } as far as can be known. */
export function hireOf(e) {
  const hirer = tagAfter(e, "ih_merc:");
  if (hirer) { const h = onlineById(hirer); return { hirer, guild: h ? guildOfPlayer(h) : undefined }; }
  const g = tagAfter(e, "ih_g:"); if (g) return { guild: g };
  return {};
}
/** How the guild `a` stands with guild `b`: "own" | "allied" | "neutral" | "hostile" | "unknown". "" = no guild. */
export function standing(a, b) {
  if (a === undefined || b === undefined) return "unknown";
  if (a && a === b) return "own";
  if (!a || !b) return "neutral";                                   // one side has no guild at all: no alliance possible
  if (!announced) return "unknown";
  const r = rel.get([a, b].sort().join("|"));
  return r === "allied" ? "allied" : r ? "hostile" : "neutral";
}
/** Is this spot on any guild's land (as Guilds+ announced it)? undefined when not announced. */
export function onGuildLand(dimId, loc) {
  if (!announced) return undefined;
  return lands.some((l) => l.dim === dimId && Math.max(Math.abs(loc.x - l.x), Math.abs(loc.z - l.z)) <= l.r);
}
const has = (e, fam) => { try { return e.matches({ families: [fam] }); } catch { return false; } };
/** Is this one of Guilds+'s hires (guards, workers, Steward)? */
export const isHire = (e) => { try { return e.typeId.startsWith("guilds") || has(e, "ironhome_mercenary") || e.getTags().some((t) => t.startsWith("ih_merc:") || t.startsWith("ih_g:")); } catch { return false; } };
/** TW36-05: may this player's side effects (splash damage) touch this hire? Only a neutral or enemy guild's, as far as
 *  it can be known; own, allied and unknown hires are protected. Non-hires: true. */
export function hireFairGame(player, e) {
  if (!isHire(e)) return true;
  const h = hireOf(e); if (h.hirer && h.hirer === player.id) return false;
  const s = standing(guildOfPlayer(player), h.guild);
  return s === "neutral" || s === "hostile";
}
export const diplomacyInfo = () => `announced ${announced}, relations ${rel.size}, lands ${lands.length}`;
/** Test hook: pretend Guilds+ announced this. */
export function testDiplomacy(json) { system.sendScriptEvent("wilds:guilds_diplomacy", json); }
