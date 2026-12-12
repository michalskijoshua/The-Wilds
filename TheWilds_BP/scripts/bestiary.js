// The Wilds Field Guide (TW-78 0.0.30; Phase II discovery 0.0.34). Craft it (book + wheat seeds), use it, pick a page.
// Plain, child-friendly pages: where it lives, how to meet it, what it eats, how to keep, carry or breed it, what it
// gives and what to watch out for. Everything essential is visible from the start: nothing is hidden behind discovery.
// Seen (master §18.9): each player's own list of creatures and looks they have met (a player dynamic property,
// thewilds:seen, kept through saves and in every dimension). A creature counts as seen after you stay within 16 blocks of it
// (48 for the wonders) for 2 seconds, or when you tap it. The first time, a small note appears above the hotbar.
// Creative players don't collect. No rewards, no currency: the guide just shows "Seen 3 of 7 looks".
// Checks are staggered: every second at most two players are looked at, with one nearby-entity query each.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard, dist } from "./core/util.js";
import { WILD } from "./wildlife_data.js";
import { LOOKS as BLOOM_LOOKS } from "./bloomling.js";
import { FORMS as MIMIC_FORMS } from "./mimic/affinity.js";

export const GUIDE = "thewilds:field_guide";
const title = (s) => s.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const mv = (e) => e.getComponent("minecraft:mark_variant")?.value ?? 0;
const vv = (e) => e.getComponent("minecraft:variant")?.value ?? 0;
// typeId -> { page, looks, lookOf, far (landmark radius) }
const SEEN = {
  "thewilds:frost_lynx": { page: "Frost Lynx", looks: ["Silver", "Snow White", "Copperwood"], lookOf: vv },
  "thewilds:kindlesprite": { page: "Kindlesprite", looks: ["Hearth", "Autumn", "Frost", "Verdant", "Umbral"], lookOf: vv },
  "thewilds:tuskbeast": { page: "Tuskbeast", looks: ["Savanna", "Badlands", "Tundra"], lookOf: mv },
  "thewilds:pebble_mimic": { page: "Pebble Mimic", looks: MIMIC_FORMS.map((f) => title(f.name ?? f.key ?? "stone")), lookOf: mv },
  "thewilds:aetherseed": { page: "Aetherseed", looks: ["Original", "Bloom", "Withered"], lookOf: (e) => e.getProperty("thewilds:form") ?? 0 },
  "thewilds:bloomling": { page: "Bloomling", looks: BLOOM_LOOKS.map(title), lookOf: mv },
  "thewilds:oni_cairn": { page: "Wonders", looks: ["Oni Cairn"], lookOf: () => 0, far: 48 },
  "thewilds:meadow_colossus": { page: "Wonders", looks: ["Meadow Colossus"], lookOf: () => 0, far: 48 },
  "thewilds:serpentwreath": { page: "Wonders", looks: ["Serpentwreath"], lookOf: () => 0, far: 48 },
};
const NEW = { carapex: "Carapex", gloom_moth: "Gloom Moth", shelltortoise: "Shelltortoise", tumbletusk: "Tumbletusk", cliffjaw: "Cliffjaw",
  sprucewarden: "Sprucewarden", timberhorn: "Timberhorn", vinecrawler: "Vinecrawler", vinecrawler_broodling: "Vinecrawler" };
for (const [k, page] of Object.entries(NEW)) if (WILD[k]) SEEN[`thewilds:${k}`] = { page, looks: WILD[k].names, lookOf: vv, key: k };

