// The list as text for WhatsApp, made from the same facts as the screen.
import { formatDate, formatNumber } from "./format.js";
import { describeEntry, itemsToPrepare, sumUp } from "./order-list.js";
import { formatPickup } from "./pickup.js";

export const NO_NAME = "Tanpa nama";

export function describeCount({ count, cancelled }) {
  return `${count} pesanan${cancelled > 0 ? `, ${cancelled} batal` : ""}`;
}

export function describeOpenOrders({ open }) {
  return open > 0 ? `${open} pesanan belum beres, jadi angkanya masih bisa berubah.` : "";
}

/** A total with an open question never looks final. */
export function describeTotal({ total, problem }) {
  return `${problem ? "baru terhitung " : ""}Rp ${formatNumber(total)}`;
}

export function describePayment({ payment, deposit, toCome, paymentNote }) {
  if (payment === "paid") return "Lunas";
  if (payment === "deposit") return deposit === null ? "DP, jumlahnya belum diisi" : `DP ${formatNumber(deposit)}, sisa ${formatNumber(toCome)}`;
  return `Belum bayar${paymentNote ? ` (${paymentNote})` : ""}`;
}

export function listText(entries, now) {
  const sums = sumUp(entries);
  const items = itemsToPrepare(entries);
  const blocks = [
    ["*Daftar pesanan*", formatDate(now), describeCount(sums), `Sudah masuk: Rp ${formatNumber(sums.moneyIn)}`,
      `Belum masuk: Rp ${formatNumber(sums.toCome)}`, describeOpenOrders(sums)],
    ...entries.map((entry, i) => entryLines(describeEntry(entry), i + 1)),
    items.length > 0 ? ["*Yang harus disiapkan*", ...items.map(({ text }) => text)] : [],
  ];
  return blocks.map((lines) => lines.filter(Boolean).join("\n")).filter(Boolean).join("\n\n");
}

function entryLines(facts, number) {
  const name = `${number}. *${facts.buyer || NO_NAME}*${facts.isExample ? " (contoh)" : ""}`;
  if (facts.isCancelled) return [`${name}: BATAL`, facts.items];
  // Without "besok": the text is also read tomorrow.
  const pickup = formatPickup(facts.pickup);
  return [`${name}: ${describeTotal(facts)}`, facts.items, pickup && `Diambil: ${pickup}`, describePayment(facts), facts.problem];
}
