// The order on the page: what was read from the chat plus what was changed by hand.
import { formatNumber } from "./format.js";
import { parseOrder } from "./parse-order.js";
import { asksDeposit, coversClaim, mentionsDeposit, readClaims } from "./payment-claim.js";
import { pickupKeys, withoutPickupLines } from "./pickup-hint.js";
import { fromIso, readPickup, toIso } from "./pickup.js";

const FEES = ["shipping", "discount", "deposit"];

export function createOrder() {
  return {
    text: "", sender: null, senders: [], rows: [], unread: [], shipping: null, discount: null, deposit: null,
    statedTotals: [], buyer: "", isBuyerTyped: false, ignored: new Set(),
    pickup: null, pastedOn: null, // the day the chat came in: "besok" counts from there
    listId: null, // the order in the list that is being corrected
  };
}

/** A fee typed by hand has no source, so new chat text does not take it away. */
export const createFee = (value) => ({ value, percent: null, question: null, source: null });

/**
 * Whether the seller says that the DP came in: by typing it, or with a tap, which sets `isIn`.
 * A DP that is only in the chat is somebody's word.
 */
export const isDepositIn = (deposit) => Boolean(deposit) && deposit.value !== null && (deposit.isIn ?? deposit.source === null);

/** Whether the buyer only asked for this DP, "dp dulu 20rb boleh?", and the seller did not answer yet. */
export function isDepositAsked(order) {
  const { deposit } = order;
  if (!deposit || deposit.source === null || isDepositIn(deposit) || deposit.isAccepted || !asksDeposit(order.text, order)) return false;
  // "boleh dp 50rb?" and later "udah aku transfer": then it is more than a question.
  return !readClaims(order.text, order).some(({ isFull, amount }) => !isFull && (amount === null || amount === deposit.value));
}

/** The seller agrees to the DP the buyer asked for. Whether the money came in is another question. */
export const acceptDeposit = ({ deposit }) => ({ ...deposit, isAccepted: true });

/** The DP after the seller's tap: the amount typed before, or the one the buyer named. */
export function confirmDeposit(order) {
  const { deposit } = order;
  const amount = deposit?.source === null ? deposit.value : describeClaim(order)?.amount ?? deposit?.value ?? null;
  return { ...(deposit?.value === amount ? deposit : { ...createFee(amount), source: deposit?.source ?? null }), isIn: true };
}

/**
 * Read the chat again after every change of the text. Lines that did not change
 * keep their row, with everything edited in it.
 * @param {object} previous the order so far
 * @param {string} text the whole chat
 * @param {{sender?: string, memory?: {get: Function}, now?: Date}} options sender: a name, "" for everyone, undefined for no choice yet
 */
export function readChat(previous, text, { sender = previous.sender, memory, now = new Date() } = {}) {
  const base = isAnotherOrder(previous.text, text) ? createOrder() : previous;
  const chosen = base === previous ? sender : null;
  const parsed = parseOrder(text, { sender: chosen });
  const known = new Map(base.rows.map((row) => [row.key, row]));
  const uniqueKey = countKeys();
  const claims = readClaims(text, { sender: chosen });
  const rows = parsed.items
    .map((item) => ({ ...item, key: uniqueKey(`${item.source}|${item.name}`) }))
    .filter((item) => !base.ignored.has(item.key))
    .map((item) => known.get(item.key) ?? createRow(item, memory));
  const order = {
    ...base, text, sender: chosen, senders: parsed.senders, statedTotals: parsed.statedTotals,
    rows: [...rows, ...base.rows.filter((row) => row.isManual)],
    unread: parsed.unread
      .map((entry) => ({ ...entry, key: uniqueKey(`unread|${entry.text}`) }))
      .filter((entry) => !base.ignored.has(entry.key) && !(rows.length > 0 && coversClaim(claims, entry.text))),
    buyer: base.isBuyerTyped ? base.buyer : guessBuyer(parsed.senders, chosen),
  };
  for (const kind of FEES) order[kind] = mergeFee(base, parsed, kind);
  order.pastedOn = text.trim() ? base.pastedOn ?? toIso(now) : null;
  order.pickup = mergePickup(base, order, now);
  order.unread = withoutPickupLines(order, order.unread);
  return order;
}

function mergePickup(base, { text, sender, pastedOn }, now) {
  if (base.pickup?.source === null) return base.pickup; // typed by hand
  // Something new under a chat from an earlier day: its "besok" may count from then or from today.
  const days = text === base.text ? [fromIso(pastedOn) ?? now] : [fromIso(pastedOn) ?? now, now];
  const [first, second = first] = days.map((day) => readPickup(text, { sender, now: day }));
  if (!first || base.ignored.has(`pickup|${first.source}`)) return null;
  return first.date === second?.date ? first : base.pickup?.source === first.source ? base.pickup : null;
}

