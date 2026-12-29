// The stash: one hidden actor of the system's own type (Beaver's System Interface configStashActorType, a Gamemaster
// setting can override it). The players own it, so they move items in and out themselves; only the Gamemaster
// sees it in the Actors sidebar. Its data lives in its flags:
//   members: [{ uuid, share }]   the party's actors and the share (%) of the stash's weight each carries, summing to 100
// Its coins are items too, one per currency (flags.beavers-party-stash.currency): the system's own coin item where it
// has one (pf2e, wfrp4e), else a loot item. They turn into what the system uses when they leave the stash.
//   log:     [LogEntry]            every move in and out: who, what, how many, its value then

export const NS = "beavers-party-stash";
export const g = globalThis as any;
export const bsi = () => g.beaversSystemInterface;

export interface Member {
  uuid: string;
  share: number;
}

export interface LogEntry {
  /** real time (ms) and world time */
  at: number;
  time: number;
  user: string;
  /** the actor it came from / went to */
  actor: string;
  actorName: string;
  /** add: the Gamemaster added it from the Items sidebar or a compendium (it counts for no member) */
  op: "in" | "out" | "add";
  name: string;
  img: string;
  qty: number;
  /** in the lowest currency: items price × quantity, coins their amount */
  value: number;
  coins?: boolean;
  /** coins: the amount of each */
  amounts?: Record<string, number>;
  /** moved by Beaver's Crafting (1.1.0): the recipe */
  recipe?: string;
}

export interface StashData {
  members: Member[];
  coins: Record<string, number>;
  log: LogEntry[];
}

export const i18n = (key: string, data?: Record<string, unknown>) =>
  data ? g.game.i18n.format(`beaversPartyStash.${key}`, data) : g.game.i18n.localize(`beaversPartyStash.${key}`);

/* ---------- settings ---------- */

export function registerSettings() {
  g.game.settings.register(NS, "stashType", {
    name: i18n("settings.stashType.name"),
    hint: i18n("settings.stashType.hint"),
    scope: "world",
    config: true,
    type: String,
    default: "",
  });
  g.game.settings.register(NS, "stashId", { scope: "world", config: false, type: String, default: "" });
}

/* ---------- the stash actor ---------- */

export function stashActor(): any {
  const id = g.game.settings.get(NS, "stashId");
  return (id && g.game.actors.get(id)) || g.game.actors.find((a: any) => a.getFlag(NS, "stash"));
}

export function isStash(actor: any): boolean {
  return !!actor?.getFlag?.(NS, "stash");
}

export function dataOf(stash: any = stashActor()): StashData {
  const f = stash?.flags?.[NS] ?? {};
  return {
    members: foundry.utils.deepClone(f.members ?? []),
    coins: coinsOf(stash),
    log: foundry.utils.deepClone(f.log ?? []),
  };
}

/* ---------- coins: items of the stash ---------- */

export const COIN_IMG = "icons/commodities/currency/coins-assorted-mix-copper-silver-gold.webp";

/** the currency id of a coin item of the stash, else undefined */
export function coinIdOf(item: any): string | undefined {
  return item?.flags?.[NS]?.currency || undefined;
}

export function currencyById(id: string): any {
  return (bsi().configCurrencies ?? []).find((c: any) => c.id === id);
}

/** the coin item of a currency in the stash */
export function coinItem(stash: any, id: string): any {
  return stash?.items?.find((i: any) => coinIdOf(i) === id);
}

/** the stash's coins, counted from its coin items */
export function coinsOf(stash: any = stashActor()): Record<string, number> {
  const coins: Record<string, number> = {};
  for (const item of stash?.items ?? []) {
    const id = coinIdOf(item);
    if (id) coins[id] = (coins[id] ?? 0) + qtyOf(item);
  }
  return coins;
}

/** what qty of an item of the stash weighs: coins by the system's coin rule, unless the system's coin item weighs */
export function weightOf(item: any, qty = qtyOf(item)): number {
  if (!hasWeight()) return 0;
  const id = coinIdOf(item);
  if (id && !currencyById(id)?.uuid) return bsi().currenciesWeight({ [id]: qty });
  return bsi().itemWeightGet(item) * qty;
}

/** what qty of an item is worth, in the lowest currency */
export function valueOf(item: any, qty = qtyOf(item)): number {
  const id = coinIdOf(item);
  return id ? bsi().currenciesToLowestValue({ [id]: qty }) : priceOf(item) * qty;
}

/** the type the stash is created with: the setting, else Beaver's System Interface */
export function stashType(): string {
  const types: string[] = Object.keys(g.CONFIG.Actor.dataModels ?? {}).concat(g.game.documentTypes?.Actor ?? []);
  const own = String(g.game.settings.get(NS, "stashType") ?? "").trim();
  return own && types.includes(own) ? own : bsi().configStashActorType;
}

