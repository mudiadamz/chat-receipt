import { test } from "node:test";
import assert from "node:assert/strict";
import { createPriceMemory } from "../src/price-memory.js";

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test("a price is found again by name, whatever the case and spaces", () => {
  const storage = fakeStorage();
  createPriceMemory(storage).set({ name: "Risol Mayo", unit: "pcs" }, 4_000);
  const later = createPriceMemory(storage);
  assert.equal(later.get({ name: " risol  mayo", unit: "" }), 4_000);
  assert.equal(later.get({ name: "risol", unit: "" }), null);
});

test("a box has another price than a piece", () => {
  const memory = createPriceMemory(fakeStorage());
  memory.set({ name: "risol", unit: "box" }, 50_000);
  assert.equal(memory.get({ name: "risol", unit: "pcs" }), null);
  assert.equal(memory.get({ name: "risol", unit: "box" }), 50_000);
  assert.deepEqual(memory.list().map((entry) => entry.label), ["risol (box)"]);
});

test("change, forget one, forget all", () => {
  const storage = fakeStorage();
  const memory = createPriceMemory(storage);
  memory.set({ name: "kopi", unit: "" }, 5_000);
  memory.set({ name: "kopi", unit: "" }, 6_000);
  memory.set({ name: "bolu", unit: "" }, 20_000);
  assert.deepEqual(memory.list().map((entry) => [entry.label, entry.price]), [["bolu", 20_000], ["kopi", 6_000]]);
  memory.forget(memory.list()[0].key);
  assert.equal(memory.get({ name: "bolu", unit: "" }), null);
  memory.clear();
  assert.deepEqual(createPriceMemory(storage).list(), []);
});

test("nothing to remember without a name or a whole price", () => {
  const memory = createPriceMemory(fakeStorage());
  memory.set({ name: "  ", unit: "" }, 5_000);
  memory.set({ name: "kopi", unit: "" }, null);
  assert.deepEqual(memory.list(), []);
});

test("names of built-in object keys are just names", () => {
  const memory = createPriceMemory(fakeStorage());
  assert.equal(memory.get({ name: "constructor", unit: "" }), null);
  memory.set({ name: "__proto__", unit: "" }, 5_000);
  assert.equal(memory.get({ name: "__proto__", unit: "" }), 5_000);
});

test("broken or blocked storage does not break the page", () => {
  for (const broken of ["{", "null", "[1,2]", "[[\"a\"]]", "{\"a\":1}"]) {
    assert.deepEqual(createPriceMemory(fakeStorage({ "chat-receipt.prices": broken })).list(), [], broken);
  }
  const blocked = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } };
  const memory = createPriceMemory(blocked);
  memory.set({ name: "kopi", unit: "" }, 5_000);
  assert.equal(memory.get({ name: "kopi", unit: "" }), 5_000);
});
