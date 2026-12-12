// Crew on a Tuskbeast: their own arrows follow the beast's mode, and keep mounted guards from trying to patrol.
// 0.0.35 (TW34-26/27): a seated guard's own (native) shot, like the tower's, only hurts what tusk/target.js allows for
// the beast's current mode (Defensive / Attack); anything else (the driver, protected players, own and allied hires,
// pets, villagers and farm animals in a town, ...) is not hurt. Off the beast, the guard is a normal Guilds+ guard again.
//
// Friendly fire: archers stand behind the driver, so a native shot at a mob ahead can pass through the driver. We
// cannot change the vanilla arrow or the player, so we stop the damage after the fact. If the game offers
// world.beforeEvents.entityHurt we cancel the hit outright. Otherwise the afterEvent gives the health straight back in
// the same tick, so the player sees a hurt flash but loses nothing. It only acts when the shooter is a crew member who
// is standing on a Tuskbeast. Guards on the ground keep normal Guilds+ behaviour.
//
// Stationary: a mounted guard cannot walk off anyway. The Guilds+ patrol loop still sends him "go to" orders every
// 2 s, so every 2 s we send Guilds+'s own public event guilds:stop (guildsplus:stop from 0.9.46) to mounted crew. That only uses their event and
// edits nothing. The clean fix is a two-line Guilds+ change: see GUILDS_PATCH_PROPOSAL.md.
import { world, system, guard, dbg, RANGED_GUARDS, guardNs } from "../core/util.js";
import { allBeasts } from "./seats.js";
import { mayShoot } from "./target.js";
import { onDamage } from "../core/damage.js";
import { entityById } from "../core/util.js";

const BEAST = "thewilds:tuskbeast";
const RANGED = new Set(RANGED_GUARDS);
const isCrewType = (e) => RANGED.has(e?.typeId) || (e?.isValid && e.matches({ families: ["wilds_archer"] }));
const mountedOn = (e) => { try { return e.getComponent("minecraft:riding")?.entityRidingOn; } catch { return undefined; } };
export const guardStats = { blocked: 0, refunded: 0, mode: "none" };

/** The beast a shot belongs to. TW36-02 (0.0.37): an arrow carries its beast from the moment it is fired
 *  (thewilds:beast), so it still follows the Howdah's rules if the guard gets off while it flies. Melee: the beast the
 *  attacker sits on now. */
function crewBeast(src) {
  try { const id = src?.damagingProjectile?.getDynamicProperty("thewilds:beast"); if (id) return entityById(id) ?? { gone: true }; } catch { /* */ }
  const shooter = src?.damagingEntity;
  if (!shooter?.isValid || !isCrewType(shooter)) return undefined;
  const b = mountedOn(shooter); return b?.typeId === BEAST ? b : undefined;
}
guardStats.mode = "cancel";
onDamage("gate", "howdah.rules", (e) => {
  const b = crewBeast(e.damageSource); if (!b) return;
  if (b.gone || !mayShoot(b, e.hurtEntity)) { e.cancel = true; guardStats.blocked++; }         // beast unloaded: fail safe
});
// TW36-07 (0.0.37): while seated, a guard's own bow is not used: the tower is the one shot, ammunition and rate rule for
// every seated archer and crossbowman (tusk/seats.js). An arrow a seated guard fires himself is taken away as it appears
// (counted in nativeShots); off the beast he is an ordinary Guilds+ guard again.
world.afterEvents.entitySpawn.subscribe(guard("crew.native", (ev) => {
  const ar = ev.entity; if (ar?.typeId !== "minecraft:arrow") return;
  system.run(() => {
    try {
      if (!ar.isValid || ar.getDynamicProperty("thewilds:scripted")) return;
      const owner = ar.getComponent("minecraft:projectile")?.owner;
      if (!owner || !isCrewType(owner) || mountedOn(owner)?.typeId !== BEAST) return;
      ar.remove(); guardStats.nativeRemoved = (guardStats.nativeRemoved ?? 0) + 1;
    } catch { /* */ }
  });
}));

system.runInterval(guard("crew.still", () => {
  for (const b of allBeasts()) {
    let riders; try { riders = b.getComponent("minecraft:rideable").getRiders(); } catch { continue; }
    for (const r of riders) if (RANGED.has(r.typeId)) { try { r.triggerEvent(`${guardNs(r.typeId)}:stop`); } catch { /* */ } }
  }
}), 40);
