// Server test hooks (0.0.33: moved out of main.js). Operator-only /scriptevent from the server console; harmless in
// normal play (a player can't send them without cheats, and they only report or set up test scenes).
//   /scriptevent thewilds:test <cmd> <x> <y> <z> [args...]   Output goes to the console as "[wilds-test] ...".
// Tips for the headless test server: build a platform in the open air (the world is not flat), e.g.
//   fill 0 99 0 24 99 24 grass_block + fill 0 100 0 24 112 24 air, and run tests at y 100. Wild Kindlesprites despawn
//   with no player near: use ks_wild (spawn event thewilds:test_keep). Guilds+ guards need a hiring record (Guilds+ test
//   build: /scriptevent guilds:test found T1 carpet_01 13, then mhire T1 archer <name>); summoned guards turn into pillagers.
import { world, system, guard, guildsPresent } from "../core/util.js";
import { caps } from "../core/integration.js";
import { ItemStack, ItemTypes } from "@minecraft/server";
import { weaponInfo, testLightRecord } from "../weapons.js";
import { onDamage, damageStats } from "../core/damage.js";
let boost = false;   // TW36-09 test: a stand-in "Sunforged" that doubles hits on Frost Lynxes, in the modify stage
onDamage("modify", "test.boost", (ev) => { if (boost && ev.hurtEntity?.typeId === "thewilds:frost_lynx") ev.damage *= 2; });
import { seatReport, stats as seatStats, testSeat, allBeasts, towerReport, dismountCrew } from "../tusk/seats.js";
import { invites, toggleInvite, uninvite, mayRide } from "../tusk/owners.js";
import { durabilityTest, immunityStats } from "../tusk/durability.js";
import { buildHowdah } from "../tusk/menu.js";
import { wildVisit, wildInfo, wildAge } from "../tusk/wild.js";
import { guardStats } from "../tusk/crewguard.js";
import { mimicCensus, mimicSpawn } from "../mimic/affinity.js";
import { landmarkInfo, landmarkAudit, visit, plan, worldSalt, roomFor, KINDS, explainSpots, landmarkReconcile } from "../landmarks/cells.js";
import { seedForm, pulseStats } from "../aether/pulse.js";
import { capture, release, CAGEABLE, cageStats, catchWith, releaseWith, EMPTY } from "../cage.js";
import { hatch, eggStats } from "../eggs.js";
import { companionsOf, recallCompanion, healDown, isDown, compStats } from "../companions.js";
import { mimicVisit, mimicLifeStats } from "../mimic/life.js";
import { placeRoost, assignNearest, freeRoost, roostList, roostStats } from "../aether/roost.js";
import { moveStats } from "../core/move.js";
import { playTicks } from "../core/clock.js";
import { stageOf } from "../core/crops.js";
import { lifeStats, snapshot } from "../core/lifecycle.js";
import { allSpawners, spawnerStats } from "../core/spawner.js";
import { lock, unlock } from "../core/txn.js";
import { dropsFor, DROPS } from "../mimic/drops.js";
import { EGGS } from "../eggs_data.js";
import { setMode, reward, lynxInfo, lynxStats, testRescueFeed, lynxInjured } from "../lynx.js";
import { armourStats, fullSet } from "../armour.js";
import { beingStats, colossusState } from "../landmarks/beings.js";
import { mayShoot, setModeOf, modeOf, inTown } from "../tusk/target.js";
import { testDiplomacy, diplomacyInfo } from "../core/diplomacy.js";
import { testReach, testBrood } from "../wildlife.js";
import { testHideLeft } from "../lynx.js";
import { engage as fEngage, disengage as fDisengage } from "../core/fight.js";
import { giveKept, owes } from "../core/txn.js";
import { guidePages } from "../bestiary.js";
import { animStats, testStomp, testCharge } from "../tusk/anim.js";
import { ksStats, ksInfo, ksLures, testLure, testRelease, testRecapture, bondAtBlock, ksMode, testDrawHome, testRec, ksClaims, testItem } from "../kindlesprite.js";
import { testOni } from "../landmarks/oni.js";
import { wildStats, wildInfo as creatureInfo, wildEngage } from "../wildlife.js";
import { fightStats, fightInfo } from "../core/fight.js";
import { bloomVisit, looksAt, spawnBloomling, bloomStats, LOOKS as BLOOM_LOOKS } from "../bloomling.js";
import { seedSpawner, spawnSeed, boneMeal, seedReport, summonZombie, snuff, villageCheck } from "../aether/life.js";


const clean = (s) => String(s).replace(/§./g, "");
const stand = (x, y, z) => ({ dimension: world.getDimension("overworld"), location: { x, y, z }, name: "console", id: "console",
  sendMessage: (m) => console.warn(`[wilds-test] ${clean(m)}`), hasTag: () => false, isValid: true });
