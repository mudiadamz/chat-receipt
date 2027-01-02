// The receipt as plain data. The picture and the text for WhatsApp are both made
// from it, so they can never show different numbers.
import { formatDate, formatNumber, formatQuantity } from "./format.js";
import { describeClaim, isDepositAsked, isDepositIn, needsChoice, rowAmount, summarize } from "./order-state.js";

const NO_PRICE = "belum ada harga";
const noAmount = (row) => (needsChoice(row) ? "harga belum jelas" : NO_PRICE);

/** @param {{shop: string, buyer: string, date: Date}} details */
export function buildReceipt(order, { shop, buyer, date }) {
  const summary = summarize(order);
  const fees = [];
  const deposit = isDepositAsked(order) ? null : order.deposit; // a question is no DP
  // A DP that is only in the chat is named as such, and nothing is taken off for it.
  const isOnlySaid = deposit?.value != null && !isDepositIn(deposit);
  if (order.shipping) fees.push({ label: "Ongkir", amount: feeText(order.shipping, summary.shipping) });
  if (order.discount) {
    const label = order.discount.percent ? `Diskon ${formatQuantity(order.discount.percent)}%` : "Diskon";
    fees.push({ label, amount: feeText(order.discount, -summary.discount) });
  }
  return {
    shop: shop.trim(), buyer: buyer.trim(), date, dateText: formatDate(date), isComplete: summary.isComplete,
    lines: summary.rows.map(receiptLine),
    textLines: summary.rows.map(textLine),
    goods: fees.length > 0 ? formatNumber(summary.goods) : null,
    fees,
    totalLabel: summary.isComplete ? "Total" : "Baru terhitung",
    total: `Rp ${formatNumber(summary.total)}`,
    depositLabel: isOnlySaid ? "DP (belum dikonfirmasi)" : "DP",
    deposit: deposit ? feeText(deposit, summary.deposit) : null,
    remainder: summary.isComplete && summary.remainder !== null && !isOnlySaid ? `Rp ${formatNumber(summary.remainder)}` : null,
  };
}

/**
 * What the seller has to know before sending it: money that is only named in the chat.
 * @param {"none"|"deposit"|"paid"} [payment] what the list says about this order, when it is in there
 * @returns {{text: string, canConfirm: boolean, isQuestion?: boolean}|null} `canConfirm`: one tap can put this DP on the receipt,
 *   `isQuestion`: the buyer only asked for it, so the tap agrees to it and does not say that it came in
 */
export function claimHint(order, payment) {
  const claim = describeClaim(order, payment);
  if (claim?.payment === "paid") return { text: `${claim.text}. Kalau uangnya sudah masuk, ketuk Lunas di daftar pesanan.`, canConfirm: false };
  if (claim?.amount === null) return { text: `${claim.text}. Kalau uangnya sudah masuk, isi jumlahnya di kolom DP.`, canConfirm: false };
  if (claim) return { text: `${claim.text}. Uangnya sudah masuk?`, canConfirm: true };
  if (payment !== "paid" && isDepositAsked(order)) {
    const { value, question } = order.deposit;
    return { text: `Ditanya: DP ${value === null ? `“${question?.text ?? ""}”` : formatNumber(value)} boleh?`, canConfirm: value !== null, isQuestion: true };
  }
  if (payment === "paid" || !order.deposit?.value || isDepositIn(order.deposit)) return null;
  return { text: `DP Rp ${formatNumber(order.deposit.value)} baru disebut di chat. Uangnya sudah masuk?`, canConfirm: true };
}

function feeText(fee, value) {
  return fee.value === null && !fee.percent ? NO_PRICE : formatNumber(value);
}

function receiptLine(row) {
  const amount = rowAmount(row);
  const count = `${formatQuantity(row.qty ?? "?")}${row.unit ? ` ${row.unit}` : ""}`;
  let detail = `${count} x ${formatNumber(row.price ?? 0)}`;
  if (amount === null) detail = row.unit ? count : `${count} buah`;
  else if (row.basis === "total") detail = `${row.unit ? count : `${count} buah`}, harga semuanya`;
  return { name: row.name.trim() || "Barang", detail, amount: amount === null ? noAmount(row) : formatNumber(amount) };
}

/** The same receipt as text, with the *bold* marks of WhatsApp. */
export function receiptText(receipt) {
  const blocks = [
    [`*${receipt.shop || "Nota pesanan"}*`, receipt.buyer && `Nota untuk ${receipt.buyer}`, receipt.dateText],
    receipt.textLines,
    [
      receipt.goods && `Belanja: ${receipt.goods}`,
      ...receipt.fees.map((fee) => `${fee.label}: ${fee.amount}`),
      `*${receipt.totalLabel}: ${receipt.total}${receipt.isComplete ? "" : " (belum lengkap)"}*`,
      receipt.deposit && `${receipt.depositLabel}: ${receipt.deposit}`,
      receipt.remainder && `*Sisa: ${receipt.remainder}*`,
    ],
  ];
  return blocks.map((lines) => lines.filter(Boolean).join("\n")).join("\n\n");
}

function textLine(row) {
  const amount = rowAmount(row);
  const count = formatQuantity(row.qty ?? "?");
  const what = `${count} ${row.unit || "x"} ${row.name.trim() || "Barang"}`;
  if (amount === null) return `${what} = ${noAmount(row)}`;
  const each = row.basis === "each" && row.qty !== 1 ? ` @ ${formatNumber(row.price)}` : "";
  return `${what}${each} = ${formatNumber(amount)}`;
}

export function receiptFileName({ buyer, date }) {
  const name = buyer.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const pad = (value) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return ["nota", name, day].filter(Boolean).join("-") + ".png";
}
