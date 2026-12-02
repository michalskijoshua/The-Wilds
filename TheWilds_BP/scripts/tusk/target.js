// The Howdah's two modes and the ONE rule every shot from a Tuskbeast follows (0.0.35, Director: Howdah defence and
// warfare modes; QA TW34-26/27). The tower's own arrows, the seated guards' own (native) arrows and the crossbow bolt
// bonus all ask `mayShoot(beast, target)` when they pick, when they fire and when they land.
//   Defensive (default): hostile mobs only: vanilla monsters and illagers, The Wilds' own hostile creatures (Cliffjaw,
//     Vinecrawler, Broodlings) and other add-ons' creatures that call themselves monsters. Not the neutral ones that a
//     stray arrow would turn on you (Enderman, Zombified Piglin). Never a player, never anyone's hire.
//   Attack: every living creature and every player that is fair game: also neutral or enemy guilds' players, guards,
//     workers and other hires, even inside their towns. Players only where the world allows PvP.
//   Both modes, never: the beast itself, its riders and seat keeper, its owner and the players they invited, anything
//     in Creative or Spectator, the owner's own guild and allied guilds (players and hires), the owner's or an ally's
//     companions and tamed animals (and any tamed animal whose owner can't be told), landmark beings (Oni Cairn, Meadow
//     Colossus, Serpentwreath: their own rules decide), bonded Kindlesprites, and villagers and farm animals inside a
//     town. Anyone whose guild standing can't be known is protected (see core/diplomacy.js).
//   A town: Guilds+ guild land (when Guilds+ announces it), or a settled spot: a bed, bell or village work block within
//     12 blocks (checked per 8x8 area, remembered 30 s). The script can't recognise every building or other add-ons' farm
//     animals; those it can't recognise are treated as wild.
import { world, system, BlockVolume } from "@minecraft/server";
import { guildsPresent } from "../core/util.js";
import { guildOfPlayer, hireOf, standing, onGuildLand } from "../core/diplomacy.js";
import { ownerOf, mayRide } from "./owners.js";

export const MODES = ["defend", "attack"];
export const MODE_NAME = { defend: "Defensive", attack: "Attack" };
export const modeOf = (b) => { try { return b.getDynamicProperty("wilds:howdah_mode") === "attack" ? "attack" : "defend"; } catch { return "defend"; } };
export function setModeOf(b, m) { b.setDynamicProperty("wilds:howdah_mode", m === "attack" ? "attack" : undefined); }

const NEUTRAL_MONSTERS = new Set(["minecraft:enderman", "minecraft:zombie_pigman"]);
const CIVILIANS = new Set(["minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:cow", "minecraft:mooshroom", "minecraft:sheep",
  "minecraft:pig", "minecraft:chicken", "minecraft:goat", "minecraft:horse", "minecraft:donkey", "minecraft:mule", "minecraft:llama", "minecraft:trader_llama",
  "minecraft:rabbit", "minecraft:camel", "minecraft:armadillo", "minecraft:turtle", "minecraft:iron_golem", "minecraft:snow_golem", "minecraft:cat",
  "wilds:tumbletusk", "wilds:shelltortoise", "wilds:bloomling"]);
const NEVER = new Set(["wilds:seat_keeper", "minecraft:armor_stand", "minecraft:npc", "wilds:oni_cairn", "wilds:meadow_colossus", "wilds:serpentwreath"]);
const SETTLED = ["minecraft:bed", "minecraft:bell", "minecraft:composter", "minecraft:lectern", "minecraft:smoker", "minecraft:blast_furnace", "minecraft:cartography_table",
  "minecraft:brewing_stand", "minecraft:fletching_table", "minecraft:smithing_table", "minecraft:stonecutter_block", "minecraft:loom", "minecraft:grindstone",
  "minecraft:cauldron", "minecraft:barrel"];

