// Per-record world storage (TW-62, 0.0.27). One dynamic property per record (thewilds:<ns>:r:<id>) plus a small index
// split into chunks of 400 ids (thewilds:<ns>:i:<n>), so no single property grows with the number of companions/Roosts
// (a property string is limited to 32 767 characters). Writing one record never rewrites the others.
// A record with no index entry is still readable by id; an index entry with no record is skipped and pruned.
import { world } from "@minecraft/server";

const CHUNK = 400;
const parse = (v, d) => { try { return v === undefined ? d : JSON.parse(v); } catch { return d; } };
export const storeStats = { writes: 0 };

export function recordStore(ns) {
  const rk = (id) => `thewilds:${ns}:r:${id}`, ik = (n) => `thewilds:${ns}:i:${n}`;
  const chunks = () => { const out = []; for (let n = 0; ; n++) { const c = parse(world.getDynamicProperty(ik(n)), null); if (!c) break; out.push(c); } return out; };
  const ids = () => chunks().flat();
  function addId(id) {
    for (let n = 0; ; n++) {
      const c = parse(world.getDynamicProperty(ik(n)), null);
      if (!c) { world.setDynamicProperty(ik(n), JSON.stringify([id])); return; }
      if (c.includes(id)) return;
      if (c.length < CHUNK) { c.push(id); world.setDynamicProperty(ik(n), JSON.stringify(c)); return; }
    }
  }
  function dropId(id) {
    for (let n = 0; ; n++) {
      const c = parse(world.getDynamicProperty(ik(n)), null); if (!c) return;
      const i = c.indexOf(id); if (i >= 0) { c.splice(i, 1); world.setDynamicProperty(ik(n), JSON.stringify(c)); return; }
    }
  }
  return {
    get: (id) => (id ? parse(world.getDynamicProperty(rk(id)), null) : null),
    set(id, rec) { world.setDynamicProperty(rk(id), JSON.stringify(rec)); addId(id); storeStats.writes++; },
    /** Read-modify-write of one record; fn gets the current record (or null) and returns the new one (undefined = delete). */
    update(id, fn) { const cur = this.get(id), next = fn(cur); if (next === undefined) this.del(id); else this.set(id, next); return next; },
    del(id) { world.setDynamicProperty(rk(id), undefined); dropId(id); storeStats.writes++; },
    ids,
    /** All records as [id, record] pairs (prunes index entries whose record is gone). */
    entries() {
      const out = [];
      for (const id of ids()) { const r = this.get(id); if (r) out.push([id, r]); else dropId(id); }
      return out;
    },
  };
}
