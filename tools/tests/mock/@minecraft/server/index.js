const props = new Map();
export const world = { getDynamicProperty: (k) => props.get(k), setDynamicProperty: (k, v) => v === undefined ? props.delete(k) : props.set(k, v),
  afterEvents: { playerSpawn: { subscribe: (f) => { world._spawn = f; } } }, _props: props };
export const system = { currentTick: 0, runInterval() {}, runTimeout(f) { f(); } };
export class ItemStack {
  constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; this.maxAmount = 64; this.lore = []; this.nameTag = undefined; }
  clone() { const c = new ItemStack(this.typeId, this.amount); c.lore = [...this.lore]; c.nameTag = this.nameTag; return c; }
  isStackableWith(o) { return o && o.typeId === this.typeId && o.nameTag === this.nameTag && JSON.stringify(o.lore) === JSON.stringify(this.lore); }
  getLore() { return this.lore; } setLore(l) { this.lore = l; }
}