const PAGES = [
  { name: "Frost Lynx", icon: "§b", text: [
    "§lWhere:§r taiga forests, snowy taiga, groves and snowy plains. Comes in three coats: Snow White (snowy places), Silver (anywhere) and Copperwood (its summer coat, never in snow).",
    "§lMeeting one:§r it is shy and runs from people. §eSneak§r and hold raw meat and it will let you come close.",
    "§lTaming:§r feed it raw meat (beef, pork, mutton, chicken or rabbit). It may take a few tries.",
    "§lA hurt lynx:§r sometimes you find one resting and limping. Feed it raw meat until it is better, and it will choose you as its friend.",
    "§lYour lynx:§r tap it with an empty hand: Follow, Stay or Wander. It protects you.",
    "§lFeeding:§r raw meat heals your lynx by 2 hearts every time and makes it do a trick: a spin, a paw, a listen, or it hides and pops back out.",
    "§lIf it gets hurt:§r it never dies; it lies down knocked out. Feed it raw meat to help it up. It is saved from lava, water and falling out of the world.",
    "§lLost it?§r Use your Companion Whistle (bone + iron nugget) to call it back.",
    "§lGives:§r fur. It does not have babies."] },
  { name: "Kindlesprite", icon: "§6", text: [
    "§lWhere:§r drifting through forests at dusk and at night. Hearth in most forests, Autumn in birch and dark forests, Frost in the snow, Verdant in jungles and swamps, Umbral in the pale, cursed Pale Garden.",
    "§lMaking friends:§r place a lantern near one and wait. A newly placed lantern calls for 20 minutes. Tap a lantern with an empty hand and it keeps calling until a sprite comes (or you break it). A sprite floats over and flies inside: the lantern is now its home.",
    "§lYour lantern:§r break it to carry it. Use it in the air to let the sprite out. Hold the lantern and the sprite follows you, even through portals. Place or hang the lantern and it stays close by. Use the lantern again to call it back inside.",
    "§lLost sprite?§r Use its lantern (or tap the placed lantern). If the sprite is far away, in another world or out of reach, the bond pulls it straight home into the lantern.",
    "§lGifts:§r you can give a lantern to a friend. Whoever holds the lantern looks after the sprite.",
    "§lPowers (only when it is out):§r Hearth pushes monsters away. Autumn helps crops grow. Frost slows monsters down. Verdant heals players nearby.",
    "§cUmbral calls monsters to it from far away. Be ready to fight!",
    "§lSafe:§r a bonded sprite never dies; if it is hurt badly it hides back in its lantern."] },
  { name: "Tuskbeast", icon: "§e", text: [
    "§lWhere:§r savannas, badlands and snowy tundra. Each place has its own kind. Only one lives in a big area.",
    "§lTaming:§r climb on and hold on until it stops throwing you off, or feed it first (hay bales work best).",
    "§lCareful:§r a wild Tuskbeast that you hit will charge at you and ram you!",
    "§lYour Tuskbeast:§r sneak and tap it with an empty hand for its menu. It kneels while the menu is open.",
    "§lHowdah:§r build one from the menu for 20 emeralds. Then up to 4 riders or guards fit, and it has an arrow chest.",
    "§lHowdah modes:§r §2Defensive§r (the start): the guards only shoot hostile mobs: zombies, skeletons, pillagers, Cliffjaws, Vinecrawlers, other add-ons' monsters. Never players or anyone's hires. §cAttack§r: they also shoot other creatures, players who are not your friends (only if the world allows PvP), and neutral or enemy guilds' players and hires, even in their towns. Never in either mode: you, your riders, your own and allied guilds, your pets, and villagers and farm animals inside a town. The owner, or an invited driver, switches it in the menu. It is not the world's Peaceful setting.",
    "§lStomp:§r while you drive, press jump. It rears up and stomps, knocking monsters in front of it away (not through walls).",
    "§lFriends:§r invite other players from the menu so they can ride too.",
    "§lHurt:§r a badly hurt Tuskbeast is wounded and slow until it heals."] },
  { name: "Pebble Mimic", icon: "§7", text: [
    "§lWhere:§r on stony ground and in caves. It looks like a little rock that wakes up.",
    "§lChanging:§r the first block it touches decides what it turns into: stone, moss, sand, clay, coal... and rarely copper, iron, gold, diamond or even netherite! It only changes once.",
    "§lNot every Mimic can become rare:§r each one is born able to reach only some materials. Most can only turn common (stone, moss, sand, clay, coal); a few can reach copper or iron; very few gold, diamond or netherite. Touching a richer block does nothing if it can't.",
    "§lBreeding:§r feed two grown Mimics cobblestone. Babies grow up in 20 minutes; feeding a baby cobblestone helps it grow. Lead them with cobblestone in your hand.",
    "§lHarvesting:§r only a §epickaxe§r works. A Mimic mined with a pickaxe drops what it is made of. Hit with anything else, it drops nothing."] },
  { name: "Aetherseed", icon: "§d", text: [
    "§lWhere:§r Original in leafy forests, Bloom in cherry groves, Withered in dark forests and swamps (and sometimes near villages).",
    "§lOriginal:§r helps nearby crops grow. §lBloom:§r ripens saplings and spreads flowers.",
    "§cWithered:§r it makes crops shrink and plants die, puts out torches and can call zombies. It follows anyone holding a torch!",
    "§lHealing it:§r give a Withered one bone meal. It turns into an Original or a Bloom. Bone meal also swaps Original and Bloom.",
    "§lA home:§r place an Aetherseed Roost and pick a nearby Aetherseed from its menu. It stays close to its Roost. Roosts must be 8 blocks apart.",
    "§lCarrying:§r catch it in a Cage. Careful: after 30 minutes in a cage it becomes Withered."] },
  { name: "Bloomling", icon: "§a", text: [
    "§lWhere:§r meadows and flowery places, in groups. There are 8 kinds, each with its own flower.",
    "§lShy:§r it runs from people who don't sneak, and from foxes, wolves, cats and lynxes.",
    "§lFood:§r it eats flowers.",
    "§lBreeding:§r give two grown Bloomlings a small flower. The baby looks like one of its parents.",
    "§lCarrying:§r catch it with a Cage; it keeps its name, health and age."] },
  { name: "Wonders", icon: "§5", text: [
    "§lOni Cairn:§r a huge stone guardian who lives alone among cherry trees. Very rare. It paces under its trees and warns you if you come close. It can't be hurt... unless you challenge it.",
    "§lThe trial:§r hold an §damethyst shard§r and tap the Oni Cairn, then choose Challenge (the shard is used up). Friends can join by tapping it. It fights only the players in the trial, and only near its trees. It sweeps and slams its club; when it is hurt it throws petals, and near the end it spins a ring of petals.",
    "§lIf everyone falls or leaves:§r after 30 seconds it calms down again, fully healed. You can try again with another shard.",
    "§lWinning:§r it never dies. It puts its club away, bows and rests forever, and gives ONE §dOni Heart§r to the player who challenged it. The heart makes Thornweave for Thorn Druid armour.",
    "§lMeadow Colossus:§r a gentle giant that wanders the meadows and plains. Sometimes flowers grow all around it, and small animals come to visit. If you hurt it, it warns you and curls into a boulder. Hit it again after it wakes and it will knock you away once, then curl up again. Leave it in peace!",
    "§lSerpentwreath:§r a long, shining sky serpent that circles high above the tallest mountain peaks. Look up!",
    "§lThey come back:§r if a wonder is lost, another may appear in its place after a few days."] },
  { name: "Carapex", icon: "§3", text: [
    "§lWhere:§r a big beetle-like insect that visits flowers. Seven colours: Original (forests and birch woods), Cloverwing (meadows and flower forests), Duneglass (deserts), Sunband (savannas), Moonwing (dark forests), Emberback (badlands) and Mossback (taigas).",
    "§lFlowers:§r it flies from flower to flower and rests beside them. Now and then, on a sunny day, a new flower grows where it rested.",
    "§lCareful:§r it is calm, but if you hit it, it warns you, then bites or swoops down at you. Walk away and it stops.",
    "§lGives:§r 2 to 4 scutes of its own colour when a player defeats it. 24 scutes make a Carapax armour set."] },
  { name: "Gloom Moth", icon: "§9", text: [
    "§lWhere:§r a soft, glowing moth of the night. It drifts through dark forests, swamps, mangroves and lush caves.",
    "§lLanterns:§r it loves the light of lanterns and hovers next to them for a while. It sometimes lands on a block to rest.",
    "§lCareful:§r if you hit it, it flutters away, then blows ONE gust of wind at you if you are close.",
    "§lGives:§r 2 to 4 Gloomwing Membranes when a player defeats it. 24 make a Gloom Moth armour set."] },
  { name: "Shelltortoise", icon: "§2", text: [
    "§lWhere:§r a slow, peaceful tortoise. Eight kinds: Shelltortoise (plains), Canopyback (jungles), Claycrest (rivers), Cragback (mountains), Duneback (deserts), Petalcap (meadows), Snowcap (snowy places) and Sporeback (mushroom fields and dark forests).",
    "§lFriendly:§r it grazes and naps. If it gets hurt it hides in its shell and peeks out again when all is calm.",
    "§lGives:§r nothing. Just enjoy watching it!"] },
  { name: "Tumbletusk", icon: "§6", text: [
    "§lWhere:§r a small tusked grazer that lives in herds. Twelve coats, one for almost every land: plains, savannas, swamps, meadows, snowy slopes, rocky hills, birch woods, taigas, badlands, snowy plains, mushroom fields and warm plains.",
    "§lFriendly:§r it forages, lies down to rest and runs away if it gets hurt.",
    "§lNote:§r the Frostglass Tumbletusk is a coat colour, not the Frostglass armour.",
    "§lGives:§r nothing."] },
  { name: "Cliffjaw", icon: "§c", text: [
    "§lWhere:§r a rare flying hunter of cliffs and peaks: Cliffjaw (mountains), Acaciacrest (savanna plateaus), Cinderback (badlands) and Sandveil (desert cliffs).",
    "§cDanger:§r if you are out in the open near its cliffs, it warns you with a screech, then bites or dives at you. Go inside or into a cave and it gives up.",
    "§lGives:§r nothing special."] },
  { name: "Sprucewarden", icon: "§2", text: [
    "§lWhere:§r a big, mossy guardian of the spruce forests and snowy taigas. Some wear old armour.",
    "§lCalm:§r it sniffs the snow and roams. It never hunts you.",
    "§lCareful:§r hit it and it bellows, then swipes or bites. Back away and it calms down.",
    "§lGives:§r nothing."] },
  { name: "Timberhorn", icon: "§6", text: [
    "§lWhere:§r a tall, antlered bark-eater of spruce and oak forests.",
    "§lBark:§r it peels the bark off oak and spruce logs, one log at a time, even logs in your house! Keep it away from your log walls.",
    "§lCareful:§r hit it and it stomps, then charges at you.",
    "§lGives:§r nothing."] },
  { name: "Vinecrawler", icon: "§4", text: [
    "§cWhere:§r a frightening vine creature hiding in jungles, with up to two small Broodlings.",
    "§cDanger:§r when you come near, it wakes up, roars, then bites and slams its roots. Its Broodlings freeze, then pounce. Run away and they stop following. They never appear in Peaceful.",
    "§lGives:§r nothing."] },
  { name: "Armour", icon: "§b", text: [
    "§lEvery set:§r craft 24 of its material into the four pieces (5 helmet, 8 chestplate, 7 leggings, 4 boots) and repair with that material (Grave Sentinel with diamonds, Sunforged with gold, Thorn Druid with leather). Wear all four pieces of one kind for its special power; three pieces give armour but no power. Colours of the same kind count together.",
    "§lStrength (tier):§r I like chainmail: Carapax, Gloom Moth, Pilgrim, Briarward, Moonbough. II like iron: Tuskbeast, Ossuary, Sunward, Frostglass. III like diamond: Basalt, Frost Lynx, Stormbell. IV the strongest: Grave Sentinel, Sunforged Paladin, Thorn Druid.",
    "§lCarapax§r (Carapex scutes): 25% less knockback.",
    "§lGloom Moth§r (Gloomwing Membranes): these hurt you 25% less, by hand or by their arrows and tridents: zombie, husk, drowned, zombie villager, skeleton, stray, bogged, parched, wither skeleton. Nothing else (not the Wither).",
    "§lFrost Lynx§r (lynx fur of any coat): run 20% faster when sprinting and jump higher.",
    "§lPilgrim§r (Pilgrim Weave: 1 leather + 1 iron ingot + 1 wool): 35% less fall damage.",
    "§lBriarward§r (Briar Plate: 1 iron ingot + 1 leather + 1 vine): anything that hits you up close takes 1 thorns damage (at most once every 2 seconds). Arrows don't count.",
    "§lTuskbeast§r (Tuskbeast Hide): you never freeze.  §lBasalt§r (Tempered Basalt Plate): fire can't hurt you and lava hurts half.",
    "§lGrave Sentinel§r (Guardian Plates: 1 echo shard + 4 diamonds + 4 iron ingots make 8; repair with diamonds): Last Stand. The more hurt you are, the less ALL damage hurts you (hits, arrows, falls, fire, lava, magic...): 4% less at 3/4 health, 15% at half, 34% at a quarter, up to 60%. Sneak with a shield in your hand: close-up hits hurt 30% less on top. /kill and the void still count in full.",
    "§lSunforged Paladin§r (Sunforged Plates: 1 netherite scrap + 4 gold ingots + 2 blaze rods make 8; repair with gold): Last Stand. The more hurt you are, the harder your close-up hits land on anything you can hurt: +6% at 3/4 health, +25% at half, +56% at a quarter, up to +100%. Arrows don't count. Also +3 damage to the zombies and skeletons listed under Gloom Moth.",
    "§lOssuary§r (Ossuary Plate: 1 bone block + 1 soul sand + 1 nether wart make 2): the Wither effect can't take hold (the Wither's own hits still hurt).",
    "§lSunward§r (Sunward Weave: 1 gold ingot + 1 honeycomb + 1 sunflower make 2): in daylight under open sky, 1 health back every 8 seconds.",
    "§lMoonbough§r (Moonbough Bark: 2 stripped birch logs + 1 amethyst shard make 4): you see in the dark at night or under a roof.",
    "§lFrostglass§r (Frostglass Shard: 2 packed ice + 1 iron ingot make 2): anything that hits you up close is slowed for 3 seconds.",
    "§lStormbell§r (Stormbell Plate: 3 copper ingots + 1 lightning rod make 2): lightning can't hurt you, and you run faster in rain and thunder.",
    "§lThorn Druid§r (Thornweave: 1 Oni Heart + 8 leather make 24; repair with leather): poison can't hurt you, and the good effects of the food you just ate (golden apples, suspicious stew, Guilds+ meals) last 50% longer. Potions and beacons don't count."] },
  { name: "Weapons", icon: "§c", text: [
    "§lCarapex Saber§r (2 Carapex scutes + 1 iron ingot, in a line): a sword, 7 damage, 350 uses, repair with scutes. +4 damage to flyers: Phantom, Vex, Blaze, Ghast, Breeze, Bee, Bat, Parrot, Cliffjaw, Gloom Moth, Carapex.",
    "§lCrag Cleaver§r (2 iron ingots + 1 cobbled deepslate + 2 sticks): an axe, 7 damage, 400 uses, repair with iron. Each hit also deals 3 to one other creature next to your target (never players, pets, villagers or golems).",
    "§lHoarfrost Axe§r (2 iron ingots + 1 lynx fur + 1 packed ice + 2 sticks): an axe, 6 damage, 375 uses, repair with iron. Each hit slows the target for 2 seconds.",
    "§lMandible War Pick§r (3 Carapex scutes + 2 sticks): an iron-strength pickaxe, 5 damage, 300 uses, repair with scutes. You dig faster when there is no sky above you.",
    "§lGloomlantern Staff§r (2 Gloomwing Membranes + 1 lantern + 2 sticks): hold it in either hand and a light follows you (it goes away when you put the staff away). 250 uses, repair with membranes. Gloom Moths come to look.",
    "§lMooneye Recurve§r (2 Gloomwing Membranes + 3 sticks + 1 amethyst shard): a bow, 384 uses, repair with membranes. Arrows shot at night or under a roof do +2.",
    "§lPetaljaw Morning Star§r (1 iron block + 2 cherry logs + 1 pink petals): heavy, 8 damage, 400 uses, repair with iron. Each hit heals you 1 health (once every 2 seconds). Swing slowly: hits faster than 0.8 seconds apart do half damage.",
    "§lRidgeback Maul§r (2 iron blocks + 1 Tuskbeast Hide + 2 sticks): the heaviest, 9 damage, 450 uses, repair with iron. Hits slow and push the target. Hits faster than 1.2 seconds apart do half damage.",
    "§lThornvine Sickle§r (1 Briar Plate + 1 iron ingot + 1 stick): 5 damage, 250 uses, repair with Briar Plate. Cuts plants at once; when you harvest ripe wheat, carrots, potatoes or beetroot, it plants a new one using a seed from your bag."] },
  { name: "Handy things", icon: "§f", text: [
    "§lCompanion Whistle§r (bone + iron nugget): see your tamed Frost Lynxes, where they are, and call them to you (they come to safe ground right next to you; in a cramped or flooded spot, step into the open first). Knocked out? Feed it raw meat. With Guilds+ they are also listed at your Guild Table.",
    "§lCage:§r catches Aetherseeds and Bloomlings. Tap the ground with a full cage to let it out (it needs room).",
    "§lAetherseed Roost:§r a home for one Aetherseed.",
    "§lSeen:§r stay close to a creature for a moment, or tap it, and this guide remembers that you met it.",
    "§lName tags§r work on all your creatures."] },
];


