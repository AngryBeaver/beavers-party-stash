// Moving items and coins in and out of the stash. Anyone may take anything, no approval: every move is logged.
// The players own the stash, so they move their own actor's things themselves. Giving to an actor the user does not
// own (dragging onto another member's avatar) is done by the active Gamemaster over the module socket.

import { isCarrier } from "./carrier.ts";
import { NS, bsi, dataOf, g, i18n, priceOf, qtyOf, stashActor, type LogEntry } from "./stash.ts";

const SOCKET = `module.${NS}`;
const TIMEOUT = 10000;

function canWrite(doc: any): boolean {
  return !!doc?.canUserModify?.(g.game.user, "update");
}

async function addLog(entries: Omit<LogEntry, "at" | "time" | "user">[], user = g.game.user?.name ?? "") {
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
  return component;
}

function entryOf(item: any, qty: number, actor: any, op: "in" | "out") {
  return { actor: actor.uuid, actorName: actor.name, op, name: item.name, img: item.img, qty, value: priceOf(item) * qty };
}

/* ---------- items ---------- */

/** the currency a coin item is (pf2e, wfrp4e … keep coins as items), else undefined */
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

/** an item of the stash to an actor; another's actor through the Gamemaster */
export async function takeOut(item: any, actor: any, qty = qtyOf(item)) {
  const stash = stashActor();
  if (!stash || item?.parent !== stash || !actor || actor === stash) return;
  qty = Math.min(qty, qtyOf(item));
  if (qty <= 0) return;
  if (!canWrite(actor)) return ask({ type: "takeOut", item: item.uuid, actor: actor.uuid, qty });
  await bsi().actorComponentListAdd(actor, [componentOf(item, qty)]);
  const entry = entryOf(item, qty, actor, "out");
  await removeQty(item, qty);
  await addLog([entry]);
}

/* ---------- coins ---------- */

const negative = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, -v]));
const clean = (c: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))]).filter(([, v]) => (v as number) > 0));

/** coins added to an actor as they are: no exchange into other coins (Beaver's System Interface exchanges by default) */
async function addCoins(actor: any, coins: Record<string, number>) {
  await bsi().actorCurrenciesAdd(actor, coins, false);
}

/** whether the actor has each of these coins (no exchange) */
function hasCoins(actor: any, coins: Record<string, number>): boolean {
  const have = bsi().actorCurrenciesGet(actor) ?? {};
  return Object.entries(coins).every(([k, v]) => (Number(have[k]) || 0) >= v);
}

function coinsEntry(actor: any, coins: Record<string, number>, op: "in" | "out") {
  const label = Object.entries(coins).map(([k, v]) => `${v} ${bsi().configCurrencies.find((c: any) => c.id === k)?.label ?? k}`).join(", ");
  return { actor: actor.uuid, actorName: actor.name, op, name: label, img: "icons/commodities/currency/coins-assorted-mix-copper-silver-gold.webp",
    qty: 1, value: bsi().currenciesToLowestValue(coins), coins: true, amounts: coins };
}

/** coins of an actor into the stash */
export async function coinsIn(actor: any, coins: Record<string, number>) {
  coins = clean(coins);
  if (!Object.keys(coins).length) return;
  if (!canWrite(actor)) throw new Error(i18n("errors.notYours", { name: actor.name }));
  if (!hasCoins(actor, coins)) throw new Error(i18n("errors.notEnoughCoins", { name: actor.name }));
  const stash = stashActor();
  await addCoins(actor, negative(coins));
  const have = dataOf(stash).coins;
  for (const [k, v] of Object.entries(coins)) have[k] = (have[k] ?? 0) + v;
  await stash.update({ [`flags.${NS}.coins`]: have });
  await addLog([coinsEntry(actor, coins, "in")]);
}

/** coins of the stash to an actor; another's actor through the Gamemaster */
export async function coinsOut(actor: any, coins: Record<string, number>) {
  coins = clean(coins);
  if (!Object.keys(coins).length) return;
  const stash = stashActor();
  const have = dataOf(stash).coins;
  for (const [k, v] of Object.entries(coins)) {
    if ((have[k] ?? 0) < v) throw new Error(i18n("errors.notEnoughInStash"));
  }
  if (!canWrite(actor)) return ask({ type: "coinsOut", actor: actor.uuid, coins });
  for (const [k, v] of Object.entries(coins)) have[k] -= v;
  await stash.update({ [`flags.${NS}.coins`]: have });
  await addCoins(actor, coins);
  await addLog([coinsEntry(actor, coins, "out")]);
}

/* ---------- the Gamemaster does what the user may not ---------- */

type Request = { type: "takeOut"; item: string; actor: string; qty: number } | { type: "coinsOut"; actor: string; coins: Record<string, number> };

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
  // the log names the user who asked
  const name = g.game.users.get(user)?.name ?? "";
  if (request.type === "takeOut") {
    const item = g.fromUuidSync(request.item);
    const stash = stashActor();
    if (!item || item.parent !== stash) throw new Error(i18n("errors.gone"));
    const qty = Math.min(Number(request.qty) || 0, qtyOf(item));
    if (qty <= 0) return;
    await bsi().actorComponentListAdd(actor, [componentOf(item, qty)]);
    const entry = entryOf(item, qty, actor, "out");
    await removeQty(item, qty);
    await addLog([entry], name);
  } else {
    const coins = clean(request.coins ?? {});
    const stash = stashActor();
    const have = dataOf(stash).coins;
    for (const [k, v] of Object.entries(coins)) {
      if ((have[k] ?? 0) < v) throw new Error(i18n("errors.notEnoughInStash"));
      have[k] -= v;
    }
    await stash.update({ [`flags.${NS}.coins`]: have });
    await addCoins(actor, coins);
    await addLog([coinsEntry(actor, coins, "out")], name);
  }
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
      if (!["takeOut", "coinsOut"].includes(message.request?.type)) throw new Error("invalid request");
      await carryOut(message.request, message.user);
    } catch (e) {
      error = (e as any)?.message ?? String(e);
    }
    g.game.socket.emit(SOCKET, { type: "done", id: message.id, user: message.user, error });
  });
}
