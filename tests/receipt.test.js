// The receipt as data, as text for WhatsApp, and the line wrapping of the picture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createFee, createOrder, readChat } from "../src/order-state.js";
import { buildReceipt, receiptFileName, receiptText } from "../src/receipt.js";
import { wrapText } from "../src/wrap-text.js";
import { formatDate, formatNumber, formatQuantity, readPrice, readQuantity } from "../src/format.js";

const DATE = new Date(2026, 11, 23, 9, 30);
const receiptFor = (text, details = {}) =>
  buildReceipt(readChat(createOrder(), text), { shop: "", buyer: "", date: DATE, ...details });

test("numbers and dates the Indonesian way", () => {
  assert.deepEqual([0, 500, 5_000, 1_500_000, -2_000].map(formatNumber), ["0", "500", "5.000", "1.500.000", "-2.000"]);
  assert.deepEqual([2, 1.5, 0.25].map(formatQuantity), ["2", "1,5", "0,25"]);
  assert.equal(formatDate(DATE), "23 Desember 2026");
});

test("a price typed in a field is read like in the chat", () => {
  for (const [text, value] of [["5000", 5_000], ["5.000", 5_000], ["5rb", 5_000], ["goceng", 5_000],
    ["Rp 5.000", 5_000], ["12.500", 12_500], ["0", 0], ["500", 500], ["1,5jt", 1_500_000], [" 7500 ", 7_500]]) {
    assert.deepEqual(readPrice(text), { value, options: [] }, text);
  }
  assert.deepEqual(readPrice("5"), { value: null, options: [5_000] });
  assert.deepEqual(readPrice("12,5"), { value: null, options: [12_500] });
  assert.deepEqual(readPrice("cepek"), { value: null, options: [100_000, 100] });
  for (const text of ["", "abc", "5rb 6rb", "1.50.000"]) assert.deepEqual(readPrice(text), { value: null, options: [] }, text);
});

test("a quantity typed in a field", () => {
  for (const [text, value] of [["2", 2], ["1,5", 1.5], ["0.5", 0.5], ["1/2", 0.5], ["dua", 2]]) {
    assert.equal(readQuantity(text), value, text);
  }
  for (const text of ["", "0", "-1", "abc", "1.000.0"]) assert.equal(readQuantity(text), null, text);
});

test("the text for WhatsApp", () => {
  const order = readChat(createOrder(), "2 risol 5rb\n1 kopi goceng\n3 pcs es teh 4rb\nongkir 10rb\ndiskon 2rb");
  order.deposit = createFee(15_000);
  const receipt = buildReceipt(order, { shop: "Dapur Sari", buyer: "Ibu Rina", date: DATE });
  assert.equal(receiptText(receipt), [
    "*Dapur Sari*", "Nota untuk Ibu Rina", "23 Desember 2026", "",
    "2 x risol @ 5.000 = 10.000", "1 x kopi = 5.000", "3 pcs es teh @ 4.000 = 12.000", "",
    "Belanja: 27.000", "Ongkir: 10.000", "Diskon: -2.000", "*Total: Rp 35.000*", "DP: 15.000", "*Sisa: Rp 20.000*",
  ].join("\n"));
});

test("the short text without shop, buyer or fees", () => {
  assert.equal(receiptText(receiptFor("2 risol 5rb")),
    "*Nota pesanan*\n23 Desember 2026\n\n2 x risol @ 5.000 = 10.000\n\n*Total: Rp 10.000*");
});

test("a missing price is written on the receipt itself", () => {
  const receipt = receiptFor("3 risol\n1 kopi goceng");
  assert.equal(receipt.isComplete, false);
  assert.deepEqual(receipt.lines.map((line) => line.amount), ["belum ada harga", "5.000"]);
  assert.match(receiptText(receipt), /3 x risol = belum ada harga/);
  assert.match(receiptText(receipt), /\*Baru terhitung: Rp 5\.000 \(belum lengkap\)\*/);
  assert.doesNotMatch(receiptText(receipt), /Total/);
});

test("a price that waits for a choice is not on the receipt as a sum", () => {
  const receipt = receiptFor("beras 5kg 70rb\n1 kopi goceng");
  assert.deepEqual(receipt.lines[0], { name: "beras", detail: "5 kg", amount: "harga belum jelas" });
  assert.match(receiptText(receipt), /5 kg beras = harga belum jelas/);
  assert.match(receiptText(receipt), /\*Baru terhitung: Rp 5\.000 \(belum lengkap\)\*/);
});

test("a price for all is written as such", () => {
  const order = readChat(createOrder(), "3 risol = 10rb");
  const receipt = buildReceipt(order, { shop: "", buyer: "", date: DATE });
  assert.deepEqual(receipt.lines[0], { name: "risol", detail: "3 buah, harga semuanya", amount: "10.000" });
  assert.match(receiptText(receipt), /3 x risol = 10\.000/);
});

test("the file name", () => {
  assert.equal(receiptFileName(receiptFor("2 risol 5rb", { buyer: "Ibu Rina / RT 3" })), "nota-ibu-rina-rt-3-2026-12-23.png");
  assert.equal(receiptFileName(receiptFor("2 risol 5rb")), "nota-2026-12-23.png");
});

test("long names wrap, and a word longer than the line is cut", () => {
  const measure = (text) => text.length;
  assert.deepEqual(wrapText(measure, "nasi goreng spesial telur", 12), ["nasi goreng", "spesial", "telur"]);
  assert.deepEqual(wrapText(measure, "aaaaaaaaaaaaaaa bb", 6), ["aaaaaa", "aaaaaa", "aaa bb"]);
  assert.deepEqual(wrapText(measure, "", 6), [""]);
  assert.deepEqual(wrapText(measure, "😀😀😀", 4), ["😀😀", "😀"]);
});
