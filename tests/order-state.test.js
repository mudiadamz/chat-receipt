// What the page keeps while the seller types, edits and fills in prices.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addRow, createOrder, describeProblems, readChat, rowAmount, summarize } from "../src/order-state.js";
import { createPriceMemory } from "../src/price-memory.js";

const EXAMPLE = "Halo kak, mau pesan\n2 risol 5rb\n1 kopi goceng\n3 es teh 4rb\nongkir 10rb\nmakasih ya";
const read = (text, options) => readChat(createOrder(), text, options);

test("the example adds up to 37.000", () => {
  const order = read(EXAMPLE);
  assert.deepEqual(order.rows.map(rowAmount), [10_000, 5_000, 12_000]);
  const summary = summarize(order);
  assert.deepEqual([summary.goods, summary.shipping, summary.total, summary.isComplete],
    [27_000, 10_000, 37_000, true]);
  assert.equal(describeProblems(order), "");
});

test("each, or for all", () => {
  const order = read("2 risol 5rb");
  assert.equal(summarize(order).total, 10_000);
  order.rows[0].basis = "total";
  assert.equal(summarize(order).total, 5_000);
});

test("beras 5kg 70rb counts only after a choice: per kilo or for all", () => {
  const order = read("beras 5kg 70rb\n1 kopi goceng");
  const [rice] = order.rows;
  assert.equal(rowAmount(rice), null);
  assert.deepEqual([summarize(order).isComplete, summarize(order).total], [false, 5_000]);
  assert.equal(describeProblems(order), "Belum lengkap: harga beras belum dipilih, per kg atau untuk semua.");
  rice.basis = "total";
  assert.deepEqual([summarize(order).isComplete, summarize(order).total, describeProblems(order)], [true, 75_000, ""]);
  rice.basis = "each";
  assert.deepEqual([summarize(order).isComplete, summarize(order).total, describeProblems(order)], [true, 355_000, ""]);
});

test("half a kilo and metres count only after the same choice", () => {
  const order = read("1/2 kg ayam 40rb\nkain 3 meter 60rb");
  const [chicken, cloth] = order.rows;
  assert.deepEqual([rowAmount(chicken), rowAmount(cloth), summarize(order).total], [null, null, 0]);
  cloth.basis = "total";
  assert.equal(describeProblems(order), "Belum lengkap: harga ayam belum dipilih, per kg atau untuk semua.");
  chicken.basis = "each";
  assert.deepEqual([summarize(order).total, describeProblems(order)], [80_000, ""]);
  chicken.basis = "total";
  cloth.basis = null;
  assert.equal(describeProblems(order), "Belum lengkap: harga kain belum dipilih, per meter atau untuk semua.");
  cloth.basis = "each";
  assert.deepEqual([summarize(order).total, describeProblems(order)], [220_000, ""]);
});

test("a choice between per kilo and for all is not needed for one kilo", () => {
  const order = read("beras 5kg 70rb");
  order.rows[0].qty = 1;
  assert.deepEqual([summarize(order).isComplete, summarize(order).total], [true, 70_000]);
});

test("several prices to choose are named together", () => {
  assert.equal(describeProblems(read("beras 5kg 70rb\ntelur 2kg 28rb")), "Belum lengkap: 2 barang belum jelas harganya.");
  assert.equal(describeProblems(read("beras 5kg 70rb\n3 risol")), "Belum lengkap: 2 barang belum jelas harganya.");
});

test("discount, percent discount, down payment and what remains", () => {
  const order = read("2 risol 5rb\nongkir 10rb\ndiskon 2rb\nDP 5rb");
  const summary = summarize(order);
  assert.deepEqual([summary.total, summary.deposit, summary.remainder], [18_000, 5_000, 13_000]);
  const percent = summarize(read("2 risol 5rb\nongkir 10rb\ndiskon 10%"));
  assert.deepEqual([percent.discount, percent.total, percent.remainder], [1_000, 19_000, null]);
});

test("half a kilo is rounded to whole Rupiah", () => {
  assert.equal(summarize(read("0,25 kg cabe @45.555")).total, 11_389);
});

test("a missing price makes the total incomplete and says so", () => {
  const one = read("3 risol\n1 kopi goceng");
  assert.deepEqual([summarize(one).isComplete, summarize(one).total], [false, 5_000]);
  assert.equal(describeProblems(one), "Belum lengkap: risol belum ada harganya.");
  assert.equal(describeProblems(read("3 risol\n2 kopi")), "Belum lengkap: 2 barang belum ada harganya.");
  assert.equal(describeProblems(read("2 risol 5rb + ongkir")), "Belum lengkap: ongkir belum ada harganya.");
});

