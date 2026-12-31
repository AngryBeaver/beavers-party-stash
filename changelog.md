# Changelog

## 1.2.0
- The list: the coin items on top under the heading **Coins**, the items below under **Items** (headed when there
  are both).
- The rows are drawn as most sheets draw items (`li.item[data-item-id]`, `.item-name` with `.title` and `.tags`):
  other modules mark them as on a character's sheet, e.g. the socket rings, flaws and magical trophy mark of Beaver's
  Imbued Gear and the crafted icon of Beaver's Crafting. The look stays the stash's own in every system.
- **Narrow**: a stash window narrower than 520px (a small window, or the stash on a mobile with Beaver's Mobile Pawn)
  lays itself out in one column: weight and value under the name, Take as an icon, the balance one block per member,
  the log's who and when under each line. It goes by the window's own width, not the screen's.

  ![stash-narrow.png](pictures/stash-narrow.png)

## 1.1.0
- With Beaver's Crafting 5.7.0 or newer the stash is crafting's **shared inventory** (crafting's setting *Shared
  inventory*: *Automatic* takes it). A party member's crafting pays costs from the stash as crafting's settings say
  (default *stash last*: the crafter's own first, the stash what is missing); a crafter outside the party pays alone.
- Only items count as ingredients, the coin items are coins: crafting pays with the stash's coins as they are,
  the biggest first, never exchanged.
- Recipes can put their results into the stash (crafting's recipe sheet: *Results go to: The shared inventory*).
- The log names the recipe. A cost paid from the stash counts as taken out by the crafter (their balance), given back
  when the crafting fails; a result put into the stash is loot: it counts for no member, like what the Gamemaster
  adds.

  ![stash-crafting.png](pictures/stash-crafting.png)

## 1.0.1
- The Gamemaster sees the stash in the Actors sidebar ("Party Stash") and opens it from there, also before anyone is
  in the party. The players still don't see it there; they open it from their Party Stash item.
- The stash shows the same picture as the Party Stash item (the leather pack); a stash of 1.0.0 with the old chest
  picture gets it when the world loads.

## 1.0.0
- Needs Beaver's System Interface 2.8.2 or newer. Tested in 16 systems (README, Compatibility).
- One shared stash for the party: a hidden actor of the system's own type (Beaver's System Interface names it per
  system; the world setting *Stash actor type* overrides it). The Gamemaster's client makes it once; the players own
  it, it is hidden from the Actors sidebar.
- The party: the characters players own when the stash is made. The Gamemaster drops an actor onto the party to add
  it, and removes one with ×.
- Every member carries a **Party Stash** item: a click opens the stash, its weight is the member's share of the
  stash's weight (items and coins). Shares are whole percent and always add up to 100: set one, the others carry the
  rest.
- Into the stash: drop an item of yours onto the stash. Out: drag an item onto a member's avatar or onto an actor's
  sheet, or **Take** it for your selected token / your character. More than one: it asks how many (Shift: all).
  Giving to an actor you do not own goes through the Gamemaster (one must be online).
- Coins are items in the stash, one per currency (the system's own coin item in pf2e and wfrp4e, else a loot item),
  listed first: take them like any item (drag onto an avatar or a sheet, or Take). Leaving the stash they become what
  the system uses (its currency, or its coin items); a coin item of the stash never lands on an actor as an item (a
  drop of another module, a drag by hand: the actor gets the coins). Coins move as they are, never exchanged.
- Coins in: in pf2e and wfrp4e drag the coin items onto the stash; in dnd5e the Party Stash item is a container, so
  **Manage Currency → Transfer** lists it (the coins that arrive go into the stash); in the other systems the button
  **Put coins in…** under the items asks how many of each. The header shows what is in the stash.
- The Gamemaster drops an item of the Items sidebar or a compendium onto the stash: a copy goes in ("Gamemaster
  added"), counted for no member.
- An item dropped onto the Party Stash item in an actor's inventory goes into the stash, in every system (in dnd5e
  also an item put into the container).
- The balance: per member what it put in and took out (items by their value then, coins), and a log of every move.
