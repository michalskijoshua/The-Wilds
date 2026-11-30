// Safe item exchanges (TW-03 0.0.19; TW-58/TW-65/TW-90 0.0.26). Interactions are answered a tick later (system.run),
// and by then the player may have switched slots, used the item, walked away or logged out, or another player may be
// using the same creature. Every exchange re-checks everything when it actually happens, takes the payment before
// giving anything, and puts back exactly what it took (once) if the rest fails.
//   - A refund returns the consumed amount only, with the item's own data (name, lore, enchantments): 64 -> 63 -> 64.
//   - Calling a refund twice does nothing the second time.
//   - Items for a player who has left (or has a full inventory and no safe spot) are kept as a pending delivery
//     (world record wilds:owed:<player id>) and handed over when they next join. Never deleted, never doubled.
const busy = new Map();                                    // entity id -> tick the lock was taken
import { world, system, ItemStack } from "@minecraft/server";

export const txnStats = { paid: 0, refunded: 0, owed: 0, delivered: 0 };
export const creative = (p) => { try { return String(p.getGameMode()).toLowerCase() === "creative"; } catch { return false; } };
export const near = (p, e, max = 6) => {
  try { return p.isValid && e.isValid && p.dimension.id === e.dimension.id && Math.hypot(p.location.x - e.location.x, p.location.y - e.location.y, p.location.z - e.location.z) <= max; } catch { return false; }
};
/** Lock a creature for one exchange. Returns false if another one is running (a stale lock older than 2 s is ignored). */
export function lock(e) {
  const t = busy.get(e.id); if (t !== undefined && system.currentTick - t < 40) return false;
  busy.set(e.id, system.currentTick); return true;
}
export const unlock = (e) => busy.delete(e.id);

/** The item in the slot the player used, if it is still there and still the same kind. */
export function heldAt(p, slot, typeId) {
  try {
    if (!p.isValid || p.selectedSlotIndex !== slot) return undefined;
    const inv = p.getComponent("minecraft:inventory")?.container, it = inv?.getItem(slot);
    return it?.typeId === typeId ? { inv, it } : undefined;
  } catch { return undefined; }
}

// ---- pending deliveries (a player who left, or nowhere to put it)
const owedKey = (pid) => `wilds:owed:${pid}`;
function owe(pid, stack) {
  if (!pid || !stack) return;
  let list; try { list = JSON.parse(world.getDynamicProperty(owedKey(pid)) ?? "[]"); } catch { list = []; }
  let lore = []; try { lore = stack.getLore(); } catch { /* */ }
  list.push({ id: stack.typeId, n: stack.amount, name: stack.nameTag, lore });
  world.setDynamicProperty(owedKey(pid), JSON.stringify(list)); txnStats.owed++;
}
function deliverOwed(p) {
  const raw = world.getDynamicProperty(owedKey(p.id)); if (!raw) return;
  world.setDynamicProperty(owedKey(p.id), undefined);                 // cleared first: a crash can't hand it out twice
  let list; try { list = JSON.parse(raw); } catch { return; }
  const kept = [];
  for (const o of list) {
    try { const s = new ItemStack(o.id, o.n); if (o.name) s.nameTag = o.name; if (o.lore?.length) s.setLore(o.lore); give(p, s); txnStats.delivered++; }
    catch { kept.push(o); }                                            // e.g. an item from a pack that is gone: keep it owed
  }
  if (kept.length) world.setDynamicProperty(owedKey(p.id), JSON.stringify(kept));
  p.sendMessage("§7Items you were owed have been returned to you.");
}
world.afterEvents.playerSpawn.subscribe((e) => { if (e.initialSpawn) system.runTimeout(() => { try { if (e.player.isValid) deliverOwed(e.player); } catch { /* */ } }, 40); });

/** Gives an item: into the given slot if it is empty, else anywhere in the inventory, else at the player's feet.
 *  A player who is gone gets it later. Partial inventory fits are handled: only the leftover is dropped (TW-65). */
export function give(p, item, slot, pid) {
  const id = pid ?? (() => { try { return p.id; } catch { return undefined; } })();
  let inv; try { if (!p.isValid) throw 0; inv = p.getComponent("minecraft:inventory")?.container; } catch { owe(id, item); return "owed"; }
  try {
    if (inv && slot !== undefined && !inv.getItem(slot)) { inv.setItem(slot, item); return "slot"; }
    const left = inv ? inv.addItem(item) : item;
    if (!left) return "inventory";
    try { p.dimension.spawnItem(left, p.location); return "dropped"; } catch { owe(id, left); return "owed"; }
  } catch { owe(id, item); return "owed"; }
}

/** Takes n of typeId from that slot (not in Creative). Returns a refund function (exact amount, at most once), or
 *  undefined if it can't pay. */
export function pay(p, slot, typeId, n = 1) {
  if (creative(p)) return heldAt(p, slot, typeId) ? () => {} : undefined;
  const h = heldAt(p, slot, typeId); if (!h || h.it.amount < n) return undefined;
  const taken = h.it.clone(); taken.amount = n;                        // TW-58: the consumed amount, not the old stack
  if (h.it.amount > n) { h.it.amount -= n; h.inv.setItem(slot, h.it); } else h.inv.setItem(slot, undefined);
  txnStats.paid++;
  const pid = p.id; let done = false;
  return () => {
    if (done) return; done = true; txnStats.refunded++;
    try {
      const now = h.inv.getItem(slot);
      if (!now) { h.inv.setItem(slot, taken); return; }
      if (now.isStackableWith(taken) && now.amount + n <= now.maxAmount) { now.amount += n; h.inv.setItem(slot, now); return; }
    } catch { /* fall through */ }
    give(p, taken, undefined, pid);
  };
}

/** Takes n items matching `is` from anywhere in the inventory (split stacks). Returns a refund function or undefined
 *  if the player doesn't have enough (nothing is taken then). Used for costs like the howdah's 20 emeralds (TW-90). */
export function payAny(p, is, n) {
  let inv; try { inv = p.getComponent("minecraft:inventory").container; } catch { return undefined; }
  let have = 0; for (let i = 0; i < inv.size; i++) { const it = inv.getItem(i); if (it && is(it)) have += it.amount; }
  if (have < n) return undefined;
  const taken = []; let left = n;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const it = inv.getItem(i); if (!it || !is(it)) continue;
    const take = Math.min(left, it.amount), part = it.clone(); part.amount = take; taken.push(part); left -= take;
    if (take === it.amount) inv.setItem(i, undefined); else { it.amount -= take; inv.setItem(i, it); }
  }
  txnStats.paid++;
  const pid = p.id; let done = false;
  return () => { if (done) return; done = true; txnStats.refunded++; for (const s of taken) give(p, s, undefined, pid); };
}

system.runInterval(() => { const old = system.currentTick - 200; for (const [k, t] of busy) if (t < old) busy.delete(k); }, 1200);   // TW-50: stale locks
