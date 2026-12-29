// Moving items and coins in and out of the stash. Anyone may take anything, no approval: every move is logged.
// The players own the stash, so they move their own actor's things themselves. Giving to an actor the user does not
// own (dragging onto another member's avatar) is done by the active Gamemaster over the module socket.
//
// Coins are items in the stash (one per currency, stash.ts). Into the stash an actor's coins become that item (its
// currency, or a coin item of the system); out of it the item becomes what the system uses again.

import { isCarrier } from "./carrier.ts";
import {
  COIN_IMG, NS, bsi, coinIdOf, coinItem, currencyById, dataOf, g, hasWeight, i18n, qtyOf, stashActor, valueOf, type LogEntry,
} from "./stash.ts";

const SOCKET = `module.${NS}`;
const TIMEOUT = 10000;

function canWrite(doc: any): boolean {
  return !!doc?.canUserModify?.(g.game.user, "update");
}

export async function addLog(entries: Omit<LogEntry, "at" | "time" | "user">[], user = g.game.user?.name ?? "") {
  const stash = stashActor();
  const log = dataOf(stash).log;
  const at = Date.now();
  const time = g.game.time.worldTime;
  log.push(...entries.map((e) => ({ ...e, at, time, user })));
  await stash.update({ [`flags.${NS}.log`]: log });
}

/** takes qty of the item away (the whole item when that is all) */
async function removeQty(item: any, qty: number) {
  const have = qtyOf(item);
  if (qty >= have) await item.delete();
  else await item.update({ [bsi().itemQuantityAttribute]: have - qty });
}

/** the item as a component with all its data, qty of it */
function componentOf(item: any, qty: number): any {
  const component = bsi().componentFromEntity(item, true);
  component.quantity = qty;
  // out of the container it was in (dnd5e system.container): it lands loose
  const raw = component.jsonData;
  const data = typeof raw === "string" ? JSON.parse(raw) : raw ? foundry.utils.deepClone(raw) : undefined;
  if (data) {
    // the quantity moved, also in the item's data (some systems create it from the data as it is: pf1)
    foundry.utils.setProperty(data, bsi().itemQuantityAttribute, qty);
    if (data.system?.container) data.system.container = null;
    component.jsonData = typeof raw === "string" ? JSON.stringify(data) : data;
  }
  return component;
}

function entryOf(item: any, qty: number, actor: any, op: "in" | "out") {
  return { actor: actor.uuid, actorName: actor.name, op, name: item.name, img: item.img, qty, value: valueOf(item, qty) };
}

/* ---------- coins ---------- */

const negative = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, -v]));
const clean = (c: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))]).filter(([, v]) => (v as number) > 0));

/** coins added to an actor as they are: no exchange into other coins (Beaver's System Interface exchanges by default) */
export async function addCoins(actor: any, coins: Record<string, number>) {
  await bsi().actorCurrenciesAdd(actor, coins, false);
}

/** whether the actor has each of these coins (no exchange) */
function hasCoins(actor: any, coins: Record<string, number>): boolean {
  const have = bsi().actorCurrenciesGet(actor) ?? {};
  return Object.entries(coins).every(([k, v]) => (Number(have[k]) || 0) >= v);
}

/** "5 Gold, 3 Silver" */
export function coinsLabel(coins: Record<string, number>): string {
  return Object.entries(coins).map(([k, v]) => `${v} ${currencyById(k)?.label ?? k}`).join(", ");
}

function coinsEntry(actor: any, coins: Record<string, number>, op: "in" | "out") {
  const label = coinsLabel(coins);
  return { actor: actor.uuid, actorName: actor.name, op, name: label, img: COIN_IMG,
    qty: 1, value: bsi().currenciesToLowestValue(coins), coins: true, amounts: coins };
}

