// The list of orders: who ordered what, who has paid, and what has to be made.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addEntry, cancelEntry, describeEntry, findSame, itemsToPrepare, openEntry, removeEntry, setDeposit, setPayment, sumUp, updateEntry,
} from "../src/order-list.js";
import { createFee, createOrder, readChat } from "../src/order-state.js";
import { listText } from "../src/list-text.js";

const NOW = new Date(2026, 11, 23, 15, 0);
const read = (text, buyer = "") => Object.assign(readChat(createOrder(), text, { now: NOW }), buyer && { buyer, isBuyerTyped: true });
let counter = 0;
const add = (entries, order, options) => addEntry(entries, order, { id: `id-${++counter}`, addedAt: counter, ...options });
const listOf = (...orders) => orders.reduce((entries, order) => add(entries, order), []);
const facts = (entries, i = 0) => describeEntry(entries[i]);

test("an order goes in with its buyer, items, total and pickup time", () => {
  const { buyer, items, total, problem, payment, moneyIn, toCome, pickup } = facts(listOf(read("2 risol 5rb\n1 kopi 5rb\nongkir 10rb\ndiambil besok jam 9", "Rina")));
  assert.deepEqual([buyer, items, total, problem, payment, moneyIn, toCome], ["Rina", "2 risol, 1 kopi", 25_000, "", "none", 0, 25_000]);
  assert.deepEqual([pickup.date, pickup.time], ["2026-12-24", "jam 9"]);
});

test("a buyer without a name is never given one", () => {
  assert.equal(facts(listOf(read("2 risol 5rb"))).buyer, "");
});

test("a DP in the chat is money that is in, but not when it is only asked or promised", () => {
  for (const text of ["DP 20rb", "udah dp 20rb ya kak", "sudah DP dulu 20rb"]) {
    const { payment, moneyIn, toCome } = facts(listOf(read(`10 risol 5rb\n${text}`)));
    assert.deepEqual([payment, moneyIn, toCome], ["deposit", 20_000, 30_000], text);
  }
  for (const text of ["bisa dp 20rb?", "DP dulu 20rb ya", "nanti dp 20rb"]) {
    const order = read(`10 risol 5rb\n${text}`);
    if (!order.deposit) continue; // not read as a DP at all, so nothing to count
    const { payment, moneyIn, toCome, paymentNote } = facts(listOf(order));
    assert.deepEqual([payment, moneyIn, toCome], ["none", 0, 50_000], text);
    assert.match(paymentNote, /DP 20\.000 .*belum ditandai masuk/);
  }
});

test("one tap changes what is paid", () => {
  let list = listOf(read("10 risol 5rb", "Sari"));
  const { id } = list[0];
  list = setPayment(list, id, "paid");
  assert.deepEqual([facts(list).payment, facts(list).moneyIn, facts(list).toCome], ["paid", 50_000, 0]);
  list = setPayment(list, id, "deposit");
  assert.match(facts(list).problem, /DP/); // how much? nobody said
  assert.deepEqual([facts(list).moneyIn, facts(list).toCome], [0, 50_000]);
  list = setDeposit(list, id, createFee(15_000));
  assert.deepEqual([facts(list).problem, facts(list).moneyIn, facts(list).toCome], ["", 15_000, 35_000]);
  list = setPayment(list, id, "none");
  assert.deepEqual([facts(list).moneyIn, facts(list).toCome], [0, 50_000]);
});

test("a change never touches the list it was made from", () => {
  const list = listOf(read("10 risol 5rb\nDP 20rb"));
  const before = JSON.stringify(list);
  setPayment(list, list[0].id, "paid");
  setDeposit(list, list[0].id, createFee(5_000));
  cancelEntry(list, list[0].id, true);
  updateEntry(list, list[0].id, read("3 kopi 5rb"));
  openEntry(list[0]).rows[0].price = 1;
  assert.equal(JSON.stringify(list), before);
});

test("paid, and then the order is corrected: only the money that came in counts as in", () => {
  let list = listOf(read("10 risol 5rb"));
  const { id } = list[0];
  list = setPayment(list, id, "paid");
  const order = openEntry(list[0]);
  order.rows[0].qty = 12;
  list = updateEntry(list, id, order);
  assert.deepEqual([facts(list).moneyIn, facts(list).toCome], [50_000, 10_000]);
  assert.match(facts(list).problem, /kurang 10\.000/);
  assert.equal(facts(setPayment(list, id, "paid")).problem, "");
  order.rows[0].qty = 8;
  assert.match(facts(updateEntry(list, id, order)).problem, /lebih 10\.000/);
});

test("an open price question or an unread line keeps the order open", () => {
  const open = facts(listOf(read("beras 5kg 70rb")));
  assert.match(open.problem, /Belum lengkap/);
  assert.match(facts(listOf(read("2 risol 5rb\nrisol mayo"))).problem, /1 tulisan belum kebaca/);
  assert.equal(facts(listOf(read("2 risol 5rb\ndiambil besok jam 9"))).problem, "");
  assert.equal(sumUp(listOf(read("beras 5kg 70rb"), read("2 risol 5rb"))).open, 1);
});

test("cancelled stays visible, out of all totals, and can be undone", () => {
  let list = listOf(read("10 risol 5rb\nDP 20rb"), read("2 kopi 5rb"));
  list = cancelEntry(list, list[0].id, true);
  assert.equal(list.length, 2);
  assert.deepEqual(sumUp(list), { count: 1, cancelled: 1, moneyIn: 0, toCome: 10_000, open: 0 });
  assert.deepEqual(itemsToPrepare(list).map(({ text }) => text), ["2 kopi"]);
  list = cancelEntry(list, list[0].id, false);
  assert.deepEqual(sumUp(list), { count: 2, cancelled: 0, moneyIn: 20_000, toCome: 40_000, open: 0 });
});