/** the party when the stash is made: the characters players own */
function defaultMembers(): Member[] {
  const actors = g.game.actors.filter((a: any) => a.type === "character" && a.hasPlayerOwner && !isStash(a));
  return normalize(actors.map((a: any) => ({ uuid: a.uuid, share: 1 })));
}

/** the picture of the stash and of the Party Stash item: both show the same */
export const STASH_IMG = "icons/containers/bags/pack-leather-brown.webp";
/** the stash's picture up to 1.0.0 */
const OLD_IMG = "icons/containers/chest/chest-reinforced-steel-brown.webp";

/** the active Gamemaster makes the stash once */
export async function ensureStash(): Promise<any> {
  let stash = stashActor();
  if (!stash) {
    stash = await g.Actor.create({
      name: i18n("stashName"),
      type: stashType(),
      img: STASH_IMG,
      ownership: { default: g.CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
      flags: {
        [NS]: { stash: true, members: defaultMembers(), log: [] },
        core: { sheetClass: `${NS}.StashSheet` },
      },
    });
  }
  // a stash of 1.0.0 still with its old picture gets the Party Stash item's; a picture the Gamemaster chose stays
  else if (stash.img === OLD_IMG) await stash.update({ img: STASH_IMG });
  if (stash && g.game.settings.get(NS, "stashId") !== stash.id) await g.game.settings.set(NS, "stashId", stash.id);
  return stash;
}

/* ---------- shares ---------- */

/** whole numbers in the proportion of the weights that sum to total (largest remainder); no weight: equal */
export function spread(weights: number[], total: number): number[] {
  if (weights.length === 0) return [];
  const w = weights.map((x) => Math.max(0, Number(x) || 0));
  const sum = w.reduce((s, x) => s + x, 0);
  const raw = w.map((x) => (sum > 0 ? (x * total) / sum : total / w.length));
  const out = raw.map((r) => Math.floor(r));
  let left = total - out.reduce((s, n) => s + n, 0);
  const order = raw.map((r, i) => ({ i, rest: r - Math.floor(r) })).sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

/** shares in whole percent that sum to 100 */
export function normalize(members: Member[]): Member[] {
  const shares = spread(members.map((m) => m.share), 100);
  return members.map((m, i) => ({ uuid: m.uuid, share: shares[i] }));
}

/** one member's share set: the others carry the rest, in the proportion they had */
export function withShare(members: Member[], uuid: string, share: number): Member[] {
  const others = members.filter((m) => m.uuid !== uuid);
  if (others.length === 0) return members.map((m) => ({ ...m, share: 100 }));
  const value = Math.min(100, Math.max(0, Math.round(Number(share) || 0)));
  const rest = spread(others.map((m) => m.share), 100 - value);
  return members.map((m) => (m.uuid === uuid ? { uuid, share: value } : { uuid: m.uuid, share: rest[others.indexOf(m)] }));
}

/* ---------- weight and value ---------- */

export function qtyOf(item: any): number {
  const n = Number(bsi().objectAttributeGet(item, bsi().itemQuantityAttribute, 1));
  return Number.isFinite(n) ? n : 1;
}

/**
 * the price of one, in the lowest currency. The systems keep it in different shapes: a number (in gp where there are
 * gp, else in the lowest currency), { value, denomination } (dnd5e), { value: { gp, sp, cp } } (pf2e)
 */
export function priceOf(item: any): number {
  const price = bsi().objectAttributeGet(item, bsi().itemPriceAttribute, 0);
  const currencies: any[] = bsi().configCurrencies ?? [];
  const factor = (id?: string) => currencies.find((c) => c.id === id)?.factor;
  const plain = (n: unknown) => {
    const v = Number(n);
    return Number.isFinite(v) ? v * (factor("gp") ?? 1) : 0;
  };
  if (price === null || price === undefined) return 0;
  if (typeof price !== "object") return plain(price);
  if (typeof price.value === "object" && price.value) return bsi().currenciesToLowestValue(price.value) || 0;
  if (price.denomination && factor(price.denomination)) return (Number(price.value) || 0) * factor(price.denomination);
  return plain(price.value);
}

/** a value in the lowest currency as coins: "1 Gold, 5 Silver" */
export function valueText(lowest: number): string {
  if (!lowest) return "0";
  const c = bsi().currencyToCurrencies(Math.round(lowest));
  return (bsi().configCurrencies ?? []).filter((x: any) => c[x.id]).map((x: any) => `${c[x.id]} ${x.label}`).join(", ") || "0";
}

/** whether the system has a weight (Beaver's System Interface 2.8.0) */
export function hasWeight(): boolean {
  return !!bsi().configWeightUnit;
}

/** the weight of the stash: every item (per unit × quantity), coins included */
export function stashWeight(stash: any = stashActor()): number {
  if (!stash || !hasWeight()) return 0;
  return stash.items.reduce((s: number, i: any) => s + weightOf(i), 0);
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}
