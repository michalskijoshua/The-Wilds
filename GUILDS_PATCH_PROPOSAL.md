# Proposal: a small Guilds+ change for mounted guards (APPLIED in Guilds+ 0.9.7)

Status: **applied by the Guilds+ chat in 0.9.7 (parts 1–3) and server-tested with The Wilds 0.0.4.** One optional
extra is at the end. The Wilds does not edit Guilds+. It is generic: it mentions no Wilds identifier, so Guilds+ still works fine alone.

## Why

A Guilds+ guard riding anything (a Tuskbeast, a boat, a minecart) can't walk. The Guilds+ patrol loop doesn't know
that, so every 2 s it:

- places an invisible walk marker near the guard and fires `guilds:goto`, and
- may start a supply trip to an Armoury that he can never walk to. He then waits on it until dismounted.

The Wilds works around the first problem from its side: it fires Guilds+'s own `guilds:stop` event on mounted crew
every 2 s. The marker placement and the stuck supply trip can only be fixed inside Guilds+.

## The change (`BP/scripts/ironhome/mercenaries.js`, the patrol interval near the end of the file)

```js
system.runInterval(guard("patrol", () => {
  const r = roster();
  for (const e of allMercs()) {
    if (!e.isValid) continue;
    const rec = r[e.id];
    if (!rec) { turnPillager(e); continue; }
    if (e.getComponent("minecraft:riding")?.entityRidingOn) continue;   // NEW: mounted guards hold still, no patrol or supply trips
    try { supplyThink(e, e.id, rec, r); patrolOne(e, e.id, r[e.id] ?? rec); } catch (err) { console.warn(`[ironhome] merc patrol: ${err}`); }
  }
  ...
```

That one line is the whole fix. Kit wear, ammo counting, death handling and the roster are unchanged, so a guard
keeps his post, mode and supplies through mounting and dismounting.

## Optional second line: the Commander's Horn

So that "Return to posts" also brings mounted guards down, add this inside the loop in `hornMenu`, when selection 2 is chosen:

```js
if (res.selection === 2) { try { const v = e?.getComponent("minecraft:riding")?.entityRidingOn; v?.getComponent("minecraft:rideable")?.ejectRider(e); } catch { /* */ } }
```

## Part 3: mounted guards don't pay for The Wilds' arrows (found 23 Nov, Linux server)

When The Wilds fires for a seated guard (Path B), it takes the arrow from the Howdah chest. Guilds+ also takes one from
that guard's own arrow count and wears his bow, because the arrow's shooter is the guard. After 22 shots each guard had
lost 11 arrows and 11 bow uses in Guilds+; at 0 he shows "(!) no arrows" and is disarmed with a full chest.

The fix, in the same file, the `shot` line near the projectile-hit hooks:

```js
const shot = (ev) => { const a = ev.source; if (a?.typeId === `guilds:merc_archer` || a?.typeId === `guilds:merc_crossbowman`) {
  if (a.getComponent("minecraft:riding")?.entityRidingOn) return;   // NEW: riding guards shoot from their mount's supplies
  wear(a.id, "ammo"); wear(a.id, "wpn"); } };
```

Like part 1 it is generic (any mount, no Wilds name), and it changes nothing for guards on foot.

## Test after the change

- Seat two archers with the Howdah Flag and wait 30 s. No walk markers appear around the beast, and none of the archers
  has a "(!)" supply flag stuck on.
- Dismount them. Within 4 s they walk back to their post or the hall, as before.
- Part 3: seat two archers, let Path B fire at zombies for 20 s. Their arrow count in the guard menu stays the same.

## Optional extra (found in the 0.9.7 retest)

A walk marker placed in the seconds before a guard boards stays until he gets off. Harmless, but it could be tidied in
the patrol loop: before `continue` for a mounted guard, drop his marker (`const st = S.get(e.id); if (st?.m) { dropMarker(st.m); S.delete(e.id); }`).

## Part 4 (proposed 24 Nov 2026, not applied): guild friends ride without invites

**Why:** the Director wants guild friends to hop on and off each other's Tuskbeasts without invites, and enemies kept
off (for example two guilds at war).

**What Guilds+ has today:** one player per guild (the owner), no member list and no wars. Each pack keeps its own saved
records, so The Wilds can't read Guilds+'s records even when a list exists.

**The ask (a Guilds+ design job first):**
1. Guild members: a way for a guild owner to add and remove members (Guilds+ decides the menus and rules).
2. **Share membership as a player tag**, the one thing both packs can see: every member, the owner included, carries
   `guilds_member:<guild owner's player id>`, kept up to date when they join, leave or are removed.
3. Wars, if Guilds+ adds them, need nothing extra here: an enemy never carries the owner's tag.

**The Wilds side is already built (0.0.7) and idle until the tag exists:** a player carrying `guilds_member:<owner id>`
may ride that owner's Tuskbeasts with no invite. Everyone else still needs an invite, so a war enemy can't take a seat.

