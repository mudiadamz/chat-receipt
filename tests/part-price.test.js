// "buket mawar 20 tangkai 350rb": 350.000 for the bouquet, or for every stem? The seller is asked, and only then.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shortPrice } from "../src/format.js";
import { listText } from "../src/list-text.js";
import { addEntry, describeEntry, openEntry } from "../src/order-list.js";
import { createOrder, describeProblems, needsChoice, readChat, rowAmount, summarize } from "../src/order-state.js";
import { buildReceipt, receiptText } from "../src/receipt.js";
import { createSavedOrder } from "../src/saved-order.js";

const NOW = new Date(2026, 11, 23, 15, 0);
const ROSES = "buket mawar 20 tangkai 350rb";
const read = (text) => readChat(createOrder(), text, { now: NOW });
const receipt = (order) => buildReceipt(order, { shop: "", buyer: "", date: NOW });
const rowOf = (text) => {
  const { rows, unread } = read(text);
  assert.deepEqual([rows.length, unread.length], [1, 0], text);
  return rows[0];
};

test("the price behind a number of parts is asked: for all of it, or for one", () => {
  for (const [text, qty, unit, name, price] of [
    [ROSES, 20, "tangkai", "buket mawar", 350_000], ["kak mau buket mawar 20 tangkai 350rb ya", 20, "tangkai", "buket mawar", 350_000],
    ["buket mawar 20 tangkai, 350rb", 20, "tangkai", "buket mawar", 350_000], ["buket mawar\n20 tangkai 350rb", 20, "tangkai", "buket mawar", 350_000],
    ["buket mawar 20 tangkai 350.000", 20, "tangkai", "buket mawar", 350_000], ["mawar 12 kuntum 150rb", 12, "kuntum", "mawar", 150_000],
    ["undangan 100 lembar 250rb", 100, "lembar", "undangan", 250_000], ["stiker 50 lbr 40rb", 50, "lbr", "stiker", 40_000],
    ["brownies 12 potong 85rb", 12, "potong", "brownies", 85_000], ["bambu 10 batang 90rb", 10, "batang", "bambu", 90_000],
    ["kain 5 helai 75rb", 5, "helai", "kain", 75_000], ["sate ayam 10 tusuk 25rb", 10, "tusuk", "sate ayam", 25_000],
    ["telur 10 butir 25rb", 10, "butir", "telur", 25_000], ["pizza 8 slice 90rb", 8, "slice", "pizza", 90_000],
  ]) {
    const row = rowOf(text);
    assert.deepEqual([row.qty, row.unit, row.name, row.price, row.basis, needsChoice(row), rowAmount(row)], [qty, unit, name, price, null, true, null], text);
  }
});

test("everyday orders are read as before, without a question", () => {
  for (const [text, amount] of [
    ["20 risol 3rb", 60_000], ["10 lemper 4rb", 40_000], ["3 kotak nasi 25rb", 75_000], ["brownies 2 loyang 85rb", 170_000], ["2 kg telur @30rb", 60_000],
    ["nasi 3 kotak 25rb", 75_000], ["hampers 2 250rb", 500_000], ["kemeja 2 pcs 150rb", 300_000], ["ayam 2 ekor 45rb", 90_000],
    // Parts that cost little are paid by the piece.
    ["mawar 10 tangkai 5rb", 50_000], ["ayam bakar 5 potong 12rb", 60_000], ["kelapa muda 3 butir 12rb", 36_000], ["sate 10 tusuk 3rb", 30_000], ["undangan 100 lembar 2rb", 200_000],
    // The quantity in front: these are counted.
    ["2 potong kue 20rb", 40_000], ["3 lembar kain 75rb", 225_000],
    // One part, and a number of parts that belongs to the name.
    ["mawar 1 tangkai 25rb", 25_000], ["buket mawar isi 20 tangkai 350rb", 350_000],
  ]) {
    const row = rowOf(text);
    assert.deepEqual([needsChoice(row), rowAmount(row)], [false, amount], text);
  }
  // Kilos were asked before, and still are.
  assert.equal(needsChoice(rowOf("2 kg telur 30rb")), true);
});

test("words that say it decide by themselves", () => {
  for (const words of ["@350rb", "@ 350rb", "x 350rb", "350rb per tangkai", "350rb/tangkai", "350rb pertangkai", "satuan 350rb", "350rb satuan"]) {
    const row = rowOf(`buket mawar 20 tangkai ${words}`);
    assert.deepEqual([row.basis, row.basisIsClear, rowAmount(row)], ["each", true, 7_000_000], words);
  }
  for (const words of ["total 350rb", "350rb total", "350rb semua", "semuanya 350rb", "jadi 350rb", "= 350rb"]) {
    const row = rowOf(`buket mawar 20 tangkai ${words}`);
    assert.deepEqual([row.basis, row.basisIsClear, rowAmount(row)], ["total", true, 350_000], words);
  }
  assert.equal(rowAmount(rowOf("mawar 20 kuntum 15rb/kuntum")), 300_000);
});

test("until it is answered nothing shows seven million", () => {
  const order = read(`${ROSES}\n2 risol 5rb`);
  assert.deepEqual([summarize(order).isComplete, summarize(order).total], [false, 10_000]);
  assert.equal(describeProblems(order), "Belum lengkap: harga buket mawar belum dipilih, per tangkai atau untuk semua.");
  assert.deepEqual(receipt(order).lines[0], { name: "buket mawar", detail: "20 tangkai", amount: "harga belum jelas" });
  const list = addEntry([], order, { id: "1", addedAt: 1 });
  for (const text of [receiptText(receipt(order)), listText(list, NOW)]) assert.doesNotMatch(text, /7\.0[01]0\.000|350\.000/);
  assert.match(receiptText(receipt(order)), /\*Baru terhitung: Rp 10\.000 \(belum lengkap\)\*/);
});

test("the choice sticks: more chat, a reload, the list, the receipt", () => {
  for (const [basis, total, line, detail] of [
    ["total", 350_000, "20 tangkai buket mawar = 350.000", "20 tangkai, harga semuanya"],
    ["each", 7_000_000, "20 tangkai buket mawar @ 350.000 = 7.000.000", "20 tangkai x 350.000"],
  ]) {
    const order = read(ROSES);
    order.rows[0].basis = basis;
    const data = new Map();
    const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
    createSavedOrder(storage, "example").save(order);
    const kept = createSavedOrder(storage, "example").load();
    const [entry] = addEntry([], order, { id: "1", addedAt: 1 });
    assert.deepEqual([describeEntry(entry).total, describeEntry(entry).problem], [total, ""]);
    for (const again of [order, readChat(order, `${ROSES}\nmakasih ya`, { now: NOW }), readChat(kept, kept.text, { now: NOW }), openEntry(entry)]) {
      assert.deepEqual([summarize(again).total, describeProblems(again)], [total, ""]);
      assert.ok(receiptText(receipt(again)).includes(`\n${line}\n`));
      assert.deepEqual(receipt(again).lines, [{ name: "buket mawar", detail, amount: line.split("= ")[1] }]);
    }
  }
});

test("the price in the question is short, as in a chat", () => {
  assert.deepEqual([350_000, 1_500_000, 12_500, 15_000].map(shortPrice), ["350rb", "1.500.000", "12.500", "15rb"]);
});
