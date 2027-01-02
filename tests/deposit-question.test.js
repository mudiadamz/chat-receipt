// "dp dulu 20rb boleh?" asks the seller something. Nothing of it is on the buyer's receipt before the seller agrees.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addEntry, describeEntry, openEntry, setPayment } from "../src/order-list.js";
import { acceptDeposit, createOrder, describeProblems, isDepositAsked, readChat, summarize } from "../src/order-state.js";
import { buildReceipt, claimHint, receiptText } from "../src/receipt.js";
import { createSavedOrder } from "../src/saved-order.js";

const NOW = new Date(2026, 11, 23, 15, 0);
const BAYU = "mau 15 risol 3rb, diambil jumat, dp dulu 20rb boleh?";
const ASKED = { text: "Ditanya: DP 20.000 boleh?", canConfirm: true, isQuestion: true };
const read = (text, options) => readChat(createOrder(), text, { now: NOW, ...options });
const receiptOf = (order) => receiptText(buildReceipt(order, { shop: "", buyer: "", date: NOW }));

test("a question about a DP is not on the receipt, and the seller sees it", () => {
  const order = read(BAYU);
  const { deposit, remainder, isComplete, total } = buildReceipt(order, { shop: "", buyer: "", date: NOW });
  assert.deepEqual([deposit, remainder, isComplete, total], [null, null, true, "Rp 45.000"]);
  assert.match(receiptOf(order), /\*Total: Rp 45\.000\*$/);
  assert.deepEqual(claimHint(order), ASKED);
  assert.equal(describeProblems(order), "");
});

test("the many ways to ask", () => {
  const behind = [
    "boleh?", "bisa?", "bisa ga?", "gapapa?", "boleh ga kak", "boleh ga kak?", "boleh gak ya kak", "ga papa?", "gpp kak?", "gak apa-apa?", "bisa nggak ya", "boleh kan?",
  ];
  const asked = [
    ...behind.flatMap((words) => [`dp dulu 20rb ${words}`, `dp 20rb dulu ya, ${words}`, `dp 20rb\n${words}`]),
    "boleh dp 20rb?", "bisa dp 20rb ga kak", "bisa dp dulu 20rb?", "boleh ga kak dp 20rb dulu", "apa boleh dp 20rb dulu?", "kalau dp 20rb boleh?", "uang muka 20rb boleh?",
    "dp 20rb?", "dp 20rb dulu ya kak?", "dp 20rb dulu sisanya pas ambil boleh?", "dp 20rb dulu, sisanya pas ambil boleh?", "DP dulu 20.000 BOLEH?", "dp 20rb boleh? diambil besok ya",
  ];
  for (const text of asked) {
    for (const join of [", ", "\n"]) {
      const order = read(`15 risol 3rb${join}${text}`);
      assert.deepEqual([order.deposit?.value, order.unread, describeProblems(order)], [20_000, [], ""], text);
      assert.doesNotMatch(receiptOf(order), /DP|Sisa/, text);
      assert.deepEqual(claimHint(order), ASKED, text);
    }
  }
});

test("claims and plans stay what they were", () => {
  const before = (text) => `10 risol 6rb, ${text}`;
  for (const [text, hint] of [
    ["sudah dp 50rb ya", "Pembeli bilang sudah DP Rp 50.000. Uangnya sudah masuk?"], ["udah tf dp 50rb", "Pembeli bilang sudah DP Rp 50.000. Uangnya sudah masuk?"],
    ["dp dulu 50rb ya", "DP Rp 50.000 baru disebut di chat. Uangnya sudah masuk?"], ["DP 50rb", "DP Rp 50.000 baru disebut di chat. Uangnya sudah masuk?"],
  ]) {
    const order = read(before(text));
    assert.equal(isDepositAsked(order), false, text);
    assert.match(receiptOf(order), /\*Total: Rp 60\.000\*\nDP \(belum dikonfirmasi\): 50\.000$/, text);
    assert.deepEqual(claimHint(order), { text: hint, canConfirm: true }, text);
  }
  // First a question, then the money was sent: that is a claim.
  assert.match(receiptOf(read("10 risol 6rb\nboleh dp 50rb?\nudah aku transfer ya")), /\nDP \(belum dikonfirmasi\): 50\.000$/);
  assert.match(receiptOf(read("10 risol 6rb\nboleh dp 50rb?\nsudah dp 50rb ya")), /\nDP \(belum dikonfirmasi\): 50\.000$/);
  // All of it was paid: the question is over, and no DP is on the receipt.
  assert.doesNotMatch(receiptOf(read("10 risol 6rb\nboleh dp 50rb?\nudah lunas ya")), /DP/);
});

