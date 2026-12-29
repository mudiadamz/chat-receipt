// The chat and the choices made, kept on this phone only: phones close pages in the background.
import { createOrder, isAnotherOrder } from "./order-state.js";
import { fromIso, isPickup } from "./pickup.js";

const STORAGE_KEY = "chat-receipt.order";
const FEES = ["shipping", "discount", "deposit"];

/**
 * @param {Storage} [storage] without it, or when it is blocked or full, the order lasts until the page closes
 * @param {string} example the text of the example, which is not the seller's own and is never kept
 */
export function createSavedOrder(storage, example) {
  let isExample = false;

  function clear() {
    try {
      storage?.removeItem(STORAGE_KEY);
    } catch { /* blocked: then nothing was saved either */ }
  }

  return {
    /** Call it after every change. An empty order removes what was kept. */
    save(order) {
      // A small change in the example does not make it an order of the seller.
      isExample = order.text.trim() === example || (isExample && !isAnotherOrder(example, order.text));
      if (isExample || (!order.text.trim() && order.rows.length === 0)) {
        clear();
        return;
      }
      try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(pack(order)));
      } catch {
        clear(); // full: rather nothing than an older order
      }
    },
    /** The order to go on with, or null. Give it to readChat, which reads the text again. */
    load() {
      try {
        return unpack(JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null"));
      } catch {
        return null;
      }
    },
    clear,
    /** Whether the order given to save() last is the example. */
    isExample: () => isExample,
  };
}

function pack({ text, sender, rows, ignored, shipping, discount, deposit, buyer, isBuyerTyped, pickup, pastedOn, listId }) {
  return { text, sender, rows, ignored: [...ignored], shipping, discount, deposit, buyer, isBuyerTyped, pickup, pastedOn, listId };
}

// Whatever is damaged is left out; the text alone is enough to read the order again.
function unpack(kept) {
  if (!isText(kept?.text) || !kept.text.trim()) return null;
  const order = createOrder();
  const list = (value) => (Array.isArray(value) ? value : []);
  Object.assign(order, {
    text: kept.text,
    sender: isText(kept.sender) ? kept.sender : null,
    rows: list(kept.rows).filter(isRow),
    ignored: new Set(list(kept.ignored).filter(isText)),
    buyer: isText(kept.buyer) ? kept.buyer : "",
    isBuyerTyped: kept.isBuyerTyped === true,
    pickup: isPickup(kept.pickup) ? kept.pickup : null,
    pastedOn: isText(kept.pastedOn) && fromIso(kept.pastedOn) ? kept.pastedOn : null,
    listId: isText(kept.listId) ? kept.listId : null,
  });
  for (const kind of FEES) order[kind] = isFee(kept[kind]) ? kept[kind] : null;
  return order;
}

export const isText = (value) => typeof value === "string";
const isNone = (value) => value === null;
const isFlag = (value) => typeof value === "boolean";
const isAmount = (value) => Number.isSafeInteger(value) && value >= 0;
const isOver0 = (value) => Number.isFinite(value) && value > 0;
const isQuestion = (value) => isText(value?.text) && Array.isArray(value.options) && value.options.every(Number.isFinite)
  && (value.quantities === undefined || (Array.isArray(value.quantities) && value.quantities.every(isOver0)));

export function isRow(row) {
  return isText(row?.key) && isText(row.name) && isText(row.unit) && (isNone(row.qty) || isOver0(row.qty))
    && (isNone(row.price) || isAmount(row.price)) && [null, "each", "total"].includes(row.basis) && isFlag(row.basisIsClear)
    && (isNone(row.question) || isQuestion(row.question)) && (isNone(row.source) || isText(row.source))
    && isFlag(row.fromMemory) && isFlag(row.isManual);
}

export function isFee(fee) {
  return Boolean(fee) && (isNone(fee.value) || isAmount(fee.value)) && (isNone(fee.percent) || isOver0(fee.percent))
    && (isNone(fee.question) || isQuestion(fee.question)) && (isNone(fee.source) || isText(fee.source));
}