/** The pickup as the seller filled it in, or null. What the chat says about it is settled then. */
export function setPickup(order, pickup) {
  for (const key of pickup?.date || order.pickup?.source ? pickupKeys(order) : []) order.ignored.add(key);
  order.pickup = pickup;
}

/** Add a row by hand. It stays when the text changes, until another order is pasted. */
export function addRow(order, fields = {}) {
  const row = {
    key: `manual|${order.rows.length}|${Math.random()}`, name: "", unit: "", qty: 1, price: null, basis: "each",
    basisIsClear: true, question: null, source: null, fromMemory: false, isManual: true, ...fields,
  };
  order.rows.push(row);
  return row;
}

function createRow(item, memory) {
  const row = { ...item, fromMemory: false, isManual: false };
  const remembered = item.price === null && !item.question ? memory?.get(item) ?? null : null;
  if (remembered === null) return row;
  return { ...row, price: remembered, basis: "each", basisIsClear: true, fromMemory: true };
}

function countKeys() {
  const seen = new Map();
  return (text) => {
    const count = (seen.get(text) ?? 0) + 1;
    seen.set(text, count);
    return `${count}|${text}`;
  };
}

// Typing changes a little at a time. When less than half of the old text is left
// at the start and the end, this is the next buyer: old rows and names must go.
export function isAnotherOrder(before, after) {
  const old = before.trim();
  const now = after.trim();
  if (!old || old === now) return false;
  if (!now) return true;
  const shortest = Math.min(old.length, now.length);
  let start = 0;
  while (start < shortest && old[start] === now[start]) start++;
  let end = 0;
  while (end < shortest - start && old.at(-1 - end) === now.at(-1 - end)) end++;
  return start + end < Math.min(old.length / 2, 200) && old.length > 3;
}

function guessBuyer(senders, chosen) {
  const name = chosen || (senders.length === 1 ? senders[0] : "");
  return /\p{L}/u.test(name) ? name : ""; // not a phone number
}

function mergeFee(base, parsed, kind) {
  const before = base[kind];
  const now = parsed[kind];
  const isOwn = Boolean(before) && (before.source === null || before.isIn === true);
  if (!now || base.ignored.has(`${kind}|${now.source}`)) return isOwn ? before : null;
  return isOwn || before?.source === now.source ? before : now;
}

/** What one row costs, or null while its price, quantity or the choice "each or for all" is missing. */
export function rowAmount(row) {
  const { qty, price, basis } = row;
  if (price === null || !(qty > 0) || needsChoice(row)) return null;
  return basis === "total" ? price : Math.round(qty * price);
}

/** "beras 5kg 70rb": there is a price, but only the seller knows whether it is per kilo. */
export const needsChoice = ({ qty, price, basis }) => basis === null && price !== null && qty > 0 && qty !== 1;

/** The seller tapped one of the possible prices. In "1.500 x 750" the other number is the quantity then. */
export function answerPrice(row, value) {
  const { options, quantities } = row.question;
  const qty = row.qty ?? quantities?.[options.indexOf(value)] ?? null;
  Object.assign(row, { qty, price: value, question: null, basisIsClear: row.basis !== null, fromMemory: false });
}

export const isBlank = (row) => !row.name.trim() && row.price === null && !row.question;

export function summarize(order) {
  const rows = order.rows.filter((row) => !isBlank(row));
  const missing = rows.filter((row) => rowAmount(row) === null);
  const goods = rows.reduce((sum, row) => sum + (rowAmount(row) ?? 0), 0);
  const feeValue = (fee) => (fee?.percent ? Math.round((goods * fee.percent) / 100) : fee?.value ?? 0);
  const isAsked = isDepositAsked(order);
  const missingFees = FEES.filter((kind) => order[kind] && order[kind].value === null && !order[kind].percent && !(kind === "deposit" && isAsked));
  const [shipping, discount, deposit] = FEES.map((kind) => feeValue(order[kind]));
  const total = goods + shipping - discount;
  return {
    rows, missing, missingFees, goods, shipping, discount, deposit, total,
    remainder: order.deposit && !isAsked && !missingFees.includes("deposit") ? total - deposit : null,
    isComplete: missing.length === 0 && missingFees.length === 0,
  };
}

/**
 * What the buyer says about having paid, while the seller did not confirm it, or null.
 * @param {"none"|"deposit"|"paid"} payment what the seller said
 * @returns {{text: string, payment: "deposit"|"paid", amount: number|null}|null} `payment`: what it would be if it is
 *   true, `amount`: the DP to fill in then
 */