/** a coin item for the stash: the system's own (pf2e, wfrp4e …) or a loot item named after the currency */
async function coinItemData(id: string, qty: number): Promise<any> {
  const currency = currencyById(id);
  let data: any = currency?.uuid ? (await g.fromUuid(currency.uuid).catch(() => undefined))?.toObject() : undefined;
  if (!data) {
    data = { name: currency?.label ?? id, type: bsi().configLootItemType, img: currency?.component?.img || COIN_IMG };
    // it weighs nothing itself: the stash weighs coins by the system's rule (stash.ts weightOf)
    if (hasWeight()) data = foundry.utils.mergeObject(data, foundry.utils.expandObject(bsi().itemWeightUpdate(0)));
  }
  delete data._id;
  foundry.utils.setProperty(data, bsi().itemQuantityAttribute, qty);
  foundry.utils.setProperty(data, `flags.${NS}.currency`, id);
  return data;
}

/** coins onto the stash's coin items */
async function addToStash(coins: Record<string, number>) {
  const stash = stashActor();
  for (const [id, n] of Object.entries(coins)) {
    const item = coinItem(stash, id);
    if (item) await item.update({ [bsi().itemQuantityAttribute]: qtyOf(item) + n });
    else await stash.createEmbeddedDocuments("Item", [await coinItemData(id, n)]);
  }
}

/**
 * coins of the stash changed by Beaver's Crafting (src/crafting.ts): positive onto its coin items, negative taken from
 * them, never exchanged. Crafting logs the move itself.
 */
export async function changeStashCoins(money: Record<string, number>) {
  const stash = stashActor();
  if (!stash) throw new Error(i18n("errors.noStash"));
  const pay = Object.fromEntries(Object.entries(money).filter(([, v]) => v < 0).map(([k, v]) => [k, -Math.round(v)]));
  for (const [id, n] of Object.entries(pay)) {
    const item = coinItem(stash, id);
    if (!item || qtyOf(item) < n) throw new Error(i18n("errors.notEnoughInStash"));
  }
  for (const [id, n] of Object.entries(pay)) await removeQty(coinItem(stash, id), n);
  const add = clean(Object.fromEntries(Object.entries(money).filter(([, v]) => v > 0)));
  if (Object.keys(add).length) await addToStash(add);
}

/** coins of an actor into the stash: they become its coin items */
export async function coinsIn(actor: any, coins: Record<string, number>) {
  coins = clean(coins);
  if (!Object.keys(coins).length) return;
  if (!canWrite(actor)) throw new Error(i18n("errors.notYours", { name: actor.name }));
  if (!hasCoins(actor, coins)) throw new Error(i18n("errors.notEnoughCoins", { name: actor.name }));
  await addCoins(actor, negative(coins));
  await addToStash(coins);
  await addLog([coinsEntry(actor, coins, "in")]);
}

/** coins that arrived in the Party Stash item (dnd5e: Manage Currency, transfer to a container) go into the stash */
export async function carrierCoinsIn(carrier: any) {
  const currency = carrier?.system?.currency ?? {};
  const coins = clean(currency);
  const actor = carrier?.parent;
  if (!actor || !Object.keys(coins).length) return;
  await carrier.update({ "system.currency": Object.fromEntries(Object.keys(currency).map((k) => [k, 0])) });
  await addToStash(coins);
  await addLog([coinsEntry(actor, coins, "in")]);
}

/** coins of the stash to an actor (API): taken from its coin items */
export async function coinsOut(actor: any, coins: Record<string, number>) {
  coins = clean(coins);
  const stash = stashActor();
  for (const [id, n] of Object.entries(coins)) {
    const item = coinItem(stash, id);
    if (!item || qtyOf(item) < n) throw new Error(i18n("errors.notEnoughInStash"));
  }
  for (const [id, n] of Object.entries(coins)) await takeOut(coinItem(stash, id), actor, n);
}

/* ---------- items ---------- */

/** the currency a coin item of an actor is (pf2e, wfrp4e … keep coins as items), else undefined */
function currencyOf(item: any): any {
  const currencies: any[] = bsi().configCurrencies ?? [];
  if (!currencies.some((c) => c.component)) return undefined;
  const component = bsi().componentFromEntity(item);
  return currencies.find((c) => c.component && bsi().componentIsSame(c.component, component));
}

