// Into the stash from an actor's sheet, in every system: an item dropped onto the Party Stash item in the inventory.
// The drop is read before the sheet handles it (capture): on the row of a Party Stash item it goes into the stash and
// the sheet never sees it. dnd5e besides: the Party Stash item is a container, so currency transferred to it (Manage
// Currency) and items put into it go into the stash.

import { isCarrier } from "./carrier.ts";
import { carrierCoinsIn, putIn } from "./moves.ts";
import { g, i18n, isStash, qtyOf } from "./stash.ts";

const warn = (e: unknown) => g.ui.notifications?.warn((e as any)?.message ?? String(e));

/** the document of the sheet an element is in (ApplicationV2, or V1) */
function sheetDocument(el: HTMLElement): any {
  const v2 = el.closest<HTMLElement>(".application");
  if (v2?.id) {
    const app = g.foundry.applications.instances.get(v2.id);
    if (app) return app.document ?? app.actor;
  }
  const v1 = el.closest<HTMLElement>(".app[data-appid]");
  const app = v1 ? g.ui.windows[Number(v1.dataset.appid)] : undefined;
  return app?.document ?? app?.actor ?? app?.object;
}

/** the item of the row under the pointer: data-item-id, data-document-id, data-entry-id, data-uuid or data-item-uuid */
function rowItem(target: HTMLElement): any {
  const row = target.closest<HTMLElement>("[data-item-id], [data-document-id], [data-entry-id], [data-uuid], [data-item-uuid]");
  if (!row) return undefined;
  const uuid = row.dataset.uuid ?? row.dataset.itemUuid;
  if (uuid) {
    const doc = g.fromUuidSync(uuid);
    if (doc?.documentName === "Item") return doc;
  }
  const id = row.dataset.itemId ?? row.dataset.documentId ?? row.dataset.entryId;
  const actor = sheetDocument(row);
  return id && actor?.documentName === "Actor" ? actor.items.get(id) : undefined;
}

/** how many: the stash sheet's question; Shift: all */
async function howMany(item: any, event: DragEvent): Promise<number | undefined> {
  const max = qtyOf(item);
  if (max <= 1 || event.shiftKey) return max;
  const value = await g.foundry.applications.api.DialogV2.prompt({
    window: { title: i18n("move.title", { name: item.name }) },
    content: `<label class="bps-qty-ask">${i18n("move.howMany", { max })} <input type="number" name="qty" min="1" max="${max}" step="1" value="${max}" autofocus></label>`,
    ok: { label: i18n("move.ok"), callback: (_e: any, button: any) => Number(button.form.elements.qty.value) },
    rejectClose: false,
  }).catch(() => undefined);
  return value ? Math.min(max, Math.max(1, Math.floor(value))) : undefined;
}

export function initDrops() {
  document.addEventListener("drop", (event: DragEvent) => {
    const target = event.target as HTMLElement;
    if (!target?.closest || target.closest(".beavers-party-stash")) return;
    const carrier = rowItem(target);
    if (!isCarrier(carrier)) return;
    let data: any;
    try {
      data = JSON.parse(event.dataTransfer?.getData("text/plain") ?? "");
    } catch {
      return;
    }
    if (data?.type !== "Item" || !data.uuid) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const item = g.fromUuidSync(data.uuid);
    if (!item?.parent || isCarrier(item) || isStash(item.parent)) return;
    howMany(item, event).then((qty) => (qty ? putIn(item, qty) : undefined)).catch(warn);
  }, true);

  // dnd5e: currency transferred to the Party Stash item (Manage Currency), an item put into it
  Hooks.on("updateItem", (item: any, change: any, _options: any, userId: string) => {
    if (userId !== g.game.user.id) return;
    if (isCarrier(item) && foundry.utils.hasProperty(change, "system.currency")) carrierCoinsIn(item).catch(warn);
    else intoCarrier(item, change);
  });
  Hooks.on("createItem", (item: any, _options: any, userId: string) => {
    if (userId === g.game.user.id) intoCarrier(item, item);
  });
}

/** an item put into the Party Stash container (dnd5e system.container): into the stash */
function intoCarrier(item: any, change: any) {
  const container = foundry.utils.getProperty(change, "system.container");
  if (!container || !item.parent || isStash(item.parent)) return;
  if (!isCarrier(item.parent.items.get(container))) return;
  putIn(item).catch(warn);
}
