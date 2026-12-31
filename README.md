# Beaver's Party Stash

![Latest Release](https://img.shields.io/github/v/release/AngryBeaver/beavers-party-stash)
![Foundry Core Compatible Version](https://img.shields.io/endpoint?url=https%3A%2F%2Ffoundryshields.com%2Fversion%3Fstyle%3Dflat%26url%3Dhttps%3A%2F%2Fgithub.com%2FAngryBeaver%2Fbeavers-party-stash%2Freleases%2Flatest%2Fdownload%2Fmodule.json)
![Download Count](https://img.shields.io/github/downloads/AngryBeaver/beavers-party-stash/total?color=green)
[![Tested in 16 systems](https://img.shields.io/badge/tested%20in-16%20systems-brightgreen)](#compatibility)

One shared stash for the party: items and coins, opened from the **Party Stash** item every member carries. Each
member carries a share of its weight, and a balance shows who put in and who took out how much.

It is a game mechanic to balance loot and share it out more evenly, not a thing in the world: there is no wagon on the
map and no actor in the players' sidebar. While an item is in the stash it belongs to nobody, so its magic works for no one.

Any game system that [Beaver's System Interface](https://github.com/AngryBeaver/beavers-system-interface) supports
(2.8.2 or newer).

![stash.png](pictures/stash.png)

## How it works

- **The stash** is made once by the Gamemaster's client when the world is ready. It is an actor of the system's own
  type (npc in most systems), owned by all players, so they move things in and out themselves. Only the Gamemaster
  sees it in the Actors sidebar ("Party Stash"): a click opens the stash. The players open it from their Party Stash
  item.
- **The party** are the characters players own when the stash is made. The Gamemaster drops an actor onto the party
  to add it and removes one with ×.
- **The Party Stash item**: every member has one in its inventory. A click on it opens the stash. Its weight is the
  member's share of the stash's weight, items and coins together.

  In dnd5e it is a container: it shows among the bags at the top of the inventory (here on Perrin, a premade hero of
  the SRD), and Manage Currency can transfer coins to it. In systems without containers it is an item of the
  inventory, here in swade, weighing its share:

  ![carrier-dnd5e.png](pictures/carrier-dnd5e.png) ![carrier-swade.png](pictures/carrier-swade.png)
- **Shares**: each member's percent of the weight, whole numbers that always add up to 100. Set one and the others
  carry the rest in the proportion they had. Players set the share of their own actors.
- **The list**: the coin items on top, the items below, each under its own heading. The rows are drawn as most
  sheets draw items, so other modules mark them here too, as on a character's sheet: the sockets of
  [Beaver's Imbued Gear](https://github.com/AngryBeaver/beavers-imbued-gear), the crafted icon of
  [Beaver's Crafting](https://github.com/AngryBeaver/beavers-crafting). The look is the stash's own, the same in every
  system.
- **Narrow**: a narrow stash window (or the stash on a mobile with
  [Beaver's Mobile Pawn](https://github.com/AngryBeaver/beavers-mobile-pawn)) lays itself out in one column: weight and
  value under the name, the balance one block per member, the log's who and when under each line.

  ![stash-narrow.png](pictures/stash-narrow.png)

## Moving things

- **Into the stash**: drag an item of yours onto the stash window, or onto the Party Stash item in your inventory.
- **The Gamemaster adds loot**: drag an item from the Items sidebar or a compendium onto the stash window. A copy goes
  in, the original stays. The log says "Gamemaster added 1× Longsword"; it counts for no member in the balance (loot
  found, nobody's contribution). From an actor's sheet (a dead bandit's inventory) it is moved, as for the players.
- **Out of the stash**: drag an item onto a member's avatar, or onto an actor's sheet; or click **Take**: it goes to
  your selected token, else to your character.
- A stack asks how many (hold Shift for all of them).
- Anyone may take anything, no approval needed: everything is in the log. Giving to an actor you do not own goes
  through the Gamemaster's client: a Gamemaster must be online.
- **Coins** are items in the stash, one per currency, listed first: the system's own coin item where it has one
  (pf2e, wfrp4e), else a loot item named after the currency. Take them like any item. When they leave the stash they
  become what the system uses: dnd5e's currency, pf2e's coin items. A coin item of the stash never lands on an actor as
  an item, even dropped by another module: the actor gets the coins. Coins move as they are, never exchanged.
- **Putting coins in**:
  - pf2e, wfrp4e (coins are items): drag them onto the stash or onto the Party Stash item.
  - dnd5e: **Manage Currency → Transfer** on your sheet lists **Party Stash** (it is a container): enter the amounts,
    tick it, *Transfer selected*.
  - the other systems: **Put coins in…** under the stash's items asks how many of each.

  Coins count in the stash's weight where the system weighs coins.

## The balance

Per member: what it put in and took out, items by their value at the time (price × quantity) and coins, and the net.
The log below lists every move: who, what, how many, when.

## With Beaver's Crafting

With [Beaver's Crafting](https://github.com/AngryBeaver/beavers-crafting) 5.7.0 or newer the stash is crafting's
**shared inventory**: crafting's setting *Shared inventory* on *Automatic* (its default) takes it.

- **Costs**: a party member's crafting pays from the stash as crafting's settings say: *stash last* (default, the
  crafter's own items and coins first, the stash pays what is missing), *stash first* or *never*. Required items are
  always the crafter's own. A crafter outside the party pays alone.
- **Coins**: crafting pays with the stash's coins as they are, the biggest first, never exchanged; the crafter pays the
  rest. The stash's coin items are never used as ingredients.
- **Results**: a recipe with *Results go to: The shared inventory* puts its results into the stash, e.g. the loot of
  [Beaver's Looting](https://github.com/AngryBeaver/beavers-looting).
- **The log** names the recipe. A cost paid from the stash counts as taken out by the crafter in the balance (given
  back when the crafting fails). A result put into the stash is loot: it counts for no member, like what the
  Gamemaster adds.

  ![stash-crafting.png](pictures/stash-crafting.png)

## Settings

- **Stash actor type** (world): the actor type the stash is made of. Empty: the one Beaver's System Interface names
  for the system. Only used when the stash is made.

## API

```js
const api = game.modules.get("beavers-party-stash").api;
api.stash();                          // the stash actor
await api.putIn(item, 2);             // 2 of an actor's item into the stash
await api.takeOut(item, actor, 1);    // 1 of a stash item to an actor
await api.coinsIn(actor, { gp: 5 });  // coins in / out
await api.coinsOut(actor, { gp: 5 });
api.data();                           // { members: [{ uuid, share }], coins, log }
```

## Compatibility

Tested on 2026-12-31 with Beaver's Party Stash 1.2.0 and Beaver's System Interface 2.8.2, in every system Beaver's
System Interface supports. In each: the stash is made of the system's actor type, members carry the Party Stash item
(a click opens the stash, it weighs the share), an item in and out, an item dropped onto the Party Stash item on the
sheet, coins in and out (the system's coins), the Gamemaster adds an item of the sidebar, the stash's sheet: its rows
in the stash's own look, and narrow (380px) in one column with nothing sideways.

| System | Version | Foundry | Stash actor type | Weight | Coins |
|---|---|---|---|---|---|
| a5e | 1.5.6 | 14.371 | npc | lb | ✅ |
| CoC7 | 9.2 | 14.371 | container | – | – |
| cyberpunk-red-core | v0.93.2 | 13.351 | container | – | ✅ |
| D35E | 3.1.0 | 14.371 | npc | lb | ✅ |
| daggerheart | 2.14.2 | 14.371 | character | – | ✅ |
| dnd4e | 0.9.3 | 14.371 | NPC | lb | ✅ |
| dnd5e | 6.1.2 | 14.371 | npc | lb | ✅ (Manage Currency) |
| fallout | 11.17.1 | 14.371 | npc | lb | ✅ |
| pf1 | 12.1 | 14.371 | npc | lb | ✅ |
| pf2e | 7.12.2 | 13.351 | loot | bulk | ✅ (coin items) |
| projectfu | 5.0.1 | 14.371 | stash | – | ✅ |
| sf2e | 1.7.2 | 14.371 | loot | bulk | ✅ |
| sfrpg | 14.0.2 | 14.371 | npc2 | bulk | ✅ |
| swade | 6.0.4 | 14.371 | npc | lb | ✅ |
| swnr | 2.4.0 | 14.371 | npc | enc | ✅ |
| wfrp4e | 10.2.1 | 14.371 | vehicle | enc | ✅ (coin items) |

## License

MIT, see [LICENSE](LICENSE).
