// Prices the seller filled in before, kept on this phone only.
import { PLAIN_UNITS } from "./order-words.js";

const STORAGE_KEY = "chat-receipt.prices";

/** @param {Storage} [storage] without it, or when it is blocked, prices last until the page closes. */
export function createPriceMemory(storage) {
  const prices = load(storage);
  const save = () => {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify([...prices]));
    } catch { /* private mode or full: keep working without saving */ }
  };
  return {
    get: (item) => prices.get(keyFor(item)) ?? null,
    set(item, price) {
      if (!cleanName(item.name) || !isPrice(price) || prices.get(keyFor(item)) === price) return;
      prices.set(keyFor(item), price);
      save();
    },
    setByKey(key, price) {
      if (!prices.has(key) || !isPrice(price)) return;
      prices.set(key, price);
      save();
    },
    forget(key) {
      prices.delete(key);
      save();
    },
    clear() {
      prices.clear();
      save();
    },
    /** By name: { key, label, price }. */
    list: () => [...prices]
      .map(([key, price]) => ({ key, label: labelFor(key), price }))
      .sort((a, b) => a.label.localeCompare(b.label, "id")),
  };
}

const isPrice = (value) => Number.isSafeInteger(value) && value >= 0;
const cleanName = (name) => name.toLowerCase().trim().replace(/\s+/g, " ");

// A box and a piece of the same thing have different prices.
function keyFor({ name, unit }) {
  return JSON.stringify([cleanName(name), PLAIN_UNITS.has(unit) ? "" : unit ?? ""]);
}

function labelFor(key) {
  const [name, unit] = JSON.parse(key);
  return unit ? `${name} (${unit})` : name;
}

function load(storage) {
  try {
    const entries = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    return new Map(entries.filter(([key, price]) => isPrice(price) && JSON.parse(key).length === 2));
  } catch {
    return new Map();
  }
}
