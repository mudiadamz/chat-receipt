// Real orders of real people: never lost without saying so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createListStore } from "../src/list-store.js";
import { addEntry, describeEntry, setPayment } from "../src/order-list.js";
import { createOrder, readChat } from "../src/order-state.js";
import { createSavedOrder } from "../src/saved-order.js";

const KEY = "chat-receipt.list";
function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}
const add = (text, id) => (entries) => addEntry(entries, readChat(createOrder(), text), { id, addedAt: Number(id) });
const items = (store) => store.read().entries.map((entry) => describeEntry(entry).items);

test("the list is still there when the page opens again", () => {
  const storage = fakeStorage();
  assert.equal(createListStore(storage).change(add("beras 5kg 70rb\nkirim jam 10\nongkir 5rb", "1")), true);
  const [entry] = createListStore(storage).read().entries;
  assert.match(describeEntry(entry).problem, /Belum lengkap/);
  assert.equal(entry.order.unread.length, 1);
});

test("two open pages do not take away each other's orders", () => {
  const storage = fakeStorage();
  const [one, two] = [createListStore(storage), createListStore(storage)];
  one.read();
  two.change(add("2 kopi 5rb", "1"));
  one.change(add("2 risol 5rb", "2"));
  assert.deepEqual(items(two), ["2 kopi", "2 risol"]);
});

test("emptying the box does not touch the list", () => {
  const storage = fakeStorage();
  const store = createListStore(storage);
  store.change(add("2 kopi 5rb", "1"));
  const box = createSavedOrder(storage, "example");
  box.save(readChat(createOrder(), "2 risol 5rb"));
  box.save(createOrder());
  assert.deepEqual(items(store), ["2 kopi"]);
});

test("missing or blocked storage says no, and never throws", () => {
  const no = () => { throw new Error("no"); };
  for (const storage of [undefined, null, { getItem: no, setItem: no, removeItem: no }]) {
    const store = createListStore(storage);
    assert.deepEqual([store.read().entries, store.read().damage], [[], 0]);
    assert.equal(store.change(add("2 kopi 5rb", "1")), false);
    assert.equal(store.clear(), false);
    store.forgetDamage();
  }
});

test("full storage says no, and the older orders stay", () => {
  const storage = fakeStorage();
  const store = createListStore(storage);
  store.change(add("2 kopi 5rb", "1"));
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(store.change(add("2 risol 5rb", "2")), false);
  assert.deepEqual(items(store), ["2 kopi"]);
  storage.setItem = () => {}; // says nothing, and keeps nothing
  assert.equal(store.change(add("2 risol 5rb", "2")), false);
});

test("a damaged order is reported and set aside, the others stay", () => {
  const storage = fakeStorage();
  createListStore(storage).change(add("2 kopi 5rb", "1"));
  const kept = JSON.parse(storage.getItem(KEY));
  const [good] = kept;
  const broken = (change) => {
    const copy = structuredClone(good);
    change(copy);
    return copy;
  };
  const damaged = [
    null, 5, {}, broken((entry) => { entry.order.rows[0].price = "5rb"; }), broken((entry) => { entry.order.rows = 5; }),
    broken((entry) => { entry.payment = "x"; }), broken((entry) => { entry.order.deposit = { value: "1" }; }), broken((entry) => { entry.order.pickup = 5; }),
    broken((entry) => { entry.order.unread = [5]; }), broken((entry) => { entry.paidAmount = "1"; }), broken((entry) => { entry.order.pickup = { date: "2026-13-45", time: "", source: null }; }),
  ];
  const raw = JSON.stringify([...damaged, good]);
  storage.setItem(KEY, raw);
  const store = createListStore(storage);
  assert.deepEqual([items(store), store.read().damage, store.read().isAllLost], [["2 kopi"], damaged.length, false]);
  store.change((entries) => setPayment(entries, "1", "paid"));
  assert.equal(store.read().damage, damaged.length); // still said after the next change
  assert.ok([...storage.data.values()].some((value) => value.includes(JSON.stringify(raw)))); // and nothing thrown away
  store.forgetDamage();
  assert.deepEqual([items(store), store.read().damage], [["2 kopi"], 0]);
});

test("a list that cannot be read at all is reported, and not written over", () => {
  for (const raw of ["{", "5", "{}", "\"text\"", ""]) {
    const storage = fakeStorage({ [KEY]: raw });
    const store = createListStore(storage);
    assert.deepEqual([store.read().entries, store.read().damage > 0, store.read().isAllLost], [[], true, true], raw);
    assert.equal(store.change(add("2 kopi 5rb", "1")), true);
    assert.deepEqual([items(store), store.read().damage > 0, store.read().isAllLost], [["2 kopi"], true, true], raw);
  }
  const storage = fakeStorage({ [KEY]: "{" });
  const set = storage.setItem;
  storage.setItem = (key, value) => { if (key !== KEY) throw new Error("full"); set(key, value); };
  assert.equal(createListStore(storage).change(add("2 kopi 5rb", "1")), false);
  assert.equal(storage.getItem(KEY), "{");
});

test("clearing the list removes everything of it, and only that", () => {
  const storage = fakeStorage({ "chat-receipt.shop": "Dapur Sari" });
  const store = createListStore(storage);
  store.change(add("2 kopi 5rb", "1"));
  assert.equal(store.clear(), true);
  assert.deepEqual([...storage.data.keys()], ["chat-receipt.shop"]);
});
