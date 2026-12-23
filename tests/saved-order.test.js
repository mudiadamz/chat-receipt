// The chat and the choices made are still there when the phone closed the page in the background.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addRow, createFee, createOrder, readChat, rowAmount, summarize } from "../src/order-state.js";
import { createSavedOrder } from "../src/saved-order.js";

const KEY = "chat-receipt.order";
const EXAMPLE = "Halo kak, mau pesan\n2 risol 5rb\n1 kopi goceng\n3 es teh 4rb\nongkir 10rb\nmakasih ya";

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const read = (text, options) => readChat(createOrder(), text, options);

// What the page does: save after every change, and later load and read the chat again.
function reopen(order, storage = fakeStorage()) {
  createSavedOrder(storage, EXAMPLE).save(order);
  const kept = createSavedOrder(storage, EXAMPLE).load();
  return kept && readChat(kept, kept.text);
}

test("the text comes back, and is read again", () => {
  const order = reopen(read("2 risol 5rb\nkirim jam 10\nongkir 10rb\ntotal 20rb"));
  assert.equal(order.text, "2 risol 5rb\nkirim jam 10\nongkir 10rb\ntotal 20rb");
  assert.deepEqual([order.rows.length, order.unread.length, order.statedTotals, summarize(order).total], [1, 1, [20_000], 20_000]);
});

test("the choices come back: per kilo or for all, prices, names, own rows, ignored lines", () => {
  const before = read("beras 5kg 70rb\n3 kopi\n1 teh 3rb\n2 risol 5rb\nkirim jam 10");
  before.rows[0].basis = "total";
  Object.assign(before.rows[1], { price: 4_000, name: "kopi susu" });
  before.ignored.add(before.rows[2].key).add(before.unread[0].key);
  before.rows[3].qty = 4;
  addRow(before, { name: "kantong", price: 500 });
  const order = reopen(before);
  assert.deepEqual(order.rows.map((row) => [row.name, row.qty, rowAmount(row)]),
    [["beras", 5, 70_000], ["kopi susu", 3, 12_000], ["risol", 4, 20_000], ["kantong", 1, 500]]);
  assert.deepEqual(order.unread, []);
});

test("a question that was not answered yet is still asked", () => {
  const order = reopen(read("1/2 kg ayam 40rb\n2 kue cepek"));
  assert.deepEqual([order.rows[0].basis, rowAmount(order.rows[0])], [null, null]);
  assert.deepEqual(order.rows[1].question, { text: "cepek", options: [100_000, 100] });
});

test("fees, the buyer and the chosen sender come back", () => {
  const chat = "[23/12 14.05] Rina: 2 risol 5rb\n[23/12 14.06] Sari: 3 kopi 5rb\nongkir 10rb";
  const before = read(chat, { sender: "Rina" });
  Object.assign(before, { shipping: createFee(8_000), discount: { ...createFee(null), percent: 10 }, buyer: "Bu Rina", isBuyerTyped: true });
  const order = reopen(before);
  assert.deepEqual([order.sender, order.rows.length, order.buyer, order.isBuyerTyped], ["Rina", 1, "Bu Rina", true]);
  assert.deepEqual([order.shipping.value, order.discount.percent], [8_000, 10]);
  assert.equal(reopen(read(chat)).sender, null);
  assert.equal(reopen(read(chat, { sender: "" })).sender, "");
});

test("emptying the box removes everything that was kept", () => {
  const storage = fakeStorage();
  const saved = createSavedOrder(storage, EXAMPLE);
  saved.save(read("2 risol 5rb"));
  assert.equal(storage.data.size, 1);
  saved.save(createOrder());
  assert.equal(storage.data.size, 0);
  assert.equal(saved.load(), null);
});

test("the next buyer takes the place of the last one", () => {
  const order = readChat(read("[23/12 14.05] Rina: 2 risol 5rb"), "halo, pesan 1 bolu pandan 40rb");
  const storage = fakeStorage();
  reopen(order, storage);
  assert.doesNotMatch(storage.getItem(KEY), /Rina|risol/);
});

test("the example is not kept, not even with a small change in it", () => {
  const storage = fakeStorage();
  const saved = createSavedOrder(storage, EXAMPLE);
  let order = read(EXAMPLE);
  order.rows[0].price = 6_000;
  saved.save(order);
  order = readChat(order, `${EXAMPLE}\n1 teh 3rb`);
  saved.save(order);
  assert.equal(storage.data.size, 0);
  // Written over with an order of their own, it is theirs.
  order = readChat(order, "Halo kak, mau pesan\n10 lemper 4rb\n5 pastel 6rb\nmakasih ya");
  saved.save(order);
  assert.equal(storage.data.size, 1);
});

test("an order that only looks a bit like the example is kept", () => {
  const storage = fakeStorage();
  createSavedOrder(storage, EXAMPLE).save(read("Halo kak, mau pesan\n2 risol 5rb\n1 kopi goceng\nmakasih ya"));
  assert.equal(storage.data.size, 1);
});

test("missing, blocked, full or broken storage never stops the page", () => {
  const order = read("2 risol 5rb");
  const no = () => { throw new Error("no"); };
  for (const storage of [undefined, null, { getItem: no, setItem: no, removeItem: no }]) {
    const saved = createSavedOrder(storage, EXAMPLE);
    saved.save(order);
    saved.save(createOrder());
    assert.equal(saved.load(), null);
  }
  for (const broken of ["", "{", "null", "[]", "5", "\"text\"", "{}", "{\"text\":5}", "{\"text\":\"\"}"]) {
    assert.equal(createSavedOrder(fakeStorage({ [KEY]: broken }), EXAMPLE).load(), null, broken);
  }
});

test("when the storage is full, an older order does not come back instead", () => {
  const storage = fakeStorage();
  const saved = createSavedOrder(storage, EXAMPLE);
  saved.save(read("2 risol 5rb"));
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  saved.save(read("3 kopi 5rb"));
  assert.equal(saved.load(), null);
});

test("damaged parts are left out, the text stays", () => {
  const row = { key: "manual|1", name: "kantong", unit: "", qty: 1, price: 500, basis: "each", basisIsClear: true, question: null, source: null,
    fromMemory: false, isManual: true };
  const damaged = [
    null, 5, "row", { ...row, name: 5 }, { ...row, qty: "1" }, { ...row, price: "500" }, { ...row, price: -1 }, { ...row, price: 1.5 },
    { ...row, basis: "x" }, { ...row, question: "?" }, { ...row, question: { text: "5", options: ["5"] } }, { ...row, key: undefined },
  ];
  const kept = { text: "2 risol 5rb", sender: 5, rows: [...damaged, row], ignored: "no", shipping: { value: "10" }, discount: 5, buyer: 5 };
  const base = createSavedOrder(fakeStorage({ [KEY]: JSON.stringify(kept) }), EXAMPLE).load();
  const order = readChat(base, base.text);
  assert.deepEqual(order.rows.map((other) => other.name), ["risol", "kantong"]);
  assert.deepEqual([order.sender, order.shipping, order.discount, order.buyer, summarize(order).total], [null, null, null, "", 10_500]);
  const noRows = createSavedOrder(fakeStorage({ [KEY]: "{\"text\":\"2 risol 5rb\",\"rows\":{},\"ignored\":[5]}" }), EXAMPLE).load();
  assert.equal(readChat(noRows, noRows.text).rows.length, 1);
});
