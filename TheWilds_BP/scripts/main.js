// The Wilds: entry point. Loads every feature module, the player commands and the server test hooks.
// Works with or without Guilds+ (detected at runtime, never edited).
import { world, system, guard, guildsPresent, VERSION, setLogging } from "./core/util.js";
import { seatReport, stats as seatStats } from "./tusk/seats.js";
import { durabilityTest } from "./tusk/durability.js";
import { guardStats } from "./tusk/crewguard.js";
import { mimicInfo, mimicCensus, mimicSpawn } from "./mimic/affinity.js";
import { landmarkInfo, landmarkAudit } from "./landmarks/cells.js";
import { seedForm, pulseStats } from "./aether/pulse.js";
// features that only register their own events
import "./tusk/tame.js";
import "./tusk/wild.js";
import "./tusk/owners.js";
import "./tusk/menu.js";
import "./tusk/anim.js";
import "./cage.js";
import "./eggs.js";
import "./companions.js";
import "./mimic/life.js";
import "./mimic/drops.js";
import "./aether/roost.js";
import "./aether/life.js";
import "./lynx.js";
import "./armour.js";
import "./landmarks/beings.js";
import "./landmarks/oni.js";
import "./bestiary.js";
import "./kindlesprite.js";
import "./bloomling.js";
import "./wildlife.js";
import "./weapons.js";
import "./dev/tests.js";

// Player commands (cheats on): /scriptevent thewilds:<command> [argument]
const COMMANDS = {
  status: (p) => p.sendMessage([
    `§bThe Wilds ${VERSION}. Guilds+ ${guildsPresent() ? "§adetected" : "§7not installed"}§b.`,
    `Howdah towers fired ${seatStats.towerShots} (bolts ${seatStats.bolts}); seated guards fired themselves ${seatStats.nativeShots}.`,
    `Friendly fire on players (${guardStats.mode}): blocked ${guardStats.blocked}, refunded ${guardStats.refunded}.`,
    `Aetherseed pulses ${pulseStats.pulses}, plants changed ${pulseStats.changes}.`,
    ...seatReport(),
  ].join("\n")),
  durability_test: (p) => durabilityTest(p),
  mimic_info: (p) => mimicInfo(p),
  mimic_census: (p) => mimicCensus(p),
  mimic_spawn: (p, a) => mimicSpawn(p, parseInt(a, 10)),
  landmark: (p) => landmarkInfo(p),
  landmark_audit: (p) => landmarkAudit(p),
  seed: (p, a) => seedForm(p, a.toLowerCase()),
  debug: (p) => { if (p.hasTag("thewilds:debug")) { p.removeTag("thewilds:debug"); p.sendMessage("§7Wilds debug chat off."); } else { p.addTag("thewilds:debug"); p.sendMessage("§7Wilds debug chat on."); } },
};

const OWN_LISTENERS = new Set(["thewilds:test", "thewilds:log", "wilds:guilds_hello"]);   // handled by their own listeners
system.afterEvents.scriptEventReceive.subscribe(guard("scriptevent", (e) => {
  if (!e.id.startsWith("thewilds:") || OWN_LISTENERS.has(e.id)) return;
  const p = e.sourceEntity;
  if (p?.typeId !== "minecraft:player") return;
  const cmd = COMMANDS[e.id.slice("thewilds:".length)];
  if (!cmd) return p.sendMessage(`§eUnknown. Try: ${Object.keys(COMMANDS).map((k) => `thewilds:${k}`).join(", ")}`);
  cmd(p, (e.message ?? "").trim());
}));

// TW-53: "/scriptevent thewilds:log on|off" (operators, or the server console) switches the debug log
system.afterEvents.scriptEventReceive.subscribe(guard("log", (e) => {
  if (e.id !== "thewilds:log") return;
  const on = (e.message ?? "").trim() !== "off"; setLogging(on);
  const msg = `The Wilds debug log ${on ? "on" : "off"}.`; if (e.sourceEntity?.sendMessage) e.sourceEntity.sendMessage(msg); else console.warn(`[wilds] ${msg}`);
}));
world.afterEvents.worldLoad.subscribe(guard("load", () => {
  console.info(`[wilds] ${VERSION} loaded. Guilds+ ${guildsPresent() ? "detected" : "not installed"}.`);
}));