// ---- Seen
const seenOf = (p) => { try { return JSON.parse(p.getDynamicProperty("thewilds:seen") ?? "{}"); } catch { return {}; } };
export const seenStats = { marked: 0, checks: 0 };
function mark(p, e) {
  const reg = SEEN[e.typeId]; if (!reg) return;
  let i = 0; try { i = reg.lookOf(e) ?? 0; } catch { /* */ }
  const look = reg.looks[i] ?? reg.looks[0], key = `${e.typeId}|${look}`;
  const seen = seenOf(p); if (seen[key]) return;
  seen[key] = Date.now(); p.setDynamicProperty("thewilds:seen", JSON.stringify(seen)); seenStats.marked++;
  const name = reg.looks.length > 1 && look !== reg.page ? `${look} ${reg.page}`.replace(`${reg.page} ${reg.page}`, reg.page) : look;
  try { p.onScreenDisplay.setActionBar(`§aField Guide: you met ${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}!`); } catch { /* */ }
}
const creative = (p) => { try { return String(p.getGameMode()).toLowerCase() === "creative"; } catch { return false; } };
const near = new Map();                    // player id -> Map(entity id -> first tick it was in range)
let turn = 0;
system.runInterval(guard("guide.seen", () => {
  const ps = world.getAllPlayers().filter((p) => !creative(p)); if (!ps.length) return;
  for (let k = 0; k < Math.min(2, ps.length); k++) {
    const p = ps[(turn++) % ps.length]; seenStats.checks++;
    const mine = near.get(p.id) ?? new Map(), now = system.currentTick, keep = new Map();
    let list = []; try { list = p.dimension.getEntities({ families: ["wilds"], location: p.location, maxDistance: 48 }); } catch { /* */ }
    for (const e of list) {
      const reg = SEEN[e.typeId]; if (!reg) continue;
      if (dist(e.location, p.location) > (reg.far ?? 16)) continue;
      const t0 = mine.get(e.id) ?? now; keep.set(e.id, t0);
      if (now - t0 >= 40) mark(p, e);
    }
    near.set(p.id, keep);
  }
}), 20);
world.afterEvents.playerInteractWithEntity.subscribe(guard("guide.tap", (e) => { if (SEEN[e.target?.typeId] && !creative(e.player)) mark(e.player, e.target); }));
world.afterEvents.playerLeave.subscribe((e) => near.delete(e.playerId));

