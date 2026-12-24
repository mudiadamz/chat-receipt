// The list on this phone. These are orders of real people: when something cannot be kept or read, the page has to say so.
import { PAYMENTS } from "./order-list.js";
import { isDate } from "./parse-order.js";
import { isPickup } from "./pickup.js";
import { isFee, isRow, isText } from "./saved-order.js";

const STORAGE_KEY = "chat-receipt.list";
const DAMAGED_KEY = "chat-receipt.list-damaged"; // what could not be read, as it was

/** @param {Storage} [storage] without it, or when it is blocked or full, change() says false */
export function createListStore(storage) {
  function readDamaged() {
    try {
      const kept = JSON.parse(storage.getItem(DAMAGED_KEY) ?? "[]");
      return Array.isArray(kept) ? kept : [];
    } catch {
      return [];
    }
  }

  /** `damage`: how many orders could not be read, now or before. `isAllLost`: a whole list, so nobody knows how many. */
  function read() {
    let raw = null;
    try {
      raw = storage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      return { entries: [], damage: 0, isAllLost: false, raw: null, found: 0 };
    }
    const damaged = storage ? readDamaged() : [];
    const earlier = damaged.reduce((sum, item) => sum + (Number(item?.count) || 1), 0);
    const wasAllLost = damaged.some((item) => !item?.count);
    if (raw === null) return { entries: [], damage: earlier, isAllLost: wasAllLost, raw, found: 0 };
    let kept = null;
    try {
      kept = JSON.parse(raw);
    } catch { /* told below */ }
    const entries = Array.isArray(kept) ? kept.filter(isEntry).map(withoutFalseItems) : [];
    const found = Array.isArray(kept) ? kept.length - entries.length : 1;
    return { entries, damage: earlier + found, isAllLost: wasAllLost || !Array.isArray(kept), raw, found };
  }

  /**
   * Always starts from what is on the phone now, so that two open pages do not lose each other's orders.
   * @param {(entries: object[]) => object[]} update
   * @returns {boolean} whether it was really kept
   */
  function change(update) {
    if (!storage) return false;
    const { entries, raw, found, isAllLost } = read();
    try {
      const damaged = readDamaged();
      if (found > 0 && damaged.at(-1)?.raw !== raw) storage.setItem(DAMAGED_KEY, JSON.stringify([...damaged, { count: isAllLost ? null : found, raw }]));
      const text = JSON.stringify(update(entries));
      storage.setItem(STORAGE_KEY, text);
      return storage.getItem(STORAGE_KEY) === text;
    } catch {
      return false;
    }
  }

  function clear() {
    if (!storage) return false;
    try {
      storage.removeItem(STORAGE_KEY);
      storage.removeItem(DAMAGED_KEY);
      return true;
    } catch {
      return false;
    }
  }

  /** The seller has seen it. The good orders stay. */
  function forgetDamage() {
    if (!change((entries) => entries)) return;
    try {
      storage.removeItem(DAMAGED_KEY);
    } catch { /* then it is said again next time */ }
  }

  return { read, change, clear, forgetDamage };
}

// Up to v0.2.1 "diambil 26 Desember" was also an item, 26 of "diambil Desember". It has no price, so no total changes.
function withoutFalseItems(entry) {
  const { order } = entry;
  const rows = order.pickup?.date ? order.rows.filter((row) => row.isManual || row.price !== null || !row.source || !isDate(row, row.source)) : order.rows;
  return rows.length === order.rows.length ? entry : { ...entry, order: { ...order, rows } };
}

const isNumberOrNone = (value) => value === null || Number.isSafeInteger(value);
const isList = (value, isRight) => Array.isArray(value) && value.every(isRight);

// Leaving out only the damaged part would give a wrong total that looks right. So it is the whole order or nothing.
function isEntry(entry) {
  return isText(entry?.id) && Number.isFinite(entry.addedAt) && PAYMENTS.includes(entry.payment) && isNumberOrNone(entry.paidAmount)
    && (entry.payment !== "paid" || entry.paidAmount !== null) && typeof entry.isCancelled === "boolean" && typeof entry.isExample === "boolean"
    && isKeptOrder(entry.order);
}

function isKeptOrder(order) {
  return isText(order?.text) && isText(order.buyer) && (order.sender === null || isText(order.sender)) && isList(order.senders, isText)
    && isList(order.rows, isRow) && isList(order.unread, (line) => isText(line?.text) && isText(line.key))
    && isList(order.ignored, isText) && isList(order.statedTotals, Number.isFinite)
    && [order.shipping, order.discount, order.deposit].every((fee) => fee === null || isFee(fee))
    && (order.pickup === null || isPickup(order.pickup)) && (order.pastedOn === null || isText(order.pastedOn));
}