## Part 5 (proposed 25 Nov 2026, The Wilds 0.0.21, not applied): Companions at the Guild Table, and an integration handshake

**Why (approved audit item TW-33):** players see their Wilds companions at the Guild Table and can call them home to
the Guild Hall. The Wilds already keeps the companion records and does the recall; Guilds+ only needs a menu.

**How the two packs talk:** script events (each pack's saved records stay private to it, so they ask each other).
All of this is in The Wilds 0.0.21 already and does nothing until Guilds+ uses it.

| Direction | Event id | Message | Meaning |
|---|---|---|---|
| The Wilds -> Guilds+ | `guilds:wilds_hello` | `{"version":"0.0.21-p0","caps":["companions.v1","recall.v1"]}` | sent once 3 s after a world loads: The Wilds is here and what it can do |
| Guilds+ -> The Wilds | `wilds:companions` | `<player id>` | "list this player's companions" |
| The Wilds -> Guilds+ | `guilds:wilds_companions` | `{"player":id,"list":[{uid,sp,name,hp,down,mode,last:{dim,x,y,z},...}]}` | the list (species id, name, health, knocked out, Follow/Stay/Wander, last known place) |
| Guilds+ -> The Wilds | `wilds:recall` | `<player id> <uid> <dimension id> <x> <y> <z>` | "bring this companion to this spot" (a safe spot near the Guild Hall) |
| The Wilds -> Guilds+ | `guilds:wilds_recall` | `{"player":id,"uid":uid,"result":"recalled" / "not yours" / "it couldn't be reached..."}` | the outcome |

Guilds+ sends with `system.sendScriptEvent(id, message)` and listens with `system.afterEvents.scriptEventReceive`.
The Wilds checks ownership itself (the player id must own the companion), never makes a replacement, never heals.

**The Guilds+ side (a Guilds+ design job):**
1. A **Companions** button at the Guild Table, shown only after a `guilds:wilds_hello` arrived.
2. On open: send `wilds:companions <player id>`, show each companion from the reply (name or species, health,
   "knocked out", mode, dimension and place), and a **Recall to the Hall** button each.
3. Recall: send `wilds:recall ...` with a spot inside the hall; show the result message.
4. Optional, for parts 4 and TW-55/56: answer the hello with `wilds:guilds_hello {"version":"0.9.x","caps":[...]}`
   listing what Guilds+ supports (for example `membership.v1` once the `guilds_member:<owner id>` tag exists,
   `alliances.v1`, `wounded.v1`). The Wilds will only use a feature Guilds+ says it has.

## Part 6 (proposed 2 Dec 2026, The Wilds 0.0.35, not applied): guild relations and land for the Howdah's modes

The Director approved two Howdah modes (Defensive / Attack). In Attack mode the Howdah's guards may shoot neutral and
enemy guilds' players and hires, and never their own or allied guilds'. The Wilds can already see a player's guild (the
badge `guilds_member:<Master id>`) and a guard's hirer (`ih_merc:<player id>`), but **not how two guilds stand** and
**not where a guild's land is**. Until Guilds+ says so, The Wilds treats every other guild's players and hires as
protected (unknown is never taken for neutral), so Attack mode only reaches players with no guild and creatures.

**The Guilds+ side (small, read-only, no gameplay change in Guilds+):**
1. Whenever a relation changes (Allied / Hostile / war starts or ends), a guild's table is placed, packed or moved, or a
   guild is made or disbanded, and once 5 s after the world loads, send:
   ```js
   system.sendScriptEvent("wilds:guilds_diplomacy", JSON.stringify({
     rel: { "<masterA>|<masterB>": "allied" | "hostile" | "war" },   // only pairs that are not Neutral
     lands: [{ g: "<master id>", dim: "minecraft:overworld", x: table.x, z: table.z, r: TERRITORY }],   // g.table ?? g.packed
   }));
   ```
2. Add `"diplomacy.v1"` to the caps of a `wilds:guilds_hello` reply (Part 5, item 4), if that reply is ever added.

The Wilds side is done (0.0.35, `scripts/core/diplomacy.js`): it accepts the event only from another pack's script,
keeps the last copy in memory, and uses it only to decide who the Howdah may shoot and which villagers and farm animals
are inside a town. Workers that carry no hirer tag stay protected either way (their owner can't be read from outside
Guilds+); a `ih_merc`-style tag on workers would let Attack mode tell them apart too.

## Part 7 (proposed 5 Dec 2026, The Wilds 0.0.41, not applied): Vibrant Visuals

Bedrock turns Vibrant Visuals off for a whole world (and Realm) when any resource pack in it does not declare the `pbr`
capability. Everlight and The Wilds (0.0.41) declare it; Guilds+ 0.9.42 does not. One line in the Guilds+ RP manifest
(top level, next to `header` and `modules`), kept by whatever tool writes the manifest (`tools/combine.py`):

```json
"capabilities": ["pbr"]
```

Nothing else changes: packs without PBR textures still draw normally under Vibrant Visuals.