async function open(p) {
  const seen = seenOf(p);
  const count = (page) => { let a = 0, n = 0; for (const [t, r] of Object.entries(SEEN)) if (r.page === page) for (const l of r.looks) { n++; if (seen[`${t}|${l}`]) a++; } return n ? { a, n } : undefined; };
  const f = new ActionFormData().title("Wilds Field Guide").body("Pick a page to read. §8The numbers show the creatures and looks you have met.");
  for (const pg of PAGES) { const c = count(pg.name); f.button(`${pg.icon}${pg.name}${c ? `§r\n§8Seen ${c.a} of ${c.n}${c.n > 1 ? " looks" : ""}` : ""}`); }
  const r = await f.show(p); if (r.canceled || r.selection === undefined) return;
  const pg = PAGES[r.selection], c = count(pg.name);
  const met = Object.entries(SEEN).filter(([, x]) => x.page === pg.name).flatMap(([t, x]) => x.looks.map((l) => `${seen[`${t}|${l}`] ? "§a✔" : "§7?"} ${l}`));
  const g = new ActionFormData().title(pg.name).body(pg.text.join("\n\n") + (c ? `\n\n§lSeen:§r ${met.join("§r, ")}` : "")).button("Back").button("Close");
  const r2 = await g.show(p); if (!r2.canceled && r2.selection === 0) await open(p);
}
world.afterEvents.itemUse.subscribe(guard("guide", (e) => { if (e.itemStack?.typeId === GUIDE) open(e.source).catch(() => {}); }));
export const guidePages = () => PAGES.map((p) => p.name);
export const seenTest = (p, e) => { mark(p, e); return seenOf(p); };
