// The list of orders: plain data in, plain data out. Every function gives a new list and leaves the old one alone.
import { formatNumber, formatQuantity } from "./format.js";
import { confirmDeposit, createFee, createOrder, describeClaim, describeProblems, isBlank, isDepositIn, summarize } from "./order-state.js";
import { PLAIN_UNITS, SAME_UNIT } from "./order-words.js";
import { pickupHint, withoutPickupLines } from "./pickup-hint.js";

export const PAYMENTS = ["none", "deposit", "paid"];

/** Everything of an order that is kept, as plain data. */
function packOrder(order) {
  const { listId, ignored, ...rest } = order;
  return structuredClone({ ...rest, ignored: [...ignored] });
}

/** The order again, to go on with in the editor. It knows its place in the list, and whether the DP came in. */
export function openEntry({ id, order, payment }) {
  const { ignored, ...rest } = structuredClone(order);
  if (rest.deposit) rest.deposit.isIn = payment !== "none";
  const opened = { ...createOrder(), ...rest, ignored: new Set(ignored), listId: id };
  return { ...opened, unread: withoutPickupLines(opened, opened.unread) }; // v0.2.1 kept the pickup among them
}

/**
 * Add an order, or put back an entry that was removed.
 * @param {{id?: string, addedAt?: number, isExample?: boolean, entry?: object}} options
 */
export function addEntry(entries, order, { id, addedAt, isExample = false, entry } = {}) {
  const added = entry ?? {
    id, addedAt, isExample, isCancelled: false, payment: isDepositIn(order.deposit) ? "deposit" : "none", paidAmount: null, order: packOrder(order),
  };
  return sortEntries([...entries.filter((other) => other.id !== added.id), added]);
}

const sortEntries = (entries) => [...entries].sort((a, b) => {
  const [first, second] = [a, b].map((entry) => entry.order.pickup?.date || "9999");
  return first === second ? a.addedAt - b.addedAt : first < second ? -1 : 1;
});

const change = (entries, id, update) => entries.map((entry) => (entry.id === id ? { ...entry, ...update(entry) } : entry));

/** The corrected order takes the place of the old one. What was paid stays what was paid, and new chat text adds nothing to it. */
export function updateEntry(entries, id, order) {
  return sortEntries(change(entries, id, (entry) => {
    let { payment } = entry;
    const { deposit } = order;
    const isOnlySaid = !isDepositIn(deposit) && deposit?.value !== entry.order.deposit?.value;
    if (payment === "none" && isDepositIn(deposit)) payment = "deposit";
    if (payment === "deposit" && (!deposit || deposit.isIn === false || isOnlySaid)) payment = "none";
    return { payment, order: packOrder(order) };
  }));
}

export function setPayment(entries, id, payment) {
  return change(entries, id, ({ order }) => {
    const isEmptyDeposit = order.deposit && order.deposit.value === null && order.deposit.source === null;
    let { deposit } = order;
    if (payment === "deposit") deposit = confirmDeposit(order);
    else if (isEmptyDeposit) deposit = null;
    return { payment, paidAmount: payment === "paid" ? Math.max(0, summarize(order).total) : null, order: { ...order, deposit } };
  });
}

export const setDeposit = (entries, id, deposit) => change(entries, id, ({ order }) => ({
  payment: "deposit", paidAmount: null, order: { ...order, deposit: deposit ?? createFee(null) },
}));

export const cancelEntry = (entries, id, isCancelled) => change(entries, id, () => ({ isCancelled }));
export const removeEntry = (entries, id) => entries.filter((entry) => entry.id !== id);

