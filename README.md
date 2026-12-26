# Beaver's Party Stash

One shared stash for the party: items and coins, opened from the **Party Stash** item every member carries. Each
member carries a share of its weight, and a balance shows who put in and who took out how much.

It is a game mechanic to balance loot and share it out more evenly, not a thing in the world: there is no wagon on the
map and no actor in the sidebar. While an item is in the stash it belongs to nobody, so its magic works for no one.

Any game system that [Beaver's System Interface](https://github.com/AngryBeaver/beavers-system-interface) supports
(2.8.0 or newer).

![stash.png](pictures/stash.png)

## How it works

- **The stash** is made once by the Gamemaster's client when the world is ready. It is an actor of the system's own
  type (npc in most systems), hidden from the Actors sidebar and owned by all players, so they move things in and out
  themselves.
- **The party** are the characters players own when the stash is made. The Gamemaster drops an actor onto the party
  to add it and removes one with ×.
- **The Party Stash item**: every member has one in its inventory. A click on it opens the stash. Its weight is the
  member's share of the stash's weight, items and coins together.
- **Shares**: each member's percent of the weight, whole numbers that always add up to 100. Set one and the others
  carry the rest in the proportion they had. Players set the share of their own actors.

## Moving things

- **Into the stash**: drag an item of yours onto the stash window, or onto the Party Stash item in your inventory.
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

## License

MIT, see [LICENSE](LICENSE).