export function describeClaim(order, payment = isDepositIn(order.deposit) ? "deposit" : "none") {
  const claims = payment === "paid" ? [] : readClaims(order.text, order);
  // With a DP confirmed, only "sudah lunas" is still open.
  if (claims.length === 0 || (payment === "deposit" && !claims.some(({ isFull }) => isFull))) return null;
  const { total, isComplete } = summarize(order);
  const planned = order.deposit?.value ?? null; // "dp dulu 50rb ya", and later "udah aku transfer"
  const isAll = ({ isFull, isPart, amount }) => isFull
    || (!isPart && (amount === null ? !order.deposit && !mentionsDeposit(order.text) : isComplete && amount >= total));
  const amounts = new Set(claims.map(({ isFull, amount }) => (isFull ? null : amount ?? planned)));
  return {
    text: claims.map(({ by, word, amount }) => {
      const named = amount ?? (word === "DP" ? planned : null);
      return `${by ?? "Pembeli"} bilang sudah ${word}${named === null ? "" : ` Rp ${formatNumber(named)}`}`;
    }).join(", "),
    payment: claims.some(isAll) ? "paid" : "deposit",
    amount: amounts.size === 1 ? [...amounts][0] : null,
  };
}

const FEE_NAMES = { shipping: "ongkir", discount: "diskon", deposit: "DP" };

/** One plain sentence about why the total may be wrong, or "" when nothing stands out. */
export function describeProblems(order) {
  const summary = summarize(order);
  const unread = order.unread.length > 0 ? `${order.unread.length} tulisan belum kebaca` : "";
  if (summary.rows.length === 0) return unread ? `Belum ada barangnya, dan ${unread}.` : "Belum ada barangnya.";
  const senders = describeSenders(order);
  if (senders) return `Cek dulu: ${senders}.`;
  if (!summary.isComplete) {
    const missing = describeMissing(summary);
    return `Belum lengkap: ${missing}${unread ? `, dan ${unread}` : ""}.`;
  }
  const problem = unread || describeRepeated(summary.rows) || describeTotals(order, summary);
  return problem ? `Cek dulu: ${problem}.` : "";
}

function describeMissing({ missing, missingFees }) {
  const names = [...missing.map((row) => row.name.trim() || "barang tanpa nama"), ...missingFees.map((kind) => FEE_NAMES[kind])];
  if (names.length === 1) {
    if (missing[0]?.question?.quantities) return `jumlah dan harga ${names[0]} belum dipilih`;
    if (missing.some(needsChoice)) return `harga ${names[0]} belum dipilih, per ${missing[0].unit} atau untuk semua`;
    const isPriced = missing.length === 1 && missing[0].price !== null;
    return `${names[0]} belum ada ${isPriced ? "jumlahnya" : missingFees.length === 1 && missingFees[0] !== "shipping" ? "angkanya" : "harganya"}`;
  }
  const others = missingFees.map((kind) => FEE_NAMES[kind]).join(" dan ");
  if (missing.length === 0) return `${others} belum ada angkanya`;
  return `${missing.length} barang${others ? ` dan ${others}` : ""} belum ${missing.some(needsChoice) ? "jelas" : "ada"} harganya`;
}

function describeSenders({ senders, sender }) {
  if (senders.length < 2 || sender !== null) return "";
  return `chat ini dari ${senders.length} orang, pilih pesanan siapa yang dihitung`;
}

function describeRepeated(rows) {
  const counts = new Map();
  for (const row of rows) {
    const name = row.name.toLowerCase().trim();
    counts.set(name, { name: row.name.trim(), count: (counts.get(name)?.count ?? 0) + 1 });
  }
  const repeated = [...counts.values()].find(({ name, count }) => name && count > 1);
  return repeated ? `${repeated.name} tertulis ${repeated.count} kali, jangan sampai dobel` : "";
}

function describeTotals({ statedTotals }, { rows, goods, total, remainder, discount }) {
  if (total < 0 || discount > goods) return "diskonnya lebih besar dari belanjanya";
  if (remainder !== null && remainder < 0) return "DP-nya lebih besar dari totalnya";
  const stated = statedTotals.findLast((value) => ![total, goods, remainder].includes(value));
  if (stated === undefined) return "";
  const sentence = `di chat tertulis total ${formatNumber(stated)}, hitungan di sini ${formatNumber(total)}`;
  const saving = rows.reduce((sum, row) => sum + (row.basisIsClear ? 0 : rowAmount(row) - rowAmount({ ...row, basis: "total" })), 0);
  return saving > 0 && total - saving === stated ? `${sentence}. Mungkin harganya sudah untuk semua` : sentence;
}
