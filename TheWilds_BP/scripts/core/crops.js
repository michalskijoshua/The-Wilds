// The crop registry (TW-25, 0.0.20): every crop an Aetherseed may grow (Original) or shrink (Withered), in one place.
// Each entry: block id -> { state (its growth state), min, max, soil (blocks it must stand on), grow? (custom handling) }.
// Guilds+ crops: read from the Guilds+ 0.9.18 build (blocks/hearthfarm/crops/*.json): 21 crops named
// guilds_farming:crop_<name>, growth state guilds_farming:age 0..3, placed on farmland. If Guilds+ is not installed these
// blocks never exist in the world, so the entries simply never match.
const FARMLAND = ["minecraft:farmland"];
const vanilla = (name, max = 7) => [`minecraft:${name}`, { state: "growth", min: 0, max, soil: FARMLAND }];
const GUILDS_CROPS = ["barley", "bell_pepper", "blueberry", "cabbage", "chili_pepper", "corn", "cucumber", "garlic", "green_beans", "lettuce",
  "mint", "oats", "onion", "peanut", "peas", "radish", "raspberry", "rice", "strawberry", "tomato", "turnip"];
export const CROPS = new Map([
  vanilla("wheat"), vanilla("carrots"), vanilla("potatoes"), vanilla("beetroot"), vanilla("melon_stem"), vanilla("pumpkin_stem"),
  // Guilds+ 0.9.46 renamed them guildsplus:crop_<name> / guildsplus:age (0.0.43); 0.9.45 and older: guilds_farming:
  ...GUILDS_CROPS.flatMap((n) => [["guildsplus", "guildsplus"], ["guilds_farming", "guilds_farming"]].map(([b, s]) =>
    [`${b}:crop_${n}`, { state: `${s}:age`, min: 0, max: 3, soil: FARMLAND, from: "Guilds+" }])),
]);
/** The crop's stage, or undefined if this block is not a registered crop (or its state can't be read). */
export function stageOf(b) {
  const c = CROPS.get(b?.typeId); if (!c) return undefined;
  try { return b.permutation.getState(c.state); } catch { return undefined; }
}
/** Moves a crop by `step` stages (within its range). Returns true if it changed. */
export function growBy(b, step) {
  const c = CROPS.get(b.typeId), g = stageOf(b); if (!c || g === undefined) return false;
  if (c.grow) return c.grow(b, step);
  const to = Math.max(c.min, Math.min(c.max, g + step)); if (to === g) return false;
  b.setPermutation(b.permutation.withState(c.state, to)); return true;
}
/** Can this crop move `step` stages from where it is, standing on what it stands on? */
export function canGrow(b, under, step) {
  const c = CROPS.get(b?.typeId), g = stageOf(b); if (!c || g === undefined) return false;
  if (c.soil && !c.soil.includes(under?.typeId)) return false;
  return step > 0 ? g < c.max : g > c.min;
}

// TW33-08 (0.0.34): the Autumn Kindlesprite grows every registered crop (vanilla and, when installed, Guilds+) and, on
// purpose, sweet berry bushes too. Berries live in this adapter, not in CROPS, so the Aetherseed pulses (which read
// CROPS) behave exactly as before.
const BERRY_SOIL = ["minecraft:grass_block", "minecraft:dirt", "minecraft:podzol", "minecraft:coarse_dirt", "minecraft:farmland", "minecraft:moss_block", "minecraft:rooted_dirt", "minecraft:mycelium", "minecraft:dirt_with_roots"];
export const BERRIES = new Map([["minecraft:sweet_berry_bush", { state: "growth", min: 0, max: 3, soil: BERRY_SOIL }]]);
const entryOf = (id, berries) => CROPS.get(id) ?? (berries ? BERRIES.get(id) : undefined);
/** Like canGrow + growBy for one stage up, berries included when asked. */
export function canGrowUp(b, under, berries = false) {
  const c = entryOf(b?.typeId, berries); if (!c) return false;
  let g; try { g = b.permutation.getState(c.state); } catch { return false; }
  if (g === undefined || (c.soil && !c.soil.includes(under?.typeId))) return false;
  return g < c.max;
}
export function growUp(b, berries = false) {
  const c = entryOf(b?.typeId, berries); if (!c) return false;
  if (CROPS.has(b.typeId)) return growBy(b, 1);
  let g; try { g = b.permutation.getState(c.state); } catch { return false; }
  if (g === undefined || g >= c.max) return false;
  b.setPermutation(b.permutation.withState(c.state, g + 1)); return true;
}
