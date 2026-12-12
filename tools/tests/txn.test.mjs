import { pay, payAny, give, txnStats } from "../../TheWilds_BP/scripts/core/txn.js";
import { ItemStack, world } from "@minecraft/server";
const assert = (c, m) => { if (!c) { console.log("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); };
function player(slots, size = 9) {
  const items = Array(size).fill(undefined); slots.forEach((s, i) => items[i] = s);
  const inv = { size, getItem: (i) => items[i] ? items[i].clone() : undefined, setItem: (i, it) => { items[i] = it ? it.clone() : undefined; },
    addItem(it) { let left = it.amount; for (let i = 0; i < size && left; i++) { const c = items[i]; if (c && c.isStackableWith(it) && c.amount < 64) { const add = Math.min(64 - c.amount, left); c.amount += add; left -= add; } }
      for (let i = 0; i < size && left; i++) if (!items[i]) { const n = it.clone(); n.amount = Math.min(64, left); items[i] = n; left -= n.amount; }
      if (!left) return undefined; const r = it.clone(); r.amount = left; return r; } };
  const dropped = [];
  return { id: "P1", isValid: true, selectedSlotIndex: 0, getGameMode: () => "survival", items, dropped,
    getComponent: () => ({ container: inv }), dimension: { spawnItem: (s) => dropped.push(s) }, location: {}, sendMessage() {} };
}
const count = (p, id) => p.items.reduce((n, s) => n + (s?.typeId === id ? s.amount : 0), 0) + p.dropped.reduce((n, s) => n + (s.typeId === id ? s.amount : 0), 0);

// TW-58: 64 -> pay 1 -> refund -> 64 (old bug: 127)
let p = player([new ItemStack("minecraft:beef", 64)]); let r = pay(p, 0, "minecraft:beef", 1);
assert(count(p, "minecraft:beef") === 63, "pay takes 1 (63 left)"); r(); assert(count(p, "minecraft:beef") === 64, "refund restores 64, not 127");
r(); assert(count(p, "minecraft:beef") === 64, "second refund call does nothing");
// last item, refund into empty slot, keeps name/lore
p = player([Object.assign(new ItemStack("thewilds:cage", 1), { nameTag: "Bob", lore: ["x"] })]); r = pay(p, 0, "thewilds:cage", 1);
assert(!p.items[0], "last item taken"); r(); assert(p.items[0]?.nameTag === "Bob" && p.items[0]?.lore[0] === "x" && p.items[0].amount === 1, "refund keeps name and lore");
// slot switched: no payment
p = player([new ItemStack("minecraft:beef", 5)]); p.selectedSlotIndex = 1; assert(pay(p, 0, "minecraft:beef", 1) === undefined && count(p, "minecraft:beef") === 5, "switched slot: nothing taken");
// full inventory refund overflow: slot refilled by something else -> goes elsewhere/dropped, exact amount
p = player([new ItemStack("minecraft:beef", 64)], 1); r = pay(p, 0, "minecraft:beef", 1); p.items[0] = new ItemStack("minecraft:dirt", 64); r();
assert(count(p, "minecraft:beef") === 1 && p.dropped.length === 1, "full inventory: exactly 1 dropped at feet");
// disconnected player: owed, delivered once on join
p = player([new ItemStack("minecraft:emerald", 30)]); r = payAny(p, (it) => it.typeId === "minecraft:emerald", 20);
assert(count(p, "minecraft:emerald") === 10, "howdah: 20 taken from 30"); p.isValid = false; r();
assert(count(p, "minecraft:emerald") === 10 && world.getDynamicProperty("thewilds:owed:P1"), "player left: 20 owed, not lost");
p.isValid = true; world._spawn({ initialSpawn: true, player: p }); assert(count(p, "minecraft:emerald") === 30, "owed emeralds delivered on join");
world._spawn({ initialSpawn: true, player: p }); assert(count(p, "minecraft:emerald") === 30, "not delivered twice");
// split stacks
p = player([new ItemStack("minecraft:emerald", 8), new ItemStack("minecraft:dirt", 3), new ItemStack("minecraft:emerald", 15)]);
r = payAny(p, (it) => it.typeId === "minecraft:emerald", 20); assert(count(p, "minecraft:emerald") === 3, "split stacks: exactly 20 taken");
r(); assert(count(p, "minecraft:emerald") === 23, "split refund exact");
p = player([new ItemStack("minecraft:emerald", 19)]); assert(payAny(p, (it) => it.typeId === "minecraft:emerald", 20) === undefined && count(p, "minecraft:emerald") === 19, "not enough: nothing taken");
// give: partial fit drops only leftover
p = player([new ItemStack("minecraft:beef", 60)], 1); give(p, new ItemStack("minecraft:beef", 10)); assert(p.items[0].amount === 64 && p.dropped[0]?.amount === 6, "give: 4 fit, only 6 dropped");