/** an item of an actor into the stash; coin items become the stash's coins */
export async function putIn(item: any, qty = qtyOf(item)) {
  const stash = stashActor();
  const actor = item?.parent;
  // the Party Stash item itself never goes in
  if (!stash || !actor || actor === stash || isCarrier(item)) return;
  qty = Math.min(qty, qtyOf(item));
  if (qty <= 0) return;
  const currency = currencyOf(item);
  if (currency) return coinsIn(actor, { [currency.id]: qty });
  if (!canWrite(actor)) throw new Error(i18n("errors.notYours", { name: actor.name }));
  await bsi().actorComponentListAdd(stash, [componentOf(item, qty)]);
  const entry = entryOf(item, qty, actor, "in");
  await removeQty(item, qty);
  await addLog([entry]);
}

/**
 * the Gamemaster adds an item of the Items sidebar or a compendium: a copy goes into the stash, the original stays.
 * The log says who added it; it counts for no member (loot found, nobody's contribution).
 */
export async function addFound(item: any, qty = qtyOf(item)) {
  const stash = stashActor();
  if (!stash || item?.parent || !g.game.user.isGM || isCarrier(item)) return;
  qty = Math.max(1, Math.floor(qty) || 1);
  const currency = currencyOf(item);
  if (currency) await addToStash({ [currency.id]: qty });
  else await bsi().actorComponentListAdd(stash, [componentOf(item, qty)]);
  await addLog([{ actor: "", actorName: g.game.user.name, op: "add", name: item.name, img: item.img, qty, value: valueOf(item, qty) }]);
}

/** an item of the stash to an actor (coins become the system's coins); another's actor through the Gamemaster */
export async function takeOut(item: any, actor: any, qty = qtyOf(item)) {
  const stash = stashActor();
  if (!stash || item?.parent !== stash || !actor || actor === stash) return;
  qty = Math.min(qty, qtyOf(item));
  if (qty <= 0) return;
  if (!canWrite(actor)) return ask({ type: "takeOut", item: item.uuid, actor: actor.uuid, qty });
  await moveOut(item, actor, qty);
}

async function moveOut(item: any, actor: any, qty: number, user?: string) {
  const id = coinIdOf(item);
  let entry;
  if (id) {
    await addCoins(actor, { [id]: qty });
    entry = coinsEntry(actor, { [id]: qty }, "out");
  } else {
    await bsi().actorComponentListAdd(actor, [componentOf(item, qty)]);
    entry = entryOf(item, qty, actor, "out");
  }
  await removeQty(item, qty);
  await addLog([entry], user);
}

/* ---------- the Gamemaster does what the user may not ---------- */

type Request = { type: "takeOut"; item: string; actor: string; qty: number };

const pending = new Map<string, { resolve: () => void; reject: (e: Error) => void; timer: any }>();

function ask(request: Request): Promise<void> {
  if (!g.game.users.activeGM) return Promise.reject(new Error(i18n("errors.needsGM")));
  const id = foundry.utils.randomID();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(i18n("errors.needsGM")));
    }, TIMEOUT);
    pending.set(id, { resolve, reject, timer });
    g.game.socket.emit(SOCKET, { type: "ask", id, user: g.game.user.id, request });
  });
}

async function carryOut(request: Request, user: string) {
  const actor = g.fromUuidSync(request.actor);
  if (!actor) throw new Error("actor not found");
  const item = g.fromUuidSync(request.item);
  if (!item || item.parent !== stashActor()) throw new Error(i18n("errors.gone"));
  const qty = Math.min(Number(request.qty) || 0, qtyOf(item));
  if (qty <= 0) return;
  // the log names the user who asked
  await moveOut(item, actor, qty, g.game.users.get(user)?.name ?? "");
}

export function initSocket() {
  g.game.socket.on(SOCKET, async (message: any) => {
    if (message?.type === "done") {
      if (message.user !== g.game.user.id) return;
      const waiting = pending.get(message.id);
      if (!waiting) return;
      pending.delete(message.id);
      clearTimeout(waiting.timer);
      if (message.error) waiting.reject(new Error(message.error));
      else waiting.resolve();
      return;
    }
    if (message?.type !== "ask" || !g.game.users.activeGM?.isSelf) return;
    let error: string | undefined;
    try {
      if (message.request?.type !== "takeOut") throw new Error("invalid request");
      await carryOut(message.request, message.user);
    } catch (e) {
      error = (e as any)?.message ?? String(e);
    }
    g.game.socket.emit(SOCKET, { type: "done", id: message.id, user: message.user, error });
  });
}