test("removed, and put back where it was", () => {
  const list = listOf(read("10 risol 5rb"), read("2 kopi 5rb"));
  const without = removeEntry(list, list[0].id);
  assert.equal(without.length, 1);
  assert.deepEqual(addEntry(without, null, { entry: list[0] }), list);
});

test("first what is picked up first, without a day at the end", () => {
  const list = listOf(read("1 teh 3rb"), read("2 kopi 5rb\ndiambil lusa"), read("2 risol 5rb\ndiambil besok"));
  assert.deepEqual(list.map((entry) => describeEntry(entry).items), ["2 risol", "2 kopi", "1 teh"]);
});

test("the same item over all orders is added up, and only when it is clearly the same", () => {
  const list = listOf(
    read("10 risol 5rb\n5 lemper 4rb\n1/2 kg ayam 40rb"), read("2 pcs Risol 5rb\n3 risol mayo 6rb\n1,5 kilo ayam @40rb"),
    read("1 box risol 50rb\n2 dus risol 50rb\n1 es  teh 3rb\n1 esteh 3rb"),
  );
  assert.deepEqual(itemsToPrepare(list).map(({ text }) => text).sort(),
    ["1 box risol", "1 es teh", "1 esteh", "12 risol", "2 dus risol", "2 kg ayam", "3 risol mayo", "5 lemper"]);
});

test("an item without a number is not counted as something else", () => {
  const order = read("10 risol 5rb");
  order.rows[0].qty = null;
  assert.deepEqual(itemsToPrepare(listOf(order, read("2 risol 5rb"))).map(({ text }) => text), ["2 risol", "risol, jumlahnya belum ada"]);
});

test("the same chat is already there, other people in one group chat are not", () => {
  const list = listOf(read("2 risol 5rb\nmakasih", "Rina"));
  assert.equal(findSame(list, read("2 risol 5rb \n\nmakasih"))?.id, list[0].id);
  assert.equal(findSame(list, read("3 risol 5rb\nmakasih")), null);
  assert.equal(findSame(cancelEntry(list, list[0].id, true), read("2 risol 5rb\nmakasih"))?.id, list[0].id);
  const chat = "[23/12 14.05] Rina: 2 risol 5rb\n[23/12 14.06] Sari: 3 kopi 5rb";
  const person = (sender) => readChat(createOrder(), chat, { sender, now: NOW });
  assert.equal(findSame(listOf(person("Rina")), person("Sari")), null);
  assert.ok(findSame(listOf(person("Rina")), person("Rina")));
  assert.ok(findSame(listOf(person("Rina")), person("")));
  const typed = () => Object.assign(createOrder(), { buyer: "Rina", rows: read("2 risol 5rb").rows });
  assert.ok(findSame(listOf(typed()), typed()));
  // The order that is being corrected is not a second one.
  assert.equal(findSame(list, Object.assign(openEntry(list[0]), { text: list[0].order.text })), null);
});

test("an order opened again is the same order, and knows where it belongs", () => {
  const list = listOf(read("beras 5kg 70rb\nkirim jam 10\nDP 20rb", "Rina"));
  const order = openEntry(list[0]);
  assert.equal(order.listId, list[0].id);
  assert.deepEqual([order.buyer, order.rows.length, order.unread.length, order.deposit.value], ["Rina", 1, 1, 20_000]);
  assert.ok(order.ignored instanceof Set);
  assert.equal(readChat(order, `${order.text}\n1 teh 3rb`).listId, list[0].id);
  assert.equal(readChat(order, "halo, pesan 1 bolu pandan 40rb").listId, null);
});

test("the text has the same facts as the screen", () => {
  let list = listOf(read("10 risol 5rb\nDP 20rb\ndiambil besok jam 9", "Rina"), read("2 risol 5rb\n5 lemper 4rb", "Sari"),
    read("beras 5kg 70rb", "Dewi"), read("3 kopi 5rb", "Tuti"), read("1 teh 3rb"));
  const idOf = (name) => list.find((entry) => entry.order.buyer === name).id;
  list = cancelEntry(setPayment(list, idOf("Sari"), "paid"), idOf("Tuti"), true);
  assert.equal(listText(list, NOW), [
    "*Daftar pesanan*", "23 Desember 2026", "4 pesanan, 1 batal", "Sudah masuk: Rp 50.000", "Belum masuk: Rp 33.000",
    "1 pesanan belum beres, jadi angkanya masih bisa berubah.", "",
    "1. *Rina*: Rp 50.000", "10 risol", "Diambil: Kamis 24 Des 2026, jam 9", "DP 20.000, sisa 30.000", "",
    "2. *Sari*: Rp 30.000", "2 risol, 5 lemper", "Lunas", "",
    "3. *Dewi*: baru terhitung Rp 0", "5 kg beras", "Belum bayar", "Belum lengkap: harga beras belum dipilih, per kg atau untuk semua.", "",
    "4. *Tuti*: BATAL", "3 kopi", "",
    "5. *Tanpa nama*: Rp 3.000", "1 teh", "Belum bayar", "",
    "*Yang harus disiapkan*", "5 kg beras", "5 lemper", "12 risol", "1 teh",
  ].join("\n"));
});

test("an example says that it is one", () => {
  const list = add([], read("2 risol 5rb", "Rina"), { isExample: true });
  assert.equal(facts(list).isExample, true);
  assert.match(listText(list, NOW), /\*Rina\* \(contoh\)/);
});