test("a question about something else does not make the DP a question", () => {
  for (const text of [
    "dp 50rb, diambil jam berapa?", "dp 50rb diambil jam berapa?", "dp dulu 50rb ya, bisa diambil besok?", "dp 50rb bisa diambil besok?", "dp 50rb ya, bisa dikirim ga kak?",
    "bisa diambil besok? dp 50rb ya", "boleh pesan ga kak? dp 50rb ya", "dp 50rb ya. ada promo?", "dp 50rb\nbisa diambil besok?", "dp 50rb ya, diambil besok boleh?",
  ]) {
    const order = read(`10 risol 6rb, ${text}`);
    assert.equal(order.deposit?.value, 50_000, text);
    assert.equal(isDepositAsked(order), false, text);
    assert.match(receiptOf(order), /DP \(belum dikonfirmasi\): 50\.000$/, text);
  }
});

test("one tap accepts it as the DP; the money itself is still asked", () => {
  const order = read(BAYU);
  order.deposit = acceptDeposit(order);
  assert.match(receiptOf(order), /\*Total: Rp 45\.000\*\nDP \(belum dikonfirmasi\): 20\.000$/);
  assert.deepEqual(claimHint(order), { text: "DP Rp 20.000 baru disebut di chat. Uangnya sudah masuk?", canConfirm: true });
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  createSavedOrder(storage, "example").save(order);
  const kept = createSavedOrder(storage, "example").load();
  const [entry] = addEntry([], order, { id: "1", addedAt: 1 });
  for (const again of [readChat(order, `${BAYU} makasih`, { now: NOW }), readChat(kept, kept.text, { now: NOW }), openEntry(entry)]) {
    assert.equal(isDepositAsked(again), false);
    assert.match(receiptOf(again), /DP \(belum dikonfirmasi\): 20\.000$/);
  }
});

test("a question in the list is no money, and the tap on DP there counts it", () => {
  let list = addEntry([], read(BAYU), { id: "1", addedAt: 1 });
  assert.deepEqual([describeEntry(list[0]).moneyIn, describeEntry(list[0]).toCome, describeEntry(list[0]).problem], [0, 45_000, ""]);
  assert.equal(isDepositAsked(openEntry(list[0])), true);
  list = setPayment(list, "1", "deposit");
  assert.equal(describeEntry(list[0]).moneyIn, 20_000);
  assert.match(receiptOf(openEntry(list[0])), /\nDP: 20\.000\n\*Sisa: Rp 25\.000\*$/);
});

test("an unclear amount in a question does not hold up the receipt", () => {
  const order = read("15 risol 3rb, dp 20 boleh?");
  assert.deepEqual([summarize(order).isComplete, describeProblems(order)], [true, ""]);
  assert.doesNotMatch(receiptOf(order), /DP|Sisa/);
  assert.deepEqual(claimHint(order), { text: "Ditanya: DP “20” boleh?", canConfirm: false, isQuestion: true });
});

test("with several people only the lines of the chosen one count", () => {
  const chat = "[23/12 14.05] Bayu: 15 risol 3rb, dp 20rb ya\n[23/12 14.06] Sari: boleh ga kak?";
  assert.equal(isDepositAsked(read(chat, { sender: "Bayu" })), false);
  assert.equal(isDepositAsked(read(chat, { sender: "" })), false); // somebody else's question
  assert.equal(isDepositAsked(read("[23/12 14.05] Bayu: 15 risol 3rb, dp 20rb\n[23/12 14.06] Bayu: boleh ga kak?")), true);
});