const isPlayer = (e) => e?.typeId === "minecraft:player";
const has = (e, fam) => { try { return e.matches({ families: [fam] }); } catch { return false; } };
const alive = (e) => { try { const h = e.getComponent("minecraft:health"); return !!h && h.currentValue > 0; } catch { return false; } };
const playable = (p) => { try { const m = String(p.getGameMode()).toLowerCase(); return m !== "creative" && m !== "spectator"; } catch { return false; } };
const pvp = () => { try { return world.gameRules.pvp !== false; } catch { return true; } };
const isHire = (e) => e.typeId.startsWith("guilds") || has(e, "ironhome_mercenary") || (() => { try { return e.getTags().some((t) => t.startsWith("ih_merc:") || t.startsWith("ih_g:")); } catch { return false; } })();
const ridersOf = (b) => { try { return b.getComponent("minecraft:rideable")?.getRiders() ?? []; } catch { return []; } };

// ---- towns (bounded: one small block search per 8x8 area, remembered 30 s)
const townCache = new Map();   // "dim|cx|cz" -> { t, yes }
export function inTown(e) {
  const l = e.location, dimId = e.dimension.id;
  if (onGuildLand(dimId, l)) return true;
  const k = `${dimId}|${Math.floor(l.x / 8)}|${Math.floor(l.z / 8)}`, c = townCache.get(k), now = Date.now();
  if (c && now - c.t < 30000) return c.yes;
  let yes = false;
  try {
    const v = new BlockVolume({ x: Math.floor(l.x) - 12, y: Math.floor(l.y) - 6, z: Math.floor(l.z) - 12 }, { x: Math.floor(l.x) + 12, y: Math.floor(l.y) + 6, z: Math.floor(l.z) + 12 });
    yes = !e.dimension.getBlocks(v, { includeTypes: SETTLED }, true).getBlockLocationIterator().next().done;
  } catch { yes = false; }
  townCache.set(k, { t: now, yes });
  if (townCache.size > 512) for (const [kk, cc] of townCache) if (now - cc.t > 30000) townCache.delete(kk);
  return yes;
}

/** Is this companion / tamed animal protected for this owner? (own, allied, or its owner can't be told) */
function protectedPet(owner, ownerGuild, t) {
  let o; try { o = t.getDynamicProperty("wilds:owner"); } catch { /* */ }
  if (!o) { try { o = t.getComponent("minecraft:tameable")?.tamedToPlayerId; } catch { /* */ } }
  if (!o) return true;                                                  // tamed, owner unknown: leave it alone
  if (o === owner) return true;
  const p = world.getAllPlayers().find((x) => x.id === o);
  const s = standing(ownerGuild, p ? guildOfPlayer(p) : undefined);
  return s === "own" || s === "allied" || s === "unknown";
}

/** May a shot from this beast (in its current mode) hurt `t`? */
export function mayShoot(beast, t, mode = modeOf(beast)) {
  if (!t?.isValid || !beast?.isValid || t.id === beast.id || NEVER.has(t.typeId)) return false;
  try { if (t.dimension.id !== beast.dimension.id) return false; } catch { return false; }
  if (!alive(t) || ridersOf(beast).some((r) => r.id === t.id)) return false;
  if (has(t, "wilds_landmark")) return false;
  if (t.typeId === "wilds:kindlesprite") { try { if (t.getDynamicProperty("wilds:bond")) return false; } catch { return false; } }
  const owner = ownerOf(beast);
  const ownerP = owner && world.getAllPlayers().find((p) => p.id === owner);
  const ownerGuild = !guildsPresent() ? "" : ownerP ? guildOfPlayer(ownerP) : undefined;
  if (isPlayer(t)) {
    if (mode !== "attack" || !pvp() || !playable(t) || t.id === owner || mayRide(t, beast)) return false;
    const s = standing(ownerGuild, guildOfPlayer(t));
    return s === "neutral" || s === "hostile";
  }
  if (isHire(t)) {
    if (mode !== "attack") return false;
    const h = hireOf(t); if (h.hirer && h.hirer === owner) return false;
    const s = standing(ownerGuild, h.guild);
    return s === "neutral" || s === "hostile";
  }
  let tame = false; try { tame = !!t.getComponent("minecraft:is_tamed") || !!t.getDynamicProperty("wilds:owner"); } catch { /* */ }
  if (tame && protectedPet(owner, ownerGuild, t)) return false;
  if (CIVILIANS.has(t.typeId) && inTown(t)) return false;
  if (mode === "attack") return true;
  return has(t, "monster") && !NEUTRAL_MONSTERS.has(t.typeId) && !tame;
}
