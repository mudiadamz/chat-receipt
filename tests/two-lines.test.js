// A name alone on one line, its quantity and price on the next.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOrder, readChat, summarize } from "../src/order-state.js";
import { parseOrder } from "../src/parse-order.js";

const items = (text, options) => parseOrder(text, options).items.map((item) => [item.qty, item.name, item.price]);
const unread = (text, options) => parseOrder(text, options).unread.map((entry) => entry.text);

test("a name and the line below it are one item", () => {
  for (const amounts of ["2 x 5.000", "2x5.000", "2 x 5rb", "2 pcs @5000", "2pcs @ 5.000", "5.000 x 2", "Rp 5.000 x 2", "@5rb x 2", "x2 @5.000",
    "2 x Rp5.000,-", "2 x 5.000 = 10.000", "2 x 5.000 10.000", "2 pcs x 5.000", "(2 x 5.000)", "- 2 x 5.000", "2 x goceng", "dua x 5rb",
    "2 x 5.000 ya kak"]) {
    const order = parseOrder(`Risol mayo\n${amounts}`);
    assert.deepEqual(order.items.map((item) => [item.qty, item.name, item.price, item.basis, item.basisIsClear]),
      [[2, "Risol mayo", 5_000, "each", true]], amounts);
    assert.deepEqual([order.unread, order.statedTotals], [[], []], amounts);
  }
});

test("each or for all, and per kilo or for all, are asked as on one line", () => {
  const [pieces] = parseOrder("Risol mayo\n2 pcs 5rb").items;
  assert.deepEqual([pieces.qty, pieces.price, pieces.basis, pieces.basisIsClear], [2, 5_000, "each", false]);
  for (const [text, qty] of [["Beras\n5 kg 70.000", 5], ["Ayam\n1/2 kg 40rb", 0.5], ["Kain katun\n3 meter 60rb", 3]]) {
    const [item] = parseOrder(text).items;
    assert.deepEqual([item.qty, item.basis, item.basisIsClear], [qty, null, false], text);
  }
  assert.deepEqual(parseOrder("Kue\n2 x cepek").items[0].question, { text: "cepek", options: [100_000, 100] });
});

test("the unit on the second line is not the name", () => {
  assert.deepEqual(items("Donat kentang\n2 box @25.000"), [[2, "Donat kentang", 25_000]]);
  assert.deepEqual(items("Nasi ayam bakar\n10 porsi x 18rb"), [[10, "Nasi ayam bakar", 18_000]]);
});

test("several pairs, with a greeting, delivery and a total around them", () => {
  const text = "Halo kak, mau pesan ya\nRisol mayo\n2 x 5.000\nLemper ayam\n3 x 4.000\nOngkir 10.000\nTotal 32.000\nmakasih ya kak";
  assert.deepEqual([items(text), unread(text)], [[[2, "Risol mayo", 5_000], [3, "Lemper ayam", 4_000]], []]);
  const order = readChat(createOrder(), text);
  assert.deepEqual([summarize(order).total, order.statedTotals], [32_000, [32_000]]);
});

test("politeness, brackets, sizes and list marks around the name", () => {
  const cases = [
    ["mau pesan risol mayo ya kak\n2 x 5.000", "risol mayo"], ["*Risol mayo*\n2 x 5.000", "Risol mayo"], ["Risol mayo:\n2 x 5.000", "Risol mayo"],
    ["Nasi goreng (pedas)\n2 x 5.000", "Nasi goreng (pedas)"], ["Nasi ayam dan sambal\n2 x 5.000", "Nasi ayam dan sambal"],
    ["Aqua 600ml\n2 x 5.000", "Aqua 600ml"], ["Seblak level 3\n2 x 5.000", "Seblak level 3"], ["- Risol mayo\n  2 x 5.000", "Risol mayo"],
    ["Ikan mas\n2 x 5.000", "Ikan mas"], ["Sepatu sekolah\n2 x 5.000", "Sepatu sekolah"], ["Paket hemat\n5.000 x 2", "Paket hemat"],
    ["Tahu isi\n2 x 5.000", "Tahu isi"], ["Kaos ukuran\n2 x 5.000", "Kaos ukuran"], // the 2 is the quantity, not "isi 2"
  ];
  for (const [text, name] of cases) assert.deepEqual([items(text), unread(text)], [[[2, name, 5_000]], []], text);
  const list = "1. Risol mayo\n2 x 5.000\n2. Lemper\n3 x 4.000";
  assert.deepEqual([items(list), unread(list)], [[[2, "Risol mayo", 5_000], [3, "Lemper", 4_000]], []]);
});