/** Everything the screen and the text show about one order. */
export function describeEntry({ id, order, payment, paidAmount, isCancelled, isExample }) {
  const { rows, total, isComplete } = summarize(order);
  const deposit = order.deposit?.value ?? null;
  const moneyIn = payment === "paid" ? paidAmount : payment === "deposit" ? deposit ?? 0 : 0;
  const problem = describeOpen(order) || describeDifference(payment, total - moneyIn);
  const claim = describeClaim(order, payment);
  return {
    id, isCancelled, isExample, buyer: order.buyer.trim(), items: rows.map(describeRow).join(", "), pickup: order.pickup, pickupHint: pickupHint(order),
    total, isComplete, problem, payment, deposit, moneyIn, toCome: Math.max(0, total - moneyIn),
    claim, paymentNote: payment === "none" && deposit !== null && !claim ? `DP ${formatNumber(deposit)} belum ditandai masuk` : "",
  };
}

// The same sentence as on the receipt. Orders kept by v0.2.1 still have the pickup among the unread lines.
function describeOpen(order) {
  return describeProblems({ ...order, unread: withoutPickupLines(order, order.unread) });
}

function describeDifference(payment, difference) {
  if (payment !== "paid" || difference === 0) return "";
  return `Totalnya berubah setelah dibayar: ${difference > 0 ? "kurang" : "lebih"} ${formatNumber(Math.abs(difference))}.`;
}

const nameOf = (row) => row.name.trim().replace(/\s+/g, " ") || "barang tanpa nama";

function describeRow(row) {
  if (row.qty === null) return `${nameOf(row)}, jumlahnya belum ada`;
  return [formatQuantity(row.qty), row.unit, nameOf(row)].filter(Boolean).join(" ");
}

/** The totals on top. Cancelled orders are only counted as cancelled. */
export function sumUp(entries) {
  const active = entries.filter((entry) => !entry.isCancelled).map(describeEntry);
  const add = (key) => active.reduce((sum, entry) => sum + entry[key], 0);
  return {
    count: active.length, cancelled: entries.length - active.length, moneyIn: add("moneyIn"), toCome: add("toCome"),
    open: active.filter(({ problem }) => problem).length,
  };
}

// Other spellings of one unit. A "dus" or a "cup" may be something else than a "box" or a "gelas", so those stay apart.
const OTHER_SIZE = new Set(["dus", "kotak", "ktk", "cup"]);

function unitKey(unit) {
  if (!unit || PLAIN_UNITS.has(unit)) return "";
  return OTHER_SIZE.has(unit) ? unit : SAME_UNIT.get(unit) ?? unit;
}

/** The same item over all orders added up: { text }, by name. Only the same name and the same unit are the same item. */
export function itemsToPrepare(entries) {
  const items = new Map();
  for (const { order, isCancelled } of entries) {
    if (isCancelled) continue;
    for (const row of order.rows) {
      if (isBlank(row)) continue;
      const unit = unitKey(row.unit?.toLowerCase());
      const key = JSON.stringify([nameOf(row).toLowerCase(), unit, row.qty === null]);
      const item = items.get(key) ?? { name: nameOf(row), unit, qty: row.qty === null ? null : 0 };
      if (row.qty !== null) item.qty = Math.round((item.qty + row.qty) * 1_000) / 1_000;
      items.set(key, item);
    }
  }
  return [...items.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }) || a.unit.localeCompare(b.unit) || (a.qty === null) - (b.qty === null))
    .map((item) => ({ text: describeRow(item) }));
}

/** The entry this order is already in, or null. In a group chat every person has an order of their own. */
export function findSame(entries, order) {
  const same = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();
  const text = same(order.text);
  return entries.find((entry) => {
    if (entry.id === order.listId) return false;
    const other = entry.order;
    if (same(other.text) !== text) return false;
    if (text) return !(order.sender && other.sender && order.sender !== other.sender);
    return same(other.buyer) === same(order.buyer) && describeRows(other) === describeRows(order);
  }) ?? null;
}

const describeRows = ({ rows }) => JSON.stringify(rows.map((row) => [nameOf(row).toLowerCase(), row.unit, row.qty, row.price]));