test("an unread line is named next to the buttons until it is dealt with", () => {
  const order = read("2 risol 5rb\nkirim jam 10");
  assert.equal(describeProblems(order), "Cek dulu: 1 tulisan belum kebaca.");
  assert.equal(describeProblems(read("3 risol\nkirim jam 10")),
    "Belum lengkap: risol belum ada harganya, dan 1 tulisan belum kebaca.");
  order.ignored.add(order.unread[0].key);
  const again = readChat(order, "2 risol 5rb\nkirim jam 10");
  assert.deepEqual([again.unread, describeProblems(again)], [[], ""]);
});

test("other things worth a second look", () => {
  assert.equal(describeProblems(createOrder()), "Belum ada barangnya.");
  assert.equal(describeProblems(read("2 risol 5rb\nrisol 2 5rb")),
    "Cek dulu: risol tertulis 2 kali, jangan sampai dobel.");
  assert.equal(describeProblems(read("2 risol 5rb\ntotal 12rb")),
    "Cek dulu: di chat tertulis total 12.000, hitungan di sini 10.000.");
  assert.equal(describeProblems(read("2 risol 5rb\ntotal 10rb")), "");
  assert.equal(describeProblems(read("1 risol 5rb\ndiskon 7rb")),
    "Cek dulu: diskonnya lebih besar dari belanjanya.");
  assert.equal(describeProblems(read("1 risol 5rb\nDP 7rb")), "Cek dulu: DP-nya lebih besar dari totalnya.");
  const two = "[23/12 14.05] Rina: 2 risol 5rb\n[23/12 14.06] Sari: siap kak";
  assert.equal(describeProblems(read(two)), "Cek dulu: chat ini dari 2 orang, pilih pesanan siapa yang dihitung.");
  assert.equal(describeProblems(read(two, { sender: "Rina" })), "");
  assert.equal(describeProblems(read(two, { sender: "" })), "");
});

test("typing more keeps what was edited by hand", () => {
  let order = read("2 risol 5rb\n3 kopi");
  order.rows[1].price = 4_000;
  order.rows[0].basis = "total";
  addRow(order, { name: "kantong", qty: 1, price: 500 });
  order = readChat(order, "2 risol 5rb\n3 kopi\n1 teh 3rb");
  assert.deepEqual(order.rows.map((row) => [row.name, rowAmount(row)]),
    [["risol", 5_000], ["kopi", 12_000], ["teh", 3_000], ["kantong", 500]]);
});

test("a deleted row stays deleted while typing", () => {
  let order = read("2 risol 5rb\n3 kopi 4rb");
  order.ignored.add(order.rows[0].key);
  order = readChat(order, "2 risol 5rb\n3 kopi 4rb\n1 teh 3rb");
  assert.deepEqual(order.rows.map((row) => row.name), ["kopi", "teh"]);
});

test("two identical lines are two rows", () => {
  let order = read("1 risol 5rb\n1 risol 5rb");
  order.rows[1].price = 6_000;
  order = readChat(order, "1 risol 5rb\n1 risol 5rb\n");
  assert.deepEqual(order.rows.map((row) => row.price), [5_000, 6_000]);
});

test("pasting another order starts clean: no row, name or fee of the last buyer", () => {
  let order = read("[23/12 14.05] Rina: 2 risol 5rb\nongkir 10rb");
  assert.equal(order.buyer, "Rina");
  addRow(order, { name: "kantong", qty: 1, price: 500 });
  order.deposit = { value: 5_000, percent: null, question: null, source: null };
  order = readChat(order, "halo, pesan 1 bolu pandan 40rb");
  assert.deepEqual(order.rows.map((row) => row.name), ["bolu pandan"]);
  assert.deepEqual([order.buyer, order.deposit, summarize(order).total], ["", null, 40_000]);
});

test("emptying the box empties the receipt", () => {
  const order = readChat(read("2 risol 5rb\nongkir 5rb"), "");
  assert.deepEqual([order.rows, order.shipping], [[], null]);
});

test("a fee typed by hand survives more typing, a phone number is no buyer name", () => {
  let order = read("[23/12 14.05] +62 812-0000-0000: 2 risol 5rb");
  assert.equal(order.buyer, "");
  order.shipping = { value: 8_000, percent: null, question: null, source: null };
  order = readChat(order, `${order.text}\n1 kopi 5rb`);
  assert.equal(order.shipping.value, 8_000);
});

test("remembered prices fill in items without a price, and say so", () => {
  const memory = createPriceMemory();
  memory.set({ name: "Risol  Mayo", unit: "" }, 4_000);
  const order = read("3 risol mayo\n2 kopi\nrisol mayo 2 5rb", { memory });
  assert.deepEqual(order.rows.map((row) => [row.price, row.fromMemory]),
    [[4_000, true], [null, false], [5_000, false]]);
  assert.equal(order.rows[0].basisIsClear, true);
});

test("a remembered price does not answer an unclear price", () => {
  const memory = createPriceMemory();
  memory.set({ name: "kue", unit: "" }, 4_000);
  assert.equal(read("2 kue cepek", { memory }).rows[0].price, null);
});
