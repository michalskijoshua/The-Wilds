// The Wilds Field Guide (TW-78, 0.0.30): a simple survival Bestiary. Craft it (book + wheat seeds; book + feather is Guilds+'s Huntsman manual), use it, pick a
// creature. Plain, child-friendly pages: where it lives, how to meet it, what it eats, how to keep, carry or breed it,
// what it gives and what to watch out for. Everything works without Guilds+ and without a wiki.
// Discovery/collection progress and rare-creature tracking stay concept work (Director: not specified yet).
import { world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guard } from "./core/util.js";

export const GUIDE = "wilds:field_guide";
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
    "§lStomp:§r while you drive, press jump. It rears up and stomps, knocking monsters in front of it away.",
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
    "§lOni Cairn:§r a huge stone guardian who lives alone among cherry trees. Very rare. It paces under its trees and warns you if you come close. Nobody knows yet what happens if you challenge it...",
    "§lMeadow Colossus:§r a gentle giant that wanders the meadows and plains. Sometimes it stops and flowers grow all around it. If you hurt it, it curls up into a big boulder until it feels safe.",
    "§lSerpentwreath:§r a long, shining sky serpent that circles high above the tallest mountain peaks. Look up!",
    "§lThey come back:§r if a wonder is lost, another may appear in its place after a few days."] },
  { name: "Handy things", icon: "§f", text: [
    "§lCompanion Whistle§r (bone + iron nugget): see all your companions, where they are, and call them to you.",
    "§lCage:§r catches Aetherseeds and Bloomlings. Tap the ground with a full cage to let it out.",
    "§lAetherseed Roost:§r a home for one Aetherseed.",
    "§lBasalt armour:§r craft Tempered Basalt Plates (4 polished basalt, 1 magma cream, 1 obsidian makes 2). A full set stops fire from hurting you and halves lava damage.",
    "§lTuskbeast armour:§r made from Tuskbeast Hide, which wild Tuskbeasts drop (6 to 10 each; tamed ones never drop any). 24 hides make a full set, and a full set means you never freeze.",
    "§lName tags§r work on all your creatures."] },
];

async function open(p) {
  const f = new ActionFormData().title("Wilds Field Guide").body("Pick a creature to read about.");
  for (const pg of PAGES) f.button(`${pg.icon}${pg.name}`);
  const r = await f.show(p); if (r.canceled || r.selection === undefined) return;
  const pg = PAGES[r.selection];
  const g = new ActionFormData().title(pg.name).body(pg.text.join("\n\n")).button("Back").button("Close");
  const r2 = await g.show(p); if (!r2.canceled && r2.selection === 0) await open(p);
}
world.afterEvents.itemUse.subscribe(guard("guide", (e) => { if (e.itemStack?.typeId === GUIDE) open(e.source).catch(() => {}); }));
export const guidePages = () => PAGES.map((p) => p.name);
