// Beaver's Party Stash: one shared stash for the party, items and coins, opened from the Party Stash item each member
// carries; each carries its share of the weight; a balance of who put in and took out how much.
//
// API: game.modules.get("beavers-party-stash").api
//   stash()                       the stash actor
//   putIn(item, qty?)             an item of an actor into the stash
//   takeOut(item, actor, qty?)    an item of the stash to an actor
//   coinsIn(actor, coins) / coinsOut(actor, coins)   coins ({ gp: 5 }) in and out
//   data()                        { members, coins, log }

import { NS, coinIdOf, dataOf, ensureStash, g, isStash, qtyOf, registerSettings, stashActor } from "./stash.ts";
import { carrierSheetClass, isCarrier, syncCarriers, syncSoon } from "./carrier.ts";
import { stashSheetClass } from "./sheet.ts";
import { initDrops } from "./drops.ts";
import { addCoins, coinsIn, coinsOut, initSocket, putIn, takeOut } from "./moves.ts";
import { initCrafting } from "./crafting.ts";

// Beaver's Crafting: the stash is its shared inventory (src/crafting.ts)
initCrafting();

Hooks.once("init", () => {
  registerSettings();
  g.game.modules.get(NS).api = { stash: stashActor, putIn, takeOut, coinsIn, coinsOut, data: () => dataOf() };
});

// the sheets: chosen per document (flags.core.sheetClass), never the default of a type
Hooks.once("setup", () => {
  const { DocumentSheetConfig } = g.foundry.applications.apps;
  const actorTypes = Object.keys(g.CONFIG.Actor.dataModels ?? {}).concat(g.game.documentTypes?.Actor ?? []).filter((t: string) => t !== "base");
  const itemTypes = Object.keys(g.CONFIG.Item.dataModels ?? {}).concat(g.game.documentTypes?.Item ?? []).filter((t: string) => t !== "base");
  DocumentSheetConfig.registerSheet(g.Actor, NS, stashSheetClass(), { types: [...new Set(actorTypes)], makeDefault: false, label: "Beaver's Party Stash" });
  DocumentSheetConfig.registerSheet(g.Item, NS, carrierSheetClass(), { types: [...new Set(itemTypes)], makeDefault: false, label: "Beaver's Party Stash" });
});

Hooks.once("ready", async () => {
  initSocket();
  initDrops();
  if (!g.game.users.activeGM?.isSelf) return;
  try {
    await ensureStash();
    await syncCarriers();
  } catch (e) {
    console.error("Beaver's Party Stash |", e);
  }
});

// the weights follow the stash: its items, coins and shares
for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, (item: any) => {
    if (isStash(item?.parent)) syncSoon();
  });
}
Hooks.on("updateActor", (actor: any, change: any) => {
  if (isStash(actor) && foundry.utils.hasProperty(change, `flags.${NS}`)) syncSoon();
});

// hidden from the players' Actors sidebar (they open it from their Party Stash item); the Gamemaster sees it there
Hooks.on("renderActorDirectory", (_app: any, html: any) => {
  if (g.game.user?.isGM) return;
  const stash = stashActor();
  if (!stash) return;
  const root: HTMLElement = html instanceof HTMLElement ? html : html[0];
  root?.querySelectorAll(`[data-entry-id="${stash.id}"], [data-document-id="${stash.id}"]`).forEach((el) => el.remove());
});

// an item of the stash dropped onto an actor's sheet: moved there (not copied)
Hooks.on("dropActorSheetData", (actor: any, _sheet: any, data: any) => {
  if (data?.type !== "Item" || !data.uuid || isStash(actor)) return;
  const item = g.fromUuidSync(data.uuid);
  if (!item || !isStash(item.parent)) return;
  takeOut(item, actor).catch((e) => g.ui.notifications?.warn(e?.message ?? String(e)));
  return false;
});

// the Party Stash item is the stash's: never dropped into it, never moved between actors by hand
Hooks.on("preCreateItem", (item: any) => (isCarrier(item) && isStash(item.parent) ? false : undefined));

// a coin item of the stash never lands on an actor as an item (another module's drop, a drag by hand): the actor
// gets the coins the system's way instead (preCreateItem runs on the client that creates it)
Hooks.on("preCreateItem", (item: any) => {
  const id = coinIdOf(item);
  const actor = item.parent;
  if (!id || !actor || actor.documentName !== "Actor" || isStash(actor)) return;
  addCoins(actor, { [id]: qtyOf(item) }).catch((e) => g.ui.notifications?.warn(e?.message ?? String(e)));
  return false;
});
