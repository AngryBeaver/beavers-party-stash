// The "Party Stash" item every member carries: a click opens the stash, its weight is the member's share of the
// stash's weight. The active Gamemaster gives it to the members, takes it from those who left and keeps the weights.

import { NS, bsi, dataOf, g, hasWeight, i18n, isStash, round, stashActor, stashWeight } from "./stash.ts";

export const IMG = "icons/containers/bags/pack-leather-brown.webp";

/**
 * the type of the Party Stash item: in dnd5e a container, so Manage Currency lists it as a transfer target (the coins
 * that arrive in it go into the stash); elsewhere the loot type
 */
export function carrierType(): string {
  return g.game.system.id === "dnd5e" && g.CONFIG.Item.dataModels?.container ? "container" : bsi().configLootItemType;
}

export function isCarrier(item: any): boolean {
  return !!item?.getFlag?.(NS, "carrier");
}

/** the sheet of the Party Stash item: it opens the stash instead */
export function carrierSheetClass() {
  const { ItemSheetV2 } = g.foundry.applications.sheets;
  return class CarrierSheet extends ItemSheetV2 {
    async render(..._args: any[]) {
      stashActor()?.sheet?.render(true);
      return this;
    }
  };
}

/** what a member's Party Stash item weighs */
function carried(share: number, total: number): number {
  return round((total * share) / 100);
}

/** members get the item, others lose it, each weighs its share (the active Gamemaster) */
export async function syncCarriers() {
  const stash = stashActor();
  if (!stash) return;
  const { members } = dataOf(stash);
  const total = stashWeight(stash);
  const weightOf = (share: number) => (hasWeight() ? bsi().itemWeightUpdate(carried(share, total)) : {});
  const memberIds = new Set(members.map((m) => m.uuid));
  for (const actor of g.game.actors) {
    if (isStash(actor)) continue;
    let items = actor.items.filter(isCarrier);
    // of another type (made before it was a container): made again
    const wrong = items.filter((i: any) => i.type !== carrierType());
    if (wrong.length) {
      await actor.deleteEmbeddedDocuments("Item", wrong.map((i: any) => i.id));
      items = items.filter((i: any) => !wrong.includes(i));
    }
    if (!memberIds.has(actor.uuid)) {
      if (items.length) await actor.deleteEmbeddedDocuments("Item", items.map((i: any) => i.id));
      continue;
    }
    const share = members.find((m) => m.uuid === actor.uuid)!.share;
    const update = weightOf(share);
    if (items.length === 0) {
      await actor.createEmbeddedDocuments("Item", [foundry.utils.mergeObject({
        name: i18n("carrierName"),
        type: carrierType(),
        img: IMG,
        flags: { [NS]: { carrier: true }, core: { sheetClass: `${NS}.CarrierSheet` } },
      }, foundry.utils.expandObject(update))]);
      continue;
    }
    // only when it changed (each update re-renders the sheet)
    const item = items[0];
    const changed = Object.entries(update).some(([k, v]) => foundry.utils.getProperty(item, k) !== v);
    if (changed) await item.update(update);
    if (items.length > 1) await actor.deleteEmbeddedDocuments("Item", items.slice(1).map((i: any) => i.id));
  }
}

let timer: any;
/** after changes, once things are quiet */
export function syncSoon() {
  if (!g.game.users.activeGM?.isSelf) return;
  clearTimeout(timer);
  timer = setTimeout(() => syncCarriers().catch((e) => console.error("Beaver's Party Stash |", e)), 300);
}
