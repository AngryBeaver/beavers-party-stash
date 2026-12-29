// Beaver's Crafting (5.7.0 or newer): the stash is its shared inventory. Crafting pays costs of a party member from
// the stash (as the crafting settings say: stash last, stash first, never) and can put results into it (a recipe's
// "Results go to: The shared inventory", Beaver's Looting). Crafting moves the items itself; the stash says which
// actor it is, which of its items count (not its coin items), pays and receives coins (its coin items, never
// exchanged) and logs every move:
// - a cost paid from the stash: "took out" by the crafter (counts in their balance); given back: "put in"
// - a result put into the stash: "added" (loot, counts for no member); taken back: "took out", for no member
import { isCarrier } from "./carrier.ts";
import { addLog, changeStashCoins, coinsLabel } from "./moves.ts";
import { COIN_IMG, NS, bsi, coinIdOf, coinsOf, dataOf, g, i18n, priceOf, stashActor, type LogEntry } from "./stash.ts";

/** whether the actor is in the party (a token's actor counts as its world actor) */
function isMember(actor: any): boolean {
  const uuids = new Set([actor?.uuid, actor?.id ? `Actor.${actor.id}` : undefined].filter(Boolean));
  return dataOf().members.some((m) => uuids.has(m.uuid));
}

/** the price of what an entry moved: the item as it was (taken), the stash's item, or the recipe's item */
function priceOfEntry(entry: any): number {
  const sources = [entry.undo?.restore, g.fromUuidSync?.(entry.ref)];
  const raw = entry.data?.component?.jsonData;
  if (raw) sources.push(typeof raw === "string" ? JSON.parse(raw) : raw);
  for (const source of sources) {
    if (!source) continue;
    const price = priceOf(source);
    if (price) return price;
  }
  return 0;
}

type Move = {
  op: "take" | "untake" | "give" | "ungive";
  crafter?: any;
  recipe?: string;
  entries?: any[];
  money?: Record<string, number>;
};

/** the log entries of what crafting did with the stash */
export function logEntriesOf(move: Move): Omit<LogEntry, "at" | "time" | "user">[] {
  // costs are the crafter's: they count in their balance; results are loot: they count for no member
  const ofCrafter = move.op === "take" || move.op === "untake";
  const op: LogEntry["op"] = move.op === "untake" ? "in" : move.op === "give" ? "add" : "out";
  const actor = ofCrafter ? move.crafter?.uuid ?? "" : "";
  const actorName = move.crafter?.name ?? g.game.user?.name ?? "";
  const recipe = move.recipe || undefined;
  if (move.money) {
    const amounts = Object.fromEntries(Object.entries(move.money).filter(([, v]) => v > 0));
    if (!Object.keys(amounts).length) return [];
    return [{ actor, actorName, op, name: coinsLabel(amounts), img: COIN_IMG, qty: 1,
      value: bsi().currenciesToLowestValue(amounts), coins: true, amounts, recipe }];
  }
  return (move.entries ?? []).filter((e) => e.qty > 0).map((e) => ({
    actor, actorName, op, name: e.name, img: e.img, qty: e.qty, value: priceOfEntry(e) * e.qty, recipe,
  }));
}

/** registers the stash with Beaver's Crafting, when it is active and new enough */
export function initCrafting() {
  Hooks.once("beavers-crafting.ready", (api: any) => {
    if (typeof api?.registerInventory !== "function") return;
    api.registerInventory({
      id: NS,
      label: i18n("crafting.label"),
      // the stash serves the party: a crafter outside it pays alone
      actor: (crafter?: any) => {
        const stash = stashActor();
        if (!crafter) return stash;
        return stash && isMember(crafter) ? stash : undefined;
      },
      // its coin items are coins, not ingredients
      items: () => (stashActor()?.items.contents ?? []).filter((i: any) => !coinIdOf(i) && !isCarrier(i)),
      coins: () => coinsOf(),
      addMoney: (money: Record<string, number>) => changeStashCoins(money),
      moved: async (move: Move) => {
        const entries = logEntriesOf(move);
        if (entries.length) await addLog(entries);
      },
    });
  });
}