let moveRun, cageHeld;
const FORMS_LIST = Object.keys(DROPS);
const TESTS = {
  beings: (p) => { for (const t of ["thewilds:oni_cairn", "thewilds:meadow_colossus", "thewilds:serpentwreath"]) for (const e of p.dimension.getEntities({ type: t, location: p.location, maxDistance: 96 })) p.sendMessage(`${t} at ${e.location.x.toFixed(1)},${e.location.y.toFixed(1)},${e.location.z.toFixed(1)} hp ${e.getComponent("minecraft:health")?.currentValue} skin ${e.getComponent("minecraft:skin_id")?.value ?? "-"}`); p.sendMessage(JSON.stringify(beingStats)); },
  guide: (p) => p.sendMessage(`field guide pages: ${guidePages().join(", ")}`),
  lynx_injure_spawn: (p) => { const l = p.dimension.spawnEntity("thewilds:frost_lynx", p.location); system.runTimeout(() => { l.triggerEvent("thewilds:test_injured"); system.runTimeout(() => { l.setDynamicProperty("thewilds:injured_at", Date.now()); l.getComponent("minecraft:health").setCurrentValue(4); p.sendMessage(`injured ${lynxInjured(l)}: ${lynxInfo(l)}`); }, 2); }, 2); },
  lynx_rescue: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    const r = testRescueFeed(p, l); system.runTimeout(() => p.sendMessage(`${r} | injured ${lynxInjured(l)} tamed ${!!l.getComponent("minecraft:is_tamed")} hunter-gone ${!l.getComponent("minecraft:behavior.nearest_attackable_target")} | ${lynxInfo(l)}`), 3); },
  lynx_hit_healthy: (p) => { const l = p.dimension.spawnEntity("thewilds:frost_lynx", p.location); system.runTimeout(() => { l.applyDamage(12, { cause: "entityAttack" }); system.runTimeout(() => p.sendMessage(`healthy lynx hurt to ${l.getComponent("minecraft:health").currentValue}: injured ${lynxInjured(l)}`), 3); }, 3); },
  tusk_stomp: (p) => { const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!b) return p.sendMessage("no beast"); testStomp(b); system.runTimeout(() => p.sendMessage(`stomp ${JSON.stringify(animStats)}`), 40); },
  tusk_charge: (p) => { const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 24, closest: 1 })[0], t = p.dimension.getEntities({ type: "minecraft:armor_stand", location: p.location, maxDistance: 24, closest: 1 })[0] ?? p.dimension.getEntities({ families: ["mob"], location: p.location, maxDistance: 24 }).find((x) => x.typeId !== "thewilds:tuskbeast");
    if (!b || !t) return p.sendMessage("need a beast and a target"); const hp = t.getComponent("minecraft:health")?.currentValue; testCharge(b, t); system.runTimeout(() => p.sendMessage(`charge at ${t.typeId}: hp ${hp} -> ${t.isValid ? t.getComponent("minecraft:health")?.currentValue : "gone"} ${JSON.stringify(animStats)}`), 120); },
  tusk_anim: (p) => p.sendMessage(JSON.stringify(animStats)),
  roost_look: (p) => { const b = p.dimension.getBlock(p.location); p.sendMessage(`${b?.typeId} occupant ${b?.permutation.getState("thewilds:occupant")}`); },
  comp_double: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 32, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    const before = JSON.stringify(compStats); for (let i = 0; i < 3; i++) l.applyDamage(100, { cause: "entityAttack" });
    system.runTimeout(() => p.sendMessage(`3 lethal hits in one tick: alive ${l.isValid}, hp ${l.isValid ? l.getComponent("minecraft:health").currentValue : "-"}, down ${l.isValid && isDown(l)} | before ${before} after ${JSON.stringify(compStats)}`), 4); },
  lm_fake_reserve: (p, [kind]) => { const cx = Math.floor(p.location.x / 1500), cz = Math.floor(p.location.z / 1500), k = `thewilds:lm:${cx},${cz}`, rec = JSON.parse(world.getDynamicProperty(k) ?? "null");
    if (!rec) return p.sendMessage("no cell record (visit first)"); const e = rec.kinds[kind ?? "oni"]; if (!e) return p.sendMessage("kind not in this cell");
    Object.assign(e, { state: "placed", x: Math.floor(p.location.x), y: Math.floor(p.location.y), z: Math.floor(p.location.z), t: Date.now() - 61000 }); delete e.id; world.setDynamicProperty(k, JSON.stringify(rec));
    p.sendMessage(`faked a crashed reservation: ${JSON.stringify(e)}`); },
  lm_check: (p, [kind]) => { landmarkReconcile(p); const rec = JSON.parse(world.getDynamicProperty(`thewilds:lm:${Math.floor(p.location.x / 1500)},${Math.floor(p.location.z / 1500)}`) ?? "null"); p.sendMessage(`after check: ${JSON.stringify(rec?.kinds?.[kind ?? "oni"])}`); },
  lynx_own: (p, [owner]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    l.triggerEvent("thewilds:on_tame"); system.runTimeout(() => { l.setDynamicProperty("thewilds:owner", owner ?? "T1"); l.setDynamicProperty("thewilds:owner_unresolved", undefined); l.setDynamicProperty("thewilds:mode", "follow"); p.sendMessage(`owned by ${owner ?? "T1"}: ${lynxInfo(l)}`); }, 2); },
  lynx_tame_unknown: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    l.triggerEvent("thewilds:on_tame"); system.runTimeout(() => p.sendMessage(`tamed with no tamer known: owner ${l.getDynamicProperty("thewilds:owner") ?? "none"}, unresolved ${l.getDynamicProperty("thewilds:owner_unresolved")}, tameable left ${!!l.getComponent("minecraft:tameable")}`), 4); },
  ks_info: (p) => { for (const e of p.dimension.getEntities({ type: "thewilds:kindlesprite", location: p.location, maxDistance: 32 })) p.sendMessage(ksInfo(e));
    const b = p.dimension.getBlock(p.location); p.sendMessage(`block ${b?.typeId} ${JSON.stringify(b?.permutation.getAllStates())} bond ${bondAtBlock(p.dimension.id, p.location)}`); p.sendMessage(`lures ${JSON.stringify(ksLures())} ${JSON.stringify(ksStats)}`); },
  ks_lure: (p, [keep]) => p.sendMessage(`lure ${testLure(p, p.location, keep === "keep")}`),
  cr: (p, [type, look]) => { const e = p.dimension.spawnEntity(`thewilds:${type}`, p.location, look ? { spawnEvent: `thewilds:spawn_${look}` } : undefined); p.sendMessage(`spawned ${e.id}`); },
  cr_info: (p) => { for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 24, families: ["wilds"] })) p.sendMessage(`${creatureInfo(e)} hp ${e.getComponent("minecraft:health")?.currentValue} at ${e.location.x.toFixed(1)},${e.location.y.toFixed(1)},${e.location.z.toFixed(1)} fight ${fightInfo(e)}`); p.sendMessage(`wild ${JSON.stringify(wildStats)} fight ${JSON.stringify(fightStats)} armour ${JSON.stringify(armourStats)}`); },
  oni: (p, [what]) => { const e = p.dimension.getEntities({ type: "thewilds:oni_cairn", location: p.location, maxDistance: 48, closest: 1 })[0]; if (!e) return p.sendMessage("no oni");
    const who = what === "start" || what === "join" ? { id: `stand_${Math.floor(Math.random() * 1e6)}`, name: "stand-in", sendMessage: () => {} } : p; p.sendMessage(testOni(e, who, what)); },
  // ---- 0.0.37 (QA TW36)
  pipe_lynx: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 32, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    l.getComponent("minecraft:health").setCurrentValue(8); boost = true;
    try { l.applyDamage(6, { cause: "entityAttack" }); } finally { boost = false; }
    system.runTimeout(() => p.sendMessage(`8 hp lynx, 6 damage doubled by a modifier: alive ${l.isValid}, hp ${l.isValid ? l.getComponent("minecraft:health").currentValue : "-"}, knocked out ${l.isValid && isDown(l)} | ${JSON.stringify(damageStats)}`), 4); },
  pipe_oni: (p) => { const e = p.dimension.getEntities({ type: "thewilds:oni_cairn", location: p.location, maxDistance: 48, closest: 1 })[0], z = p.dimension.getEntities({ type: "minecraft:husk", location: p.location, maxDistance: 48, closest: 1 })[0];
    if (!e || !z) return p.sendMessage("need oni and husk"); const hp = e.getComponent("minecraft:health").currentValue; e.applyDamage(5, { cause: "entityAttack", damagingEntity: z });
    system.runTimeout(() => p.sendMessage(`non-participant hit on the Oni: hp ${hp} -> ${e.getComponent("minecraft:health").currentValue} | ${JSON.stringify(damageStats)}`), 2); },
  lights_seed: (p) => { const k = `${p.dimension.id}|${Math.floor(p.location.x)}|${Math.floor(p.location.y)}|${Math.floor(p.location.z)}`;
    p.dimension.getBlock(p.location).setType("minecraft:light_block_12"); world.setDynamicProperty("thewilds:lights", JSON.stringify([k, "minecraft:overworld|5000|100|5000"])); p.sendMessage(`left a staff light at ${k} and one far away (unloaded)`); },
  block_at: (p) => p.sendMessage(`block ${p.dimension.getBlock(p.location)?.typeId}`),
  lights: (p) => p.sendMessage(`staff lights on record: ${JSON.stringify(testLightRecord())} ${weaponInfo()}`),
  // ---- 0.0.35 weapons and sets
  items: (p) => { const ids = ["carapex_saber", "crag_cleaver", "gloomlantern_staff", "hoarfrost_axe", "mandible_war_pick", "mooneye_recurve", "petaljaw_morning_star", "ridgeback_maul", "thornvine_sickle",
      ...["ossuary", "sunward", "moonbough", "frostglass", "stormbell"].flatMap((s) => ["helmet", "chestplate", "leggings", "boots"].map((x) => `${s}_${x}`)), "ossuary_plate", "sunward_weave", "moonbough_bark", "frostglass_shard", "stormbell_plate"];
    const missing = ids.filter((i) => { try { return !ItemTypes.get(`thewilds:${i}`); } catch { return true; } }); p.sendMessage(`items: ${ids.length - missing.length}/${ids.length} registered; missing ${missing.join(",") || "none"}; ${weaponInfo()}`); },
  // ---- 0.0.35 (QA TW34)
  oni_unwatched: (p, [sec]) => { const e = p.dimension.getEntities({ type: "thewilds:oni_cairn", location: p.location, maxDistance: 48, closest: 1 })[0]; if (!e) return p.sendMessage("no oni");
    const st = JSON.parse(e.getDynamicProperty("thewilds:oni")); st.seen = Date.now() - (+sec || 60) * 1000; e.setDynamicProperty("thewilds:oni", JSON.stringify(st)); p.sendMessage(`trial last watched ${sec || 60} s ago`);
    system.runTimeout(() => p.sendMessage(`1 s later: ${e.getDynamicProperty("thewilds:oni")}`), 20); },
  hurt: (p, [type, dmg, by]) => { const e = p.dimension.getEntities({ type, location: p.location, maxDistance: 24, closest: 1 })[0], a = p.dimension.getEntities({ type: by, location: p.location, maxDistance: 32, closest: 1 })[0];
    if (!e || !a) return p.sendMessage("need both"); e.applyDamage(+dmg, { cause: "entityAttack", damagingEntity: a });
    const par = () => { const pid = e.getDynamicProperty("thewilds:parent"), q = pid ? world.getEntity(pid) : undefined; return q ? q.location : undefined; }, d = () => { const q = par(); return q ? Math.hypot(q.x - e.location.x, q.z - e.location.z).toFixed(1) : "-"; };
    p.sendMessage(`hurt: hp ${e.getComponent("minecraft:health").currentValue} fight ${fightInfo(e)} to parent ${d()}`);
    system.runTimeout(() => p.sendMessage(`3 s later: fight ${fightInfo(e)} to parent ${d()} ${JSON.stringify(wildStats)}`), 60); },
  hp: (p, [type]) => { for (const e of p.dimension.getEntities({ type: type.includes(":") ? type : `minecraft:${type}`, location: p.location, maxDistance: 32 })) p.sendMessage(`${e.typeId} ${e.nameTag ?? ""} at ${e.location.x.toFixed(1)},${e.location.y.toFixed(1)},${e.location.z.toFixed(1)} hp ${e.getComponent("minecraft:health")?.currentValue}`); },
  colossus_hit: (p) => { const c = p.dimension.getEntities({ type: "thewilds:meadow_colossus", location: p.location, maxDistance: 48, closest: 1 })[0]; if (!c) return p.sendMessage("no colossus");
    let z = p.dimension.getEntities({ type: "minecraft:husk", location: c.location, maxDistance: 16, closest: 1 })[0]; if (!z) z = p.dimension.spawnEntity("minecraft:husk", { x: c.location.x + 3, y: c.location.y, z: c.location.z });
    c.applyDamage(1, { cause: "entityAttack", damagingEntity: z }); system.runTimeout(() => p.sendMessage(`after a hit: ${colossusState(c)}`), 2); },
  colossus_set: (p, [st, agoMs]) => { const c = p.dimension.getEntities({ type: "thewilds:meadow_colossus", location: p.location, maxDistance: 48, closest: 1 })[0]; if (!c) return p.sendMessage("no colossus");
    const old = JSON.parse(c.getDynamicProperty("thewilds:colossus") ?? "{}"); c.setDynamicProperty("thewilds:colossus", JSON.stringify({ ...old, s: st, until: Date.now() - (+agoMs || 0), tok: -1 })); p.sendMessage(`set: ${colossusState(c)}`); },
  colossus_state: (p) => { for (const c of p.dimension.getEntities({ type: "thewilds:meadow_colossus", location: p.location, maxDistance: 48 })) p.sendMessage(`${colossusState(c)} ${JSON.stringify(beingStats)}`); },
  fight_void: (p, [type]) => { const e = p.dimension.getEntities({ type: `thewilds:${type}`, location: p.location, maxDistance: 24, closest: 1 })[0], m = p.dimension.getEntities({ families: ["monster"], location: p.location, maxDistance: 24 }).find((x) => !x.typeId.startsWith("thewilds:"));
    if (!e || !m) return p.sendMessage("need the creature and a monster"); const v0 = fightStats.voided ?? 0; fEngage(e, m);
    system.runTimeout(() => { fDisengage(e); fEngage(e, m); p.sendMessage(`re-engaged: ${fightInfo(e)}`); }, 26);
    system.runTimeout(() => p.sendMessage(`voided hits ${(fightStats.voided ?? 0) - v0}, ${JSON.stringify(fightStats)}, ${fightInfo(e)}`), 70); },
  mode: (p, [m]) => { const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!b) return p.sendMessage("no beast"); if (m) setModeOf(b, m); p.sendMessage(`mode ${modeOf(b)}`); },
  shoot_check: (p) => { const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!b) return p.sendMessage("no beast");
    for (const x of p.dimension.getEntities({ location: b.location, maxDistance: 24 })) { if (x.id === b.id || !x.getComponent("minecraft:health")) continue;
      p.sendMessage(`${x.typeId}${x.nameTag ? ` "${x.nameTag}"` : ""} at ${x.location.x.toFixed(0)},${x.location.z.toFixed(0)}: defend ${mayShoot(b, x, "defend")} attack ${mayShoot(b, x, "attack")} town ${inTown(x)}`); }
    p.sendMessage(diplomacyInfo()); },
  dipl: (p, a) => { testDiplomacy(a.join(" ")); system.runTimeout(() => p.sendMessage(diplomacyInfo()), 2); },
  th_reach: (p) => { for (const e of p.dimension.getEntities({ type: "thewilds:timberhorn", location: p.location, maxDistance: 16 })) p.sendMessage(`timberhorn reach: ${testReach(e)}`); },
  brood: (p) => { const a = p.dimension.getEntities({ type: "thewilds:vinecrawler", location: p.location, maxDistance: 24, closest: 1 })[0]; if (!a) return p.sendMessage("no vinecrawler");
    const r = testBrood(a); system.runTimeout(() => p.sendMessage(`brood ${r}: broodlings ${p.dimension.getEntities({ type: "thewilds:vinecrawler_broodling", location: a.location, maxDistance: 8 }).map((b) => `${b.location.x.toFixed(1)},${b.location.y.toFixed(1)},${b.location.z.toFixed(1)}`).join(" ")}`), 2); },
  lynx_hide_left: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    testHideLeft(l); system.runTimeout(() => p.sendMessage(`left mid-trick: ${lynxInfo(l)}`), 2); system.runTimeout(() => p.sendMessage(`2 s later: ${lynxInfo(l)} marker ${l.getDynamicProperty("thewilds:hiding_until")}`), 45); },
  moth_perch: (p) => { const m = p.dimension.getEntities({ type: "thewilds:gloom_moth", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!m) return p.sendMessage("no moth");
    m.triggerEvent("thewilds:mode_1"); system.runTimeout(() => p.sendMessage(`perched: ${creatureInfo(m)}`), 2); system.runTimeout(() => p.sendMessage(`2 s later: ${creatureInfo(m)}`), 45); },
  heart_full: (p) => { const r = giveKept({ isValid: false }, new ItemStack("thewilds:oni_heart", 1), "T9"); p.sendMessage(`offline winner: ${r}, owed entries ${owes("T9")}`); },
  comp_rec: (p, [owner]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (l) l.nameTag = "Snowball";
    system.runTimeout(() => { const list = companionsOf(owner ?? "T1"); p.sendMessage(`companions of ${owner ?? "T1"}: ${list.length} ${JSON.stringify(list.map(([u, c]) => ({ u, name: c.name, owner: c.owner, variant: c.variant })))}`); }, 120); },
  colossus: (p) => { for (const c of p.dimension.getEntities({ type: "thewilds:meadow_colossus", location: p.location, maxDistance: 48 })) p.sendMessage(`colossus curl_until ${c.getDynamicProperty("thewilds:curl_until")} skin ${c.getComponent("minecraft:skin_id")?.value} move ${c.getComponent("minecraft:movement")?.currentValue} aggressor ${c.getDynamicProperty("thewilds:aggressor")} ${JSON.stringify(beingStats)}`); },
  cr_fight: (p, [type]) => { const e = p.dimension.getEntities({ type: `thewilds:${type}`, location: p.location, maxDistance: 24, closest: 1 })[0]; const m = p.dimension.getEntities({ families: ["monster"], location: p.location, maxDistance: 24 }).find((x) => !x.typeId.startsWith("thewilds:")); p.sendMessage(`engage ${e?.id} -> ${m?.typeId}: ${e && m ? wildEngage(e, m) : "nothing"}`); },
  ks_home: (p, [bond]) => p.sendMessage(testDrawHome(bond)),
  ks_rec: (p, [bond]) => p.sendMessage(`rec ${JSON.stringify(testRec(bond))} claims ${JSON.stringify(ksClaims())} stats ${JSON.stringify(ksStats)}`),
  ks_drop: (p, [bond]) => { const it = testItem(bond); if (!it) return p.sendMessage("no record"); p.dimension.spawnItem(it, p.location); p.sendMessage(`dropped lantern item for ${bond}: bond property ${it.getDynamicProperty("thewilds:bond")} lore ${JSON.stringify(it.getLore())}`); },
  ks_wild: (p, [v]) => { const e = p.dimension.spawnEntity("thewilds:kindlesprite", p.location, { spawnEvent: "thewilds:test_keep" }); if (v) e.triggerEvent(`thewilds:var_${v}`); p.sendMessage(`wild sprite ${e.id}`); },
  ks_find: (p, [id]) => { const e = world.getEntity(id); p.sendMessage(e ? `${e.typeId} valid ${e.isValid} at ${e.location.x.toFixed(2)},${e.location.y.toFixed(2)},${e.location.z.toFixed(2)} ${e.dimension.id}` : "not found"); },
  ks_mode: (p) => { for (const e of p.dimension.getEntities({ type: "thewilds:kindlesprite", location: p.location, maxDistance: 32 })) p.sendMessage(`sprite ${e.id} ${e.location.x.toFixed(2)},${e.location.y.toFixed(2)},${e.location.z.toFixed(2)} mode ${ksMode(e)} speed ${e.getComponent("minecraft:movement")?.currentValue} bonded ${!!e.getDynamicProperty("thewilds:bond")}`); },
  ks_release: (p, [bond]) => p.sendMessage(testRelease(bond)),
  ks_recapture: (p, [bond]) => p.sendMessage(testRecapture(bond)),
  armour: (p) => { for (const pl of world.getAllPlayers()) p.sendMessage(`${pl.name}: set ${fullSet(pl) ?? "-"}`); p.sendMessage(JSON.stringify(armourStats)); },
  lynx_info: (p) => { const d = p.dimension; let b; try { b = d.getBiome(p.location)?.id; } catch { /* */ }
    const ls = d.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 48 }); p.sendMessage(`biome ${b}: ${ls.length} lynx`); for (const l of ls) p.sendMessage(lynxInfo(l)); p.sendMessage(JSON.stringify(lynxStats)); },
  seat: (p, [owner]) => { const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; p.sendMessage(b ? `seated ${testSeat(b, owner)}` : "no beast"); },
  move: (p, [on]) => {
    if (moveRun !== undefined) { system.clearRun(moveRun); moveRun = undefined; }
    if (on !== "on") return p.sendMessage("move off");
    moveRun = system.runInterval(() => { for (const b of allBeasts()) { try { const r = (b.getRotation().y * Math.PI) / 180; b.applyImpulse({ x: -Math.sin(r) * 0.06, y: 0, z: Math.cos(r) * 0.06 }); } catch { /* */ } } }, 2);
    p.sendMessage("move on");
  },
  dbg: (p) => p.sendMessage(JSON.stringify(seatStats)),
  tame: (p, [owner]) => {                                // tame the nearest beast to a stand-in owner (no real player here)
    const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!b) return p.sendMessage("no beast");
    b.setDynamicProperty("thewilds:owner", owner); b.setDynamicProperty("thewilds:owner_name", owner); b.triggerEvent("thewilds:on_tame");
    system.runTimeout(() => p.sendMessage(`tamed: is_tamed ${!!b.getComponent("minecraft:is_tamed")}, seats ${b.getComponent("minecraft:rideable")?.seatCount}, variant ${b.getComponent("minecraft:variant")?.value}`), 2);
  },
  howdah: (p, [owner]) => {                              // build a howdah on the nearest beast: first with empty pockets, then with 25 emeralds
    const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!b) return p.sendMessage("no beast");
    if (owner) p = { ...p, id: owner };                  // acting as the beast's owner
    const pocket = (items) => ({ size: items.length, getItem: (i) => items[i], setItem: (i, it) => { items[i] = it; } });
    const poor = { ...p, getComponent: () => ({ container: pocket([]) }), playSound: () => {} };
    p.sendMessage(`poor player: ${buildHowdah(b, poor)}`);
    const purse = [new ItemStack("minecraft:emerald", 25)], rich = { ...p, getComponent: () => ({ container: pocket(purse) }), playSound: () => {} };
    p.sendMessage(`player with 25 emeralds: ${buildHowdah(b, rich)} Emeralds left: ${purse[0]?.amount ?? 0}`);
    system.runTimeout(() => p.sendMessage(`howdah: seats ${b.getComponent("minecraft:rideable")?.seatCount}, variant ${b.getComponent("minecraft:variant")?.value}, chest ${b.getComponent("minecraft:inventory")?.container?.size}`), 2);
  },
  wild_visit: (p) => { wildVisit(p); wildInfo(p); },
  wild_info: (p) => wildInfo(p),
  // Checkpoint D (0.0.22)
  caps: (p) => p.sendMessage(JSON.stringify(caps())),
  lm_why: (p, [key]) => p.sendMessage(explainSpots(p, key ?? "oni")),
  lm_plan: (p, [cx, cz]) => p.sendMessage(`seed ${world.seed}, salt ${worldSalt()}, cell ${cx},${cz}: ${JSON.stringify(Object.fromEntries(Object.entries(plan(+cx, +cz).kinds).map(([k, v]) => [k, v.state === "absent" ? "-" : `${v.ax},${v.az}`])))}`),
  lm_room: (p, [key]) => { const k = KINDS.find((x) => x.key === key); p.sendMessage(`${key} (${k.w}x${k.w}x${k.h}${k.flying ? ", flying" : ""}) room here: ${roomFor(p.dimension, k, Math.floor(p.location.x), Math.floor(p.location.y), Math.floor(p.location.z))}`); },
  // Checkpoint C (0.0.21)
  comp_hit: (p, [dmg, cause]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 32, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    const before = l.getComponent("minecraft:health").currentValue; l.applyDamage(+dmg || 5, { cause: cause ?? "entityAttack" });
    system.runTimeout(() => p.sendMessage(`${cause ?? "entityAttack"} ${dmg}: hp ${before} -> ${l.isValid ? l.getComponent("minecraft:health").currentValue : "DEAD"}, down ${l.isValid && isDown(l)}, at ${l.isValid ? `${l.location.x.toFixed(1)},${l.location.y.toFixed(1)},${l.location.z.toFixed(1)}` : "-"}, speed ${l.isValid ? l.getComponent("minecraft:movement")?.currentValue : "-"} | ${JSON.stringify(compStats)}`), 3); },
  comp_feed: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 32, closest: 1 })[0]; const hp = healDown(l); system.runTimeout(() => p.sendMessage(`fed: hp ${hp}, down ${isDown(l)}, mode ${l.getDynamicProperty("thewilds:mode")}, speed ${l.getComponent("minecraft:movement")?.currentValue}`), 2); },
  comp_list: (p, [owner]) => p.sendMessage(JSON.stringify(companionsOf(owner ?? "T1"))),
  comp_recall: (p, [owner]) => { const c = companionsOf(owner ?? "T1")[0]; if (!c) return p.sendMessage("none");
    const caller = { id: owner ?? "T1", isValid: true, location: p.location, dimension: p.dimension };
    recallCompanion(c[0], undefined, caller).then((r) => p.sendMessage(`recall to caller: ${r}`));
    system.runTimeout(() => recallCompanion(c[0], { x: p.location.x + 40, y: p.location.y, z: p.location.z, dim: p.dimension, dimId: p.dimension.id }, caller).then((r) => p.sendMessage(`recall to a spot 40 blocks from the caller: ${r}`)), 80); },
  comp_recall_other: (p) => { const c = companionsOf("T1")[0]; recallCompanion(c[0], { ...p.location, dim: p.dimension, dimId: p.dimension.id }, { id: "STRANGER" }).then((r) => p.sendMessage(`stranger recall: ${r}`)); },
  // Checkpoint B (0.0.20)
  mimic_ages: (p) => { const c = {}; for (const m of p.dimension.getEntities({ type: "thewilds:pebble_mimic" })) { const k = `${m.getComponent("minecraft:is_baby") ? "baby" : "adult"} size${m.getProperty("thewilds:size")} scale${m.getComponent("minecraft:scale")?.value}`; c[k] = (c[k] ?? 0) + 1; } p.sendMessage(JSON.stringify(c)); },
  clock: (p) => p.sendMessage(`absolute ${world.getAbsoluteTime()} day ${world.getTimeOfDay()} tick ${system.currentTick} wilds clock ${playTicks()}`),
  mimic_babies: (p, [n]) => { for (let i = 0; i < (+n || 100); i++) p.dimension.spawnEntity("thewilds:pebble_mimic", { x: p.location.x + (i % 10), y: p.location.y, z: p.location.z + Math.floor(i / 10) }, { spawnEvent: "minecraft:entity_born" }); p.sendMessage(`born ${n}`); },
  who: (p) => { for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 6, families: ["wilds"] })) p.sendMessage(`${e.typeId} name="${e.nameTag}" ${JSON.stringify(snapshot(e))}`); },
  roost_place: (p) => { const b = p.dimension.getBlock(p.location); b.setType("thewilds:aetherseed_roost"); p.sendMessage(`place: ${placeRoost(b, undefined)}`); },
  roost_assign: (p) => { const k = Object.keys(roostList()).find((x) => { const o = roostList()[x]; return Math.hypot(o.x - p.location.x, o.z - p.location.z) < 3; }); p.sendMessage(k ? assignNearest(k) : "no roost here"); },
  roost_free: (p) => { const k = Object.keys(roostList()).find((x) => { const o = roostList()[x]; return Math.hypot(o.x - p.location.x, o.z - p.location.z) < 3; }); if (k) freeRoost(k); p.sendMessage(k ? "freed" : "no roost here"); },
  roost_list: (p) => { const r = roostList(); p.sendMessage(`${Object.keys(r).length} roosts: ${JSON.stringify(r)} | ${JSON.stringify(roostStats)} | move ${JSON.stringify(moveStats)}`);
    for (const s of p.dimension.getEntities({ type: "thewilds:aetherseed", location: p.location, maxDistance: 48 })) p.sendMessage(`  seed ${s.location.x.toFixed(1)},${s.location.y.toFixed(1)},${s.location.z.toFixed(1)} roost=${s.getDynamicProperty("thewilds:roost") ?? "-"}`); },
  crop: (p, [id, stage]) => { const b = p.dimension.getBlock(p.location); p.dimension.getBlock({ ...p.location, y: p.location.y - 1 }).setType("minecraft:farmland"); try { b.setType(id); } catch (err) { return p.sendMessage(`${id}: ${err}`); } p.sendMessage(`${id} stage ${stageOf(b)}`); },
  crop_stage: (p) => { const b = p.dimension.getBlock(p.location); p.sendMessage(`${b.typeId} stage ${stageOf(b)}`); },
  mimic_visit: (p, [force]) => p.sendMessage(`${mimicVisit(p, force === "force")} | ${JSON.stringify(mimicLifeStats)} ${JSON.stringify(lifeStats)}`),
  baby: (p, [type, look]) => { const e = p.dimension.spawnEntity(type, p.location, { spawnEvent: "minecraft:entity_born" }); system.runTimeout(() => p.sendMessage(`${type} baby: ${JSON.stringify(snapshot(e))} affinity ${e.getProperty?.("thewilds:affinity") ?? "-"} | ${JSON.stringify(lifeStats)}`), 3); },
  fed: (p) => { for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 6, families: ["wilds"] })) e.setDynamicProperty("thewilds:fed_at", playTicks()); p.sendMessage("all creatures here count as just fed"); },
  grow_all: (p) => { for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 48, families: ["wilds"] })) { const at = e.getDynamicProperty("thewilds:born_at"); if (at !== undefined) e.setDynamicProperty("thewilds:born_at", at - 30000); } p.sendMessage("babies here now count as old enough"); },
  // Checkpoint A (0.0.19)
  sq_remove: (p) => { const e = p.dimension.getEntities({ location: p.location, maxDistance: 64 }).find((x) => x.getDynamicProperty("thewilds:sq")); if (!e) return p.sendMessage("none"); p.sendMessage(`removed ${e.typeId} quietly (no death)`); e.remove(); },
  sq_fake: (p) => { const cx = Math.floor(p.location.x / 750), cz = Math.floor(p.location.z / 750); world.setDynamicProperty(`thewilds:sq:tuskbeast:${cx},${cz}`, JSON.stringify({ v: 2, s: "live", id: null, t: Date.now() - 61000 })); p.sendMessage("fake reservation with no creature, 61 s old"); },
  zombies: (p) => p.sendMessage(p.dimension.getEntities({ type: "minecraft:zombie" }).map((z) => `${Math.floor(z.location.x)},${Math.floor(z.location.y)},${Math.floor(z.location.z)} spell=${z.getDynamicProperty("thewilds:spell") ?? "-"}`).join("; ") || "no zombies"),
  // a stand-in player with a 9-slot inventory: slot 0 holds the given items
  txn: (p, [what]) => {
    const slots = Array(9).fill(undefined), log = [];
    const fake = (sel = 0) => ({ id: "T1", name: "Tester", isValid: true, dimension: p.dimension, location: p.location, selectedSlotIndex: sel,
      getGameMode: () => "Survival", sendMessage: (m) => log.push(m),
      getComponent: () => ({ container: { size: 9, getItem: (i) => slots[i]?.clone(), setItem: (i, it) => { slots[i] = it?.clone(); }, addItem: (it) => { const k = slots.findIndex((x) => !x); if (k < 0) return it; slots[k] = it.clone(); return undefined; } } }) });
    const seed = () => p.dimension.getEntities({ type: "thewilds:aetherseed", location: p.location, maxDistance: 8, closest: 1 })[0];
    const show = () => slots.map((x, i) => (x ? `${i}:${x.typeId.split(":")[1]}x${x.amount}` : "")).filter(Boolean).join(" ");
    slots[0] = new ItemStack(EMPTY, 3);
    if (what === "switched") { p.sendMessage(`catch after switching slot: ${catchWith(fake(4), 0, seed())} | ${show()} | seed still here: ${!!seed()}`); return; }
    if (what === "busy") { lock(seed()); p.sendMessage(`catch while busy: ${catchWith(fake(), 0, seed())} | ${show()}`); unlock(seed()); return; }
    if (what === "far") { const s = seed(); s.teleport({ ...p.location, x: p.location.x + 10 }); p.sendMessage(`catch from 10 blocks: ${catchWith(fake(), 0, s)} | ${show()}`); s.teleport(p.location); return; }
    const r1 = catchWith(fake(), 0, seed());
    const full = slots.find((x) => x?.typeId.startsWith("thewilds:cage_")), fslot = slots.indexOf(full);
    p.sendMessage(`catch: ${r1} | ${show()} | seed still here: ${!!seed()}`);
    const caught = slots[fslot].getDynamicProperty("thewilds:caught");
    if (what === "moved") { slots[7] = slots[fslot]; slots[fslot] = undefined; p.sendMessage(`release after moving the cage: ${releaseWith(fake(fslot), fslot, full.typeId, caught, p.location)} | ${show()} | seed: ${!!seed()}`); return; }
    p.sendMessage(`release: ${releaseWith(fake(fslot), fslot, full.typeId, caught, p.location)} | ${show()} | seed: ${!!seed()}`);
    p.sendMessage(`release again with the same cage: ${releaseWith(fake(fslot), fslot, full.typeId, caught, p.location)} | ${show()}`);
  },
  senddown: (p, [who]) => {                                // who: a player id (T1 = the beast's owner in these tests)
    const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 24, closest: 1 })[0];
    const before = b.getComponent("minecraft:rideable").getRiders().length;
    dismountCrew(b, { id: who, sendMessage: (m) => p.sendMessage(`  to ${who}: ${m}`) });
    p.sendMessage(`${who}: riders ${before} -> ${b.getComponent("minecraft:rideable").getRiders().length}`);
  },
  sq_check: (p) => { for (const s of allSpawners()) { s.reconcile(p); p.sendMessage(s.info(p)); } p.sendMessage(JSON.stringify(spawnerStats)); },
  tusk_hit: (p, [who]) => {                               // who: crew (riding this beast) | mounted (skeleton riding a spider) | foot (guard on foot)
    const b = p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 24, closest: 1 })[0]; if (!b) return p.sendMessage("no beast");
    const h = b.getComponent("minecraft:health"), before = h.currentValue;
    let a;
    if (who === "crew") a = b.getComponent("minecraft:rideable").getRiders().find((r) => /^guilds(plus)?:merc_/.test(r.typeId));
    else if (who === "mounted") { const m = p.dimension.spawnEntity("minecraft:spider", { ...p.location, x: p.location.x + 6 }); a = p.dimension.spawnEntity("minecraft:skeleton", m.location); m.getComponent("minecraft:rideable").addRider(a); }
    else if (who === "other") a = p.dimension.getEntities({ families: ["ironhome_mercenary"], location: p.location, maxDistance: 48 }).find((m) => { const r = m.getComponent("minecraft:riding")?.entityRidingOn; return r?.typeId === "thewilds:tuskbeast" && r.id !== b.id; });
    else a = p.dimension.getEntities({ families: ["ironhome_mercenary"], location: p.location, maxDistance: 32 }).find((m) => !m.getComponent("minecraft:riding"));
    if (!a) return p.sendMessage(`no attacker for ${who}`);
    b.applyDamage(10, { cause: "entityAttack", damagingEntity: a });
    system.runTimeout(() => p.sendMessage(`${who} (${a.typeId}, riding ${a.getComponent("minecraft:riding")?.entityRidingOn?.typeId ?? "nothing"}): health ${before} -> ${h.currentValue} | ${JSON.stringify(immunityStats)}`), 2);
  },
  // Mimic drops (0.0.17): what each form drops, large and small, with a pickaxe and with a sword; then really drop one set here
  mimic_drops: (p) => {
    const rows = FORMS_LIST.map((f, i) => `${f}: L ${JSON.stringify(dropsFor(i, true, "minecraft:wooden_pickaxe"))} S ${JSON.stringify(dropsFor(i, false, "minecraft:netherite_pickaxe"))} sword ${JSON.stringify(dropsFor(i, true, "minecraft:diamond_sword"))}`);
    for (const r of rows) p.sendMessage(r);
    for (const [item, n] of dropsFor(0, true, "minecraft:iron_pickaxe")) p.dimension.spawnItem(new ItemStack(item, n), p.location);
  },
  // Spawn eggs (0.0.16): hatch every egg in a row along x
  eggs: (p) => {
    const made = EGGS.map((g, i) => hatch(g.id, p.dimension, { x: p.location.x + i * 2, y: p.location.y, z: p.location.z }));
    system.runTimeout(() => p.sendMessage(made.map((e, i) => { const v = (id) => e.getComponent(id)?.value; const g = EGGS[i];
      return `${g.creature}/${g.look}=${e.typeId.split(":")[1]} mark ${v("minecraft:mark_variant") ?? "-"}${e.typeId.endsWith("mimic") ? ` form ${e.getProperty("thewilds:form")} size ${e.getProperty("thewilds:size")}` : e.typeId.endsWith("seed") ? ` form ${e.getProperty("thewilds:form")}` : ""}`; }).join("; ") + ` | ${JSON.stringify(eggStats)}`), 3);
  },
  // Bloomling (0.0.15)
  bloom_looks: (p) => { const r = looksAt(p.dimension, { x: Math.floor(p.location.x), y: Math.floor(p.location.y), z: Math.floor(p.location.z) }); p.sendMessage(`${r.biome}, ${r.day ? "day" : "night"}: ${r.looks.join(", ") || "none"}`); },
  bloom_spawn: (p, [look]) => { spawnBloomling(p.dimension, p.location, look ?? "original"); p.sendMessage(`spawned ${look ?? "original"}`); },
  bloom_visit: (p, [force]) => p.sendMessage(`visit: ${bloomVisit(p, force === "force")} | ${JSON.stringify(bloomStats)}`),
  bloom_breed: (p, [a, b]) => {                           // two parents of looks a and b, then a baby born next to them
    spawnBloomling(p.dimension, p.location, a, false); spawnBloomling(p.dimension, { ...p.location, x: p.location.x + 1 }, b, false);
    system.runTimeout(() => { p.dimension.spawnEntity("thewilds:bloomling", { ...p.location, z: p.location.z + 0.5 }, { spawnEvent: "minecraft:entity_born" }); }, 2);
    system.runTimeout(() => { const kids = p.dimension.getEntities({ type: "thewilds:bloomling", location: p.location, maxDistance: 3 }).filter((x) => x.getComponent("minecraft:is_baby"));
      p.sendMessage(`babies: ${kids.map((k) => BLOOM_LOOKS[k.getComponent("minecraft:mark_variant")?.value ?? 0]).join(", ")} | ${JSON.stringify(bloomStats)}`); }, 8);
  },
  bloom_list: (p) => { const c = {}; for (const b of p.dimension.getEntities({ type: "thewilds:bloomling", location: p.location, maxDistance: 64 })) { const k = `${BLOOM_LOOKS[b.getComponent("minecraft:mark_variant")?.value ?? 0]}${b.getComponent("minecraft:is_baby") ? "(baby)" : ""}${b.getComponent("minecraft:persistent") ? "" : "(wild)"}`; c[k] = (c[k] ?? 0) + 1; } p.sendMessage(JSON.stringify(c)); },
  // Frost Lynx (0.0.14)
  lynx_tame: (p, [owner]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    l.triggerEvent("thewilds:on_tame"); l.setDynamicProperty("thewilds:owner", owner ?? "test"); l.setDynamicProperty("thewilds:mode", "follow"); system.runTimeout(() => p.sendMessage(lynxInfo(l)), 2); },
  lynx_mode: (p, [mode]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx"); setMode(l, mode); system.runTimeout(() => p.sendMessage(lynxInfo(l)), 2); },
  lynx_coat: (p, [c]) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; if (!l) return p.sendMessage("no lynx");
    l.triggerEvent(`thewilds:coat_${c ?? "silver"}`); system.runTimeout(() => p.sendMessage(lynxInfo(l)), 2); },   // silver | snow | copper
  lynx_trick: (p) => { const l = p.dimension.getEntities({ type: "thewilds:frost_lynx", location: p.location, maxDistance: 16, closest: 1 })[0]; p.sendMessage(l ? `trick ${reward(undefined, l)} | ${JSON.stringify(lynxStats)}` : "no lynx"); },
  // Cage (0.0.13): catch the nearest creature, then let it out here (optionally as if kept N minutes)
  cage_catch: (p) => {
    const e = p.dimension.getEntities({ location: p.location, maxDistance: 16, families: ["wilds"] }).filter((x) => x.typeId !== "thewilds:seat_keeper")
      .sort((a, b) => Math.hypot(a.location.x - p.location.x, a.location.z - p.location.z) - Math.hypot(b.location.x - p.location.x, b.location.z - p.location.z))[0];
    if (!e) return p.sendMessage("nothing to catch");
    if (!CAGEABLE[e.typeId]) return p.sendMessage(`${e.typeId}: won't fit in a cage`);
    cageHeld = capture(e);
    p.sendMessage(`caught: ${cageHeld.typeId}, hp ${cageHeld.getDynamicProperty("thewilds:hp")}, lore ${JSON.stringify(cageHeld.getLore())}, ${e.isValid ? "still in the world!" : "gone from the world"}`);
  },
  cage_release: (p, [minutes]) => {
    if (!cageHeld) return p.sendMessage("nothing caged");
    if (minutes) cageHeld.setDynamicProperty("thewilds:caught", playTicks() - Math.round(+minutes * 1200));
    const e = release(cageHeld, p.dimension, p.location); cageHeld = undefined;
    system.runTimeout(() => p.sendMessage(`released ${e.typeId}: form ${e.getProperty("thewilds:form")}, look ${e.getComponent("minecraft:mark_variant")?.value}, hp ${e.getComponent("minecraft:health")?.currentValue} | ${JSON.stringify(cageStats)}`), 2);
  },
  // Aetherseed (0.0.12)
  seed_spawn: (p, [form]) => { spawnSeed(p.dimension, p.location, form ?? "original"); p.sendMessage(`spawned ${form ?? "original"}`); },
  seed_visit: (p) => { seedSpawner.visit(p); p.sendMessage(seedSpawner.info(p)); },
  seed_age: (p, [h]) => p.sendMessage(seedSpawner.age(p, (+h || 0) * 3600 * 1000)),
  seed_light: (p) => p.sendMessage(seedReport(p)),
  seed_bonemeal: (p) => { const s = p.dimension.getEntities({ type: "thewilds:aetherseed", location: p.location, maxDistance: 16, closest: 1 })[0]; p.sendMessage(s ? `now ${boneMeal(s)}` : "no seed"); },
  seed_zombie: (p) => { const s = p.dimension.getEntities({ type: "thewilds:aetherseed", location: p.location, maxDistance: 16, closest: 1 })[0]; p.sendMessage(s ? summonZombie(s) : "no seed"); },
  seed_snuff: (p) => { const s = p.dimension.getEntities({ type: "thewilds:aetherseed", location: p.location, maxDistance: 16, closest: 1 })[0]; p.sendMessage(s ? `snuffed ${snuff(s)}` : "no seed"); },
  seed_village: (p, [force]) => p.sendMessage(`village: ${villageCheck(p, force === "force")}`),
  forms: (p) => {                                        // form (saved) and look (mark_variant) must match
    let ok = 0, bad = 0;
    for (const t of ["thewilds:pebble_mimic", "thewilds:aetherseed"]) for (const e of p.dimension.getEntities({ type: t })) { if (e.getProperty("thewilds:form") === (e.getComponent("minecraft:mark_variant")?.value ?? 0)) ok++; else bad++; }
    p.sendMessage(`forms matching their look: ${ok}, not matching: ${bad}`);
  },
  biomes: (p) => { try { p.sendMessage(`biome here: ${p.dimension.getBiome(p.location)?.id}`); } catch (err) { p.sendMessage(`${err}`); } },   // TW-01: BiomeTypes is not in @minecraft/server 2.6.0
  looks: (p) => { for (const b of p.dimension.getEntities({ type: "thewilds:tuskbeast", location: p.location, maxDistance: 400 })) { const c = (id) => b.getComponent(id)?.value; p.sendMessage(`beast ${Math.floor(b.location.x)} ${Math.floor(b.location.y)} ${Math.floor(b.location.z)}: kind ${c("minecraft:mark_variant")} (${b.getDynamicProperty("thewilds:kind")}), build ${c("minecraft:variant")}, wounded ${c("minecraft:skin_id")}`); } },
  wild_age: (p, [h]) => wildAge(p, (+h || 0) * 3600 * 1000),
  invite_check: (p) => {                                 // the invite rules with stand-in players (no real players on the test server)
    const fake = (id, name) => ({ id, name, sendMessage: (m) => p.sendMessage(`  to ${name}: ${m}`) });
    const own = fake("wt_owner", "Olly"), pip = fake("wt_pip", "Pip"), sam = fake("wt_sam", "Sam");
    const beast = { getDynamicProperty: (k) => ({ "thewilds:owner": own.id, "thewilds:owner_name": own.name })[k] };
    const ride = () => `Olly ${mayRide(own, beast)}, Pip ${mayRide(pip, beast)}, Sam ${mayRide(sam, beast)}`;
    p.sendMessage(`before: ${ride()}`); toggleInvite(own, pip); p.sendMessage(`Pip invited: ${ride()}`);
    toggleInvite(own, pip); p.sendMessage(`tapped again: ${ride()}`);
    toggleInvite(own, sam); uninvite(own, "sAm"); p.sendMessage(`typed uninvite: ${ride()}`);
    const free = { getDynamicProperty: () => undefined }; p.sendMessage(`unowned beast, Sam may ride: ${mayRide(sam, free)}`);
  },
  tower: (p) => { for (const b of allBeasts()) p.sendMessage(towerReport(b)); },
  invites: (p, [owner]) => p.sendMessage(`invites of ${owner}: ${JSON.stringify(invites(owner))}`),
  report: (p) => {
    p.sendMessage(`guilds=${guildsPresent()} tower=${seatStats.towerShots} bolts=${seatStats.bolts} boltHits=${seatStats.boltHits} native=${seatStats.nativeShots} ff=${guardStats.mode}/${guardStats.blocked}/${guardStats.refunded} pulses=${pulseStats.pulses} changes=${pulseStats.changes}`);
    for (const l of seatReport()) p.sendMessage(l);
  },
  mimic_spawn: (p, [n]) => mimicSpawn(p, parseInt(n, 10)),
  mimic_census: (p) => mimicCensus(p),
  mimic_gold: (p) => {                                   // put every loaded mimic on a gold block (a rare-tier form)
    let n = 0;
    for (const m of p.dimension.getEntities({ type: "thewilds:pebble_mimic" })) {
      const l = m.location, b = { x: Math.floor(l.x), y: Math.floor(l.y) - 1, z: Math.floor(l.z) };
      try { p.dimension.getBlock(b).setType("minecraft:gold_block"); m.teleport({ x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 }); n++; } catch { /* */ }
    }
    p.sendMessage(`gold under ${n} mimics`);
  },
  mimic_verify: (p) => {                                 // the P0-4 rule: no mimic may hold a form above its affinity
    const TIER = [0, 0, 0, 0, 0, 1, 1, 2, 3, 4]; let bad = 0, n = 0; const forms = {};
    for (const m of p.dimension.getEntities({ type: "thewilds:pebble_mimic" })) {
      n++; const a = m.getProperty("thewilds:affinity"), f = m.getProperty("thewilds:form");
      forms[`${a}:${f}`] = (forms[`${a}:${f}`] ?? 0) + 1;
      if (TIER[f] > a) bad++;
    }
    p.sendMessage(`mimics ${n}, violations ${bad}, affinity:form counts ${JSON.stringify(forms)}`);
  },
  mimic_snapshot: (p) => { const s = {}; for (const m of p.dimension.getEntities({ type: "thewilds:pebble_mimic" })) s[m.id] = m.getProperty("thewilds:affinity"); world.setDynamicProperty("thewilds:test_snapshot", JSON.stringify(s)); p.sendMessage(`snapshot ${Object.keys(s).length}`); },
  mimic_compare: (p) => {
    const s = JSON.parse(world.getDynamicProperty("thewilds:test_snapshot") ?? "{}"); let same = 0, diff = 0, gone = 0;
    for (const [id, a] of Object.entries(s)) { const m = world.getEntity(id); if (!m) { gone++; continue; } if (m.getProperty("thewilds:affinity") === a) same++; else diff++; }
    p.sendMessage(`after reload: same ${same}, changed ${diff}, not loaded ${gone}`);
  },
  durability: (p) => durabilityTest(p),
  visit: (p) => { visit(p); landmarkInfo(p); },
  audit: (p) => landmarkAudit(p),
  seed: (p, [form]) => seedForm(p, form),
  garden: (p) => {                                       // a test garden around x y z (y = ground level)
    const d = p.dimension, { x, y, z } = p.location, set = (dx, dy, dz, id) => d.getBlock({ x: x + dx, y: y + dy, z: z + dz }).setType(id);
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { set(dx, -1, dz, "minecraft:grass_block"); for (let dy = 0; dy < 4; dy++) set(dx, dy, dz, "minecraft:air"); }
    for (const [dx, dz] of [[-2, -2], [-2, -1], [-2, 0], [-1, -2]]) { set(dx, -1, dz, "minecraft:farmland"); set(dx, 0, dz, "minecraft:wheat"); }
    for (const [dx, dz] of [[2, 2], [2, -2]]) set(dx, 0, dz, "minecraft:poppy");
    set(-2, 0, 2, "minecraft:oak_sapling");
    set(3, 0, 0, "minecraft:flower_pot"); set(3, 0, 1, "minecraft:flower_pot");
    system.runTimeout(() => { for (const [dx, dz] of [[3, 0], [3, 1]]) { try { d.runCommand(`setblock ${x + dx} ${y} ${z + dz} flower_pot`); } catch { /* */ } } }, 1);
    p.sendMessage("garden ready: 4 wheat, 2 poppies, 1 oak sapling, 2 flower pots");
  },
  garden_state: (p) => {
    const d = p.dimension, { x, y, z } = p.location, out = {};
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { const b = d.getBlock({ x: x + dx, y, z: z + dz }); if (b && !b.isAir) { const g = b.permutation.getState("growth"); const k = b.typeId.replace("minecraft:", "") + (g !== undefined ? `@${g}` : ""); out[k] = (out[k] ?? 0) + 1; } }
    p.sendMessage(`garden: ${JSON.stringify(out)}`);
  },
};
system.afterEvents.scriptEventReceive.subscribe(guard("test", (e) => {
  if (e.id !== "thewilds:test") return;
  const [cmd, x, y, z, ...a] = (e.message ?? "").trim().split(/\s+/);
  const t = TESTS[cmd]; const p = stand(+x || 0, +y || 0, +z || 0);
  if (!t) return p.sendMessage(`unknown test ${cmd}`);
  t(p, a);
}));
