// The stash's sheet: the items and coins in the stash, the party with the share each carries, and the balance.
// Drop an item of yours onto it: into the stash. Drag an item of the stash onto an avatar (or an actor's sheet): to
// that actor. The Gamemaster drops an actor onto the party to add it.

import { NS, bsi, coinIdOf, dataOf, g, hasWeight, i18n, normalize, valueOf, valueText, weightOf, qtyOf, round, stashWeight, withShare, type Member } from "./stash.ts";
import { addFound, coinsIn, putIn, takeOut } from "./moves.ts";

const TEMPLATE = `modules/${NS}/templates/stash.hbs`;

const warn = (e: unknown) => g.ui.notifications?.warn((e as any)?.message ?? String(e));

/** how many to move: asked when there are more than one (shift: all of them) */
async function askQty(item: any, event?: DragEvent): Promise<number | undefined> {
  const max = qtyOf(item);
  if (max <= 1 || event?.shiftKey) return max;
  const { DialogV2 } = g.foundry.applications.api;
  const value = await DialogV2.prompt({
    window: { title: i18n("move.title", { name: item.name }) },
    content: `<label class="bps-qty-ask">${i18n("move.howMany", { max })} <input type="number" name="qty" min="1" max="${max}" step="1" value="${max}" autofocus></label>`,
    ok: { label: i18n("move.ok"), callback: (_e: any, button: any) => Number(button.form.elements.qty.value) },
    rejectClose: false,
  }).catch(() => undefined);
  if (!value) return undefined;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

/** the coins to put in: each currency with what the actor has */
async function askCoins(actor: any): Promise<Record<string, number> | undefined> {
  const have = bsi().actorCurrenciesGet(actor) ?? {};
  const rows = (bsi().configCurrencies ?? []).map((c: any) =>
    `<label class="bps-coin-ask"><span>${c.label}</span><small>${i18n("coinsHave", { n: Number(have[c.id]) || 0 })}</small>
      <input type="number" name="${c.id}" min="0" max="${Number(have[c.id]) || 0}" step="1" value="0"></label>`).join("");
  const { DialogV2 } = g.foundry.applications.api;
  return DialogV2.prompt({
    window: { title: i18n("coinsDialog", { name: actor.name }) },
    content: `<div class="bps-coins-ask">${rows}</div>`,
    ok: {
      label: i18n("coinsPutIn"),
      callback: (_e: any, button: any) => Object.fromEntries((bsi().configCurrencies ?? [])
        .map((c: any) => [c.id, Math.floor(Number(button.form.elements[c.id]?.value) || 0)])),
    },
    rejectClose: false,
  }).catch(() => undefined);
}

/** the actor the user acts for: the selected token's, else the character, if it is a member */
function myMember(members: Member[]): any {
  const ids = new Set(members.map((m) => m.uuid));
  const token = g.canvas?.tokens?.controlled?.find((t: any) => ids.has(t.actor?.uuid));
  if (token) return token.actor;
  const character = g.game.user?.character;
  return character && ids.has(character.uuid) ? character : undefined;
}

export function stashSheetClass() {
  const { HandlebarsApplicationMixin } = g.foundry.applications.api;
  const { ActorSheetV2 } = g.foundry.applications.sheets;

  return class StashSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static DEFAULT_OPTIONS = {
      classes: ["beavers-party-stash"],
      position: { width: 760, height: 680 },
      window: { resizable: true, icon: "fas fa-sack" },
    };

    static PARTS = {
      main: { template: TEMPLATE, scrollable: [".bps-scroll"] },
    };

    get title() {
      return i18n("title");
    }

    async _prepareContext(options: any) {
      const context = await super._prepareContext(options);
      const stash = this.document;
      const data = dataOf(stash);
      const unit = bsi().configWeightUnit;
      const total = stashWeight(stash);
      const currencies = bsi().configCurrencies ?? [];
      const me = myMember(data.members);
      const members = data.members.map((m) => {
        const actor = g.fromUuidSync(m.uuid);
        return {
          uuid: m.uuid,
          name: actor?.name ?? "?",
          img: actor?.img ?? "icons/svg/mystery-man.svg",
          share: m.share,
          carries: hasWeight() ? round((total * m.share) / 100) : undefined,
          canEdit: !!actor?.isOwner || g.game.user.isGM,
          me: me?.uuid === m.uuid,
        };
      });
      const items = stash.items.contents
        .map((item: any) => ({
          id: item.id,
          uuid: item.uuid,
          name: item.name,
          img: item.img,
          qty: qtyOf(item),
          weight: hasWeight() ? round(weightOf(item)) : undefined,
          // a coin row is its own value
          value: coinIdOf(item) ? "" : valueText(valueOf(item)),
          coin: !!coinIdOf(item),
        }))
        .sort((a: any, b: any) => a.name.localeCompare(b.name));
      // the coin items on top, apart from the items
      const coinRows = items.filter((i: any) => i.coin);
      const itemRows = items.filter((i: any) => !i.coin);
      const groups = [
        { icon: "fa-coins", label: i18n("coins"), rows: coinRows },
        { icon: "fa-sack", label: i18n("items"), rows: itemRows },
      ].filter((group) => group.rows.length);
      const coins = currencies.map((c: any) => ({ id: c.id, label: c.label, img: c.component?.img, have: data.coins[c.id] ?? 0 }));
      // each coin as it is, not exchanged
      const coinsTotal = coins.filter((c: any) => c.have > 0).map((c: any) => `${c.have} ${c.label}`).join(", ") || i18n("noCoins");
      const balance = data.members.map((m) => {
        const of = data.log.filter((e) => e.actor === m.uuid);
        const sum = (op: string, isCoins: boolean) => of.filter((e) => e.op === op && !!e.coins === isCoins).reduce((s, e) => s + e.value, 0);
        // each coin as it was moved, not exchanged
        const coinsText = (op: string) => {
          const c: Record<string, number> = {};
          for (const e of of.filter((e) => e.op === op && e.coins)) {
            for (const [k, v] of Object.entries(e.amounts ?? {})) c[k] = (c[k] ?? 0) + v;
          }
          return currencies.filter((x: any) => c[x.id]).map((x: any) => `${c[x.id]} ${x.label}`).join(", ") || "–";
        };
        const itemsIn = sum("in", false), itemsOut = sum("out", false);
        return {
          name: g.fromUuidSync(m.uuid)?.name ?? "?",
          itemsIn: valueText(itemsIn), itemsOut: valueText(itemsOut),
          itemsNet: (itemsIn < itemsOut ? "−" : "") + valueText(Math.abs(itemsIn - itemsOut)),
          coinsIn: coinsText("in"), coinsOut: coinsText("out"),
        };
      });
      const log = [...data.log].reverse().slice(0, 50).map((e) => ({
        ...e,
        when: new Date(e.at).toLocaleString(),
        arrow: e.op === "in" ? "fa-arrow-right-to-bracket" : e.op === "add" ? "fa-plus" : "fa-arrow-right-from-bracket",
        verb: i18n(e.op === "in" ? "putIn" : e.op === "add" ? "added" : "tookOut"),
      }));
      return {
        ...context,
        isGM: g.game.user.isGM,
        unit,
        hasWeight: hasWeight(),
        total: round(total),
        members,
        hasMembers: members.length > 0,
        me: me ? { uuid: me.uuid, name: me.name } : undefined,
        items,
        groups,
        // headed only when there are both
        grouped: coinRows.length > 0 && itemRows.length > 0,
        coins,
        coinsTotal,
        // put coins in with a dialog: not where coins are items (drag them) or in dnd5e (Manage Currency)
        coinDialog: g.game.system.id !== "dnd5e" && !currencies.some((c: any) => c.uuid) && currencies.length > 0,
        balance,
        log,
      };
    }

    /** the window stays between renders: its listeners once */
    _onFirstRender(context: any, options: any) {
      super._onFirstRender?.(context, options);
      // into the stash: an item dropped anywhere on the sheet (not on an avatar)
      this.element.addEventListener("dragover", (e: DragEvent) => e.preventDefault());
      this.element.addEventListener("drop", (e: DragEvent) => void this.#onDrop(e));
    }

    _onRender(context: any, options: any) {
      super._onRender?.(context, options);
      const html: HTMLElement = this.element;
      const stash = this.document;

      // out of the stash: drag an item
      html.querySelectorAll<HTMLElement>(".bps-item[data-uuid]").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          e.dataTransfer?.setData("text/plain", JSON.stringify({ type: "Item", uuid: row.dataset.uuid, [NS]: true }));
        });
      });

      // onto an avatar: to that actor
      html.querySelectorAll<HTMLElement>(".bps-member").forEach((el) => {
        el.addEventListener("dragover", (e) => {
          e.preventDefault();
          el.classList.add("over");
        });
        el.addEventListener("dragleave", () => el.classList.remove("over"));
        el.addEventListener("drop", (e) => {
          e.preventDefault();
          e.stopPropagation();
          el.classList.remove("over");
          void this.#onDropMember(e, el.dataset.uuid!);
        });
      });

      // a share typed in
      html.querySelectorAll<HTMLInputElement>(".bps-share input").forEach((input) => {
        input.addEventListener("change", async () => {
          const { members } = dataOf(stash);
          await stash.update({ [`flags.${NS}.members`]: withShare(members, input.dataset.uuid!, Number(input.value)) });
        });
      });

      // take: to my actor
      html.querySelectorAll<HTMLElement>("[data-take]").forEach((button) => {
        button.addEventListener("click", async (e) => {
          const item = stash.items.get(button.dataset.take);
          const actor = myMember(dataOf(stash).members);
          if (!item || !actor) return;
          const qty = await askQty(item, e as any);
          if (qty) await takeOut(item, actor, qty).catch(warn);
        });
      });

      // the Gamemaster removes a member
      html.querySelectorAll<HTMLElement>("[data-remove]").forEach((button) => {
        button.addEventListener("click", async () => {
          const { members } = dataOf(stash);
          const rest = members.filter((m) => m.uuid !== button.dataset.remove);
          await stash.update({ [`flags.${NS}.members`]: normalize(rest) });
        });
      });

      // coins in, for systems without coin items or a currency dialog: asked for my actor
      html.querySelector("[data-coins-dialog]")?.addEventListener("click", async () => {
        const actor = myMember(dataOf(stash).members);
        if (!actor) return;
        const coins = await askCoins(actor);
        if (coins) await coinsIn(actor, coins).catch(warn);
      });
    }

    /** ActorSheetV2's own drop would copy the item: this sheet moves it */
    async _onDrop(_event: DragEvent) {}

    async #onDrop(event: DragEvent) {
      event.preventDefault();
      const data = g.foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
      const stash = this.document;
      if (data?.type === "Item") {
        const item = await g.fromUuid(data.uuid);
        if (!item || item.parent === stash) return;
        // from the Items sidebar or a compendium: the Gamemaster adds a copy
        if (!item.parent) {
          if (g.game.user.isGM) await addFound(item).catch(warn);
          return;
        }
        const qty = await askQty(item, event);
        if (qty) await putIn(item, qty).catch(warn);
      } else if (data?.type === "Actor" && g.game.user.isGM) {
        const actor = await g.fromUuid(data.uuid);
        const { members } = dataOf(stash);
        if (!actor || actor === stash || members.some((m) => m.uuid === actor.uuid)) return;
        // the newcomer gets an equal part
        const share = members.length ? 100 / (members.length + 1) : 100;
        const scaled = members.map((m) => ({ ...m, share: (m.share * (100 - share)) / 100 }));
        await stash.update({ [`flags.${NS}.members`]: normalize([...scaled, { uuid: actor.uuid, share }]) });
      }
    }

    async #onDropMember(event: DragEvent, uuid: string) {
      const data = g.foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
      if (data?.type !== "Item") return;
      const item = await g.fromUuid(data.uuid);
      const actor = await g.fromUuid(uuid);
      if (!item || !actor) return;
      if (item.parent === this.document) {
        const qty = await askQty(item, event);
        if (qty) await takeOut(item, actor, qty).catch(warn);
      }
    }
  };
}