test("copied WhatsApp lines: one message or two of the same person", () => {
  for (const text of [
    "[23/12 14.05] Rina: Halo kak\n[23/12 14.05] Rina: Risol mayo\n2 x 5.000\n[23/12 14.06] Rina: makasih",
    "[23/12 14.05] Rina: Risol mayo\n[23/12 14.06] Rina: 2 x 5.000",
    "23/12/26 14.05 - Rina: Risol mayo\n23/12/26 14.05 - Rina: 2 pcs @5000",
    "\u200e[23/12/26, 2:05:10 PM] Rina: Risol mayo\n\u200e[23/12/26, 2:05:40 PM] Rina: 5.000 x 2",
  ]) {
    assert.deepEqual([items(text), unread(text)], [[[2, "Risol mayo", 5_000]], []], text);
    assert.deepEqual(items(text, { sender: "Rina" }), [[2, "Risol mayo", 5_000]], text);
  }
});

test("a name of one person and an amount of another stay apart", () => {
  const apart = "[23/12 14.05] Rina: Risol mayo\n[23/12 14.06] Dapur Sari: 2 x 5.000";
  assert.deepEqual([items(apart), unread(apart)], [[], ["Risol mayo", "2 x 5.000"]]);
  const between = "[23/12 14.05] Rina: Risol mayo\n[23/12 14.06] Dapur Sari: siap kak\n[23/12 14.07] Rina: 2 x 5.000";
  for (const options of [{}, { sender: "Rina" }]) {
    assert.deepEqual([items(between, options), unread(between, options)], [[], ["Risol mayo", "2 x 5.000"]]);
  }
});

test("talk, greetings, people and addresses are never the name of an item", () => {
  for (const line of ["Halo kak", "Selamat siang bu", "makasih ya", "yang pedas ya", "wkwkwk", "hehe mantap", "Kak Rina", "Bu Dewi",
    "Jl Mawar", "Perumahan Griya Asri", "Komplek Melati Indah", "kayak biasa ya", "aku lagi di kantor", "Rincian", "Sabtu sore",
    "BCA Rina", "risol mayo?", "gambar tidak disertakan", "<Media omitted>", "ongkir", "total", "atas nama Rina", "tolong dibungkus rapi",
    "Depok", "Bekasi Timur", "Rumah Bu Tuti", "Samping Indomaret", "isi 5"]) {
    const text = `${line}\n2 x 5.000`;
    assert.deepEqual(items(text).filter(([, , price]) => price !== null), [], text);
    assert.ok(unread(text).includes("2 x 5.000"), text);
  }
});

test("a line that already is an item keeps its own quantity and price", () => {
  for (const [line, item] of [["2 kopi 5rb", [2, "kopi", 5_000]], ["3 kopi", [3, "kopi", null]], ["kopi goceng", [1, "kopi", 5_000]]]) {
    const text = `${line}\n2 x 5.000`;
    assert.deepEqual([items(text), unread(text)], [[item], ["2 x 5.000"]], text);
  }
  assert.deepEqual(items("Risol mayo\n2 kopi 5rb"), [[2, "kopi", 5_000]]);
});

test("not clear enough: both lines stay unread", () => {
  for (const second of ["5.000", "2 pcs", "2", "2 x 5", "2 3 5.000", "2 x 5.000 atau 3 x 4.000", "jam 2 5.000", "0812 3456 7890", "2 x 1 meter 50rb",
    "10 orang 5rb", "2 x 5.000 = 12.000", "total 2 x 5.000", "2. 5.000", "40123"]) {
    const order = parseOrder(`Risol mayo\n${second}`);
    assert.deepEqual([order.items, order.unread[0]?.text], [[], "Risol mayo"], second);
    assert.ok(order.unread.length >= 2, second);
  }
  for (const text of ["Risol mayo, pedas\n2 x 5.000", "Risol mayo\n\n2 x 5.000"]) {
    assert.deepEqual([items(text), unread(text).length], [[], 2], text);
  }
});

test("amounts that come before their names are not given to the next one", () => {
  const text = "2 x 5.000\nRisol mayo\n3 x 4.000\nLemper";
  assert.deepEqual([items(text), unread(text)], [[], text.split("\n")]);
});

test("one unclear name does not hold back the pairs after it", () => {
  const text = "Lontong sayur, telur\n2 x 12.000\nRisol mayo\n3 x 4.000";
  assert.deepEqual([items(text), unread(text)], [[[3, "Risol mayo", 4_000]], ["Lontong sayur, telur", "2 x 12.000"]]);
});

test("an edited pair keeps its row while typing goes on", () => {
  let order = readChat(createOrder(), "Risol mayo\n2 x 5.000");
  order.rows[0].price = 6_000;
  order = readChat(order, "Risol mayo\n2 x 5.000\n1 kopi 5rb");
  assert.deepEqual(order.rows.map((row) => [row.name, row.price]), [["Risol mayo", 6_000], ["kopi", 5_000]]);
});
