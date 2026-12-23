// One order line at a time: name, quantity, price, and whether "5rb" is each or for all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOrder } from "../src/parse-order.js";

function onlyItem(text) {
  const order = parseOrder(text);
  assert.equal(order.items.length, 1, `one item in "${text}", got ${JSON.stringify(order)}`);
  assert.deepEqual(order.unread, [], `nothing unread in "${text}"`);
  return order.items[0];
}

const brief = (item) => [item.qty, item.unit, item.name, item.price];

function check(cases) {
  for (const [text, expected] of cases) assert.deepEqual(brief(onlyItem(text)), expected, text);
}

test("the usual ways to write an item", () => {
  check([
    ["2 risol 5rb", [2, "", "risol", 5_000]],
    ["risol 2 5rb", [2, "", "risol", 5_000]],
    ["risol 2x5rb", [2, "", "risol", 5_000]],
    ["2x risol @5rb", [2, "", "risol", 5_000]],
    ["risol 5rb x 2", [2, "", "risol", 5_000]],
    ["risol 5rbx2", [2, "", "risol", 5_000]],
    ["risol x2 5rb", [2, "", "risol", 5_000]],
    ["2 x 5rb risol", [2, "", "risol", 5_000]],
    ["risol (2) 5rb", [2, "", "risol", 5_000]],
    ["2 pcs risol 5000", [2, "pcs", "risol", 5_000]],
    ["2pcs risol 5.000", [2, "pcs", "risol", 5_000]],
    ["risol mayo 3 pcs @ 4.000", [3, "pcs", "risol mayo", 4_000]],
    ["risol mayo: 3 pcs, 4rb", [3, "pcs", "risol mayo", 4_000]],
    ["kopi goceng", [1, "", "kopi", 5_000]],
    ["kopi susu 12.500", [1, "", "kopi susu", 12_500]],
    ["tumpeng mini 1,5jt", [1, "", "tumpeng mini", 1_500_000]],
    ["Donat 10k", [1, "", "Donat", 10_000]],
    ["3 lemper Rp 5.000", [3, "", "lemper", 5_000]],
    ["3 lemper Rp5.000,-", [3, "", "lemper", 5_000]],
    ["bolu 1 noban", [1, "", "bolu", 20_000]],
    ["2risol 5rb", [2, "", "risol", 5_000]],
  ]);
});

test("numbers written as words", () => {
  check([
    ["dua risol 5rb", [2, "", "risol", 5_000]],
    ["nasi goreng seporsi 15rb", [1, "porsi", "nasi goreng", 15_000]],
    ["risol lima ribu", [1, "", "risol", 5_000]],
  ]);
  const order = parseOrder("kopi dua lima ribu");
  assert.deepEqual([order.items.length, order.unread.length], [0, 1]);
});

test("bullets, numbering and bold marks are not part of the item", () => {
  check([
    ["- kopi 2", [2, "", "kopi", null]],
    ["• kopi 2 5rb", [2, "", "kopi", 5_000]],
    ["1. risol 2 5rb", [2, "", "risol", 5_000]],
    ["1) risol 2 5rb", [2, "", "risol", 5_000]],
    ["*2 risol* 5rb", [2, "", "risol", 5_000]],
    ["2️⃣ risol 5rb 🙏", [2, "", "risol", 5_000]],
  ]);
});

test("a list number only counts as one when the list starts at 1", () => {
  const list = parseOrder("1. risol 5rb\n2. kopi 5rb\n3. teh 4rb");
  assert.deepEqual(list.items.map(brief),
    [[1, "", "risol", 5_000], [1, "", "kopi", 5_000], [1, "", "teh", 4_000]]);
  const alone = parseOrder("3. risol 5rb");
  assert.deepEqual([alone.items.length, alone.unread.length], [0, 1]);
});

test("each or for all: shown as unclear only when it is", () => {
  for (const text of ["2 risol 5rb", "risol 2 5rb", "2x risol 5rb", "2 beras 5kg 70rb", "2 kain 3 meter 60rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.basis, item.basisIsClear], ["each", false], text);
  }
  for (const text of ["2x risol @5rb", "risol 2x5rb", "risol 5rb x 2", "2 risol 5rb/pcs",
    "2 risol 5rb per biji", "3 risol 5rb sebiji", "2 risol masing2 5rb", "kopi goceng",
    "2 risol 5rb = 10rb", "2 risol 5rb 10rb", "risol 2 x 5.000 = 10.000"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.price, item.basis, item.basisIsClear], [5_000, "each", true], text);
  }
  for (const text of ["2 risol = 10rb", "2 risol total 10rb", "2 risol totalnya 10rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.price, item.basis, item.basisIsClear], [10_000, "total", true], text);
  }
});

test("a price behind more than one kilo or litre is per kilo or for all: no usual reading", () => {
  const cases = [
    ["beras 5kg 70rb", 70_000], ["telur 2kg 28rb", 28_000], ["2 kg telur 28rb", 28_000], ["beras 5 kilo 70.000", 70_000],
    ["1,5 kg ayam 60rb", 60_000], ["minyak 2 liter 35rb", 35_000], ["cabe 3 ons 15000", 15_000],
  ];
  for (const [text, price] of cases) {
    const item = onlyItem(text);
    assert.deepEqual([item.price, item.basis, item.basisIsClear], [price, null, false], text);
  }
  for (const text of ["1 kg telur 14rb", "telur 1kg 14rb", "telur 2kg @14rb", "telur 2kg 14rb/kg", "telur 2 kg 14rb per kilo", "telur 2kg 14rb perkilo",
    "telur 2kg x 14rb", "telur 2kg 14rb = 28rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.name, item.price, item.basis, item.basisIsClear], ["telur", 14_000, "each", true], text);
  }
  for (const text of ["telur 2kg = 28rb", "telur 2kg total 28rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.price, item.basis, item.basisIsClear], [28_000, "total", true], text);
  }
  assert.deepEqual([onlyItem("beras 5kg").price, onlyItem("beras 5kg").basis], [null, "each"]);
  assert.deepEqual(brief(onlyItem("telur 1kg 28.000")), [1, "", "telur 1kg", 28_000]);
});

test("less than a kilo and metres are asked the same way", () => {
  const cases = [
    ["1/2 kg ayam 40rb", 0.5, "ayam", 40_000], ["ayam 1/2 kg 40rb", 0.5, "ayam", 40_000], ["ayam ½ kg 40rb", 0.5, "ayam", 40_000],
    ["setengah kilo ayam 40rb", 0.5, "ayam", 40_000], ["seperempat kg cabe 20rb", 0.25, "cabe", 20_000],
    ["ayam 0,5 kg 40.000", 0.5, "ayam", 40_000], ["1/2 liter minyak 10rb", 0.5, "minyak", 10_000],
    ["kain 3 meter 60rb", 3, "kain", 60_000], ["3 meter kain 60rb", 3, "kain", 60_000], ["kain 3 mtr 60rb", 3, "kain", 60_000],
    ["kain 3 meter 60.000", 3, "kain", 60_000], ["kain 2,5 meter 60rb", 2.5, "kain", 60_000], ["pita setengah meter 5rb", 0.5, "pita", 5_000],
  ];
  for (const [text, qty, name, price] of cases) {
    const item = onlyItem(text);
    assert.deepEqual([item.qty, item.name, item.price, item.basis, item.basisIsClear], [qty, name, price, null, false], text);
  }
});

test("less than a kilo and metres that say what the price is for stay clear", () => {
  for (const text of ["ayam 1/2 kg @40rb", "1/2 kg ayam 40rb/kg", "ayam setengah kilo 40rb perkilo", "ayam 1/2 kg 40rb per kilo",
    "ayam 1/2 kg x 40rb", "ayam 1/2 kg 40rb = 20rb", "ayam 3 meter @40rb", "ayam 3 meter 40rb/meter", "ayam 3 meter 40rb per meter",
    "ayam 3 meter 40rb permeter", "ayam 3 mtr 40rb/meter", "ayam 3 meter 40rb/m", "ayam 1 kg 40rb", "ayam sekilo 40rb", "ayam 1 meter 40rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.name, item.price, item.basis, item.basisIsClear], ["ayam", 40_000, "each", true], text);
  }
  for (const text of ["kain 3 meter = 60rb", "kain 3 meter total 60rb"]) {
    const item = onlyItem(text);
    assert.deepEqual([item.price, item.basis, item.basisIsClear], [60_000, "total", true], text);
  }
  assert.deepEqual(brief(onlyItem("kain 1 meter 60.000")), [1, "", "kain 1 meter", 60_000]);
  assert.deepEqual(brief(onlyItem("ayam 500 gram 40rb")), [1, "", "ayam 500 gram", 40_000]); // a size, not a quantity
});

test("an item without a price is kept with an empty price", () => {
  check([
    ["3 risol", [3, "", "risol", null]],
    ["risol 3", [3, "", "risol", null]],
    ["risol mayo 3 pcs", [3, "pcs", "risol mayo", null]],
    ["2 box donat", [2, "box", "donat", null]],
    ["100 risol", [100, "", "risol", null]],
    ["risol x3", [3, "", "risol", null]],
  ]);
  assert.equal(onlyItem("3 risol").question, null);
});

test("weights and halves", () => {
  check([
    ["1,5 kg ayam 40rb", [1.5, "kg", "ayam", 40_000]],
    ["1/2 kg ayam 40rb", [0.5, "kg", "ayam", 40_000]],
    ["setengah kg ayam 40rb", [0.5, "kg", "ayam", 40_000]],
    ["1 1/2 kg telur 30rb", [1.5, "kg", "telur", 30_000]],
  ]);
});

test("sizes and variants stay in the name", () => {
  check([
    ["aqua 600ml 2 4rb", [2, "", "aqua 600ml", 4_000]],
    ["2 aqua 600 ml 4rb", [2, "", "aqua 600 ml", 4_000]],
    ["seblak level 3 15rb", [1, "", "seblak level 3", 15_000]],
    ["2 donat isi 6 30rb", [2, "", "donat isi 6", 30_000]],
    ["kopi 3in1 2 3rb", [2, "", "kopi 3in1", 3_000]],
    ["2 beras 5kg 70rb", [2, "", "beras 5kg", 70_000]],
    ["ayam 500gr 25rb", [1, "", "ayam 500gr", 25_000]],
    ["paket A1 2 25rb", [2, "", "paket A1", 25_000]],
    ["2 buah naga 15rb", [2, "", "buah naga", 15_000]],
    ["7up 2 8rb", [2, "", "7up", 8_000]],
  ]);
});

test("politeness around an item is not part of its name", () => {
  check([
    ["halo kak mau pesan 2 risol 5rb ya", [2, "", "risol", 5_000]],
    ["Rina mau pesan 2 risol 5rb dong kak", [2, "", "risol", 5_000]],
    ["tambah kopi 1 ya bu", [1, "", "kopi", null]],
    ["sama es teh manis 2 aja", [2, "", "es teh manis", null]],
    ["2 ikan mas 25rb", [2, "", "ikan mas", 25_000]],
    ["Pesanan: 2 risol 5rb", [2, "", "risol", 5_000]],
  ]);
});

test("a price with two readings is asked, with the readings to choose from", () => {
  const cases = [
    ["kerupuk gocap", 1, "gocap", [50_000, 50]],
    ["2 kue cepek", 2, "cepek", [100_000, 100]],
    ["2 kue gopek", 2, "gopek", [500_000, 500]],
    ["sewa tenda 2M", 1, "2M", [2_000_000, 2_000_000_000]],
    ["risol 2x5", 2, "5", [5_000]],
    ["2 risol @5", 2, "5", [5_000]],
    ["2 pcs risol 15", 2, "15", [15_000]],
    ["2 pcs risol 500", 2, "500", [500_000, 500]],
    ["kerupuk lima ratus", 1, "Rp500", [500_000, 500]],
    ["2 risol 5 ribuan", 2, "5 ribuan", [5_000]],
    ["tenda 1.500rb", 1, "1.500rb", []],
  ];
  for (const [text, qty, asked, options] of cases) {
    const item = onlyItem(text);
    assert.deepEqual([item.qty, item.price, item.question], [qty, null, { text: asked, options }], text);
  }
});

test("k right after the number is a price in an order, unless it is about gold or screens", () => {
  check([["2 kopi 18k", [2, "", "kopi", 18_000]], ["es teh 4k", [1, "", "es teh", 4_000]]]);
  assert.deepEqual(onlyItem("cincin emas 24k").question, { text: "24k", options: [24_000] });
  assert.deepEqual(onlyItem("2 risol 5 k").question, { text: "5 k", options: [5_000] });
});

test("lines that cannot be read with certainty are unread, never guessed", () => {
  for (const text of ["2 risol 5rb 7rb", "2 risol 5rb = 12rb", "risol 2 3 5rb", "risol 2 5",
    "2 kopi $5", "risol 2-3 5rb", "risol2 5rb", "dua tiga risol 5rb", "risol 5,3 kopi",
    "kue 25 ribu 5 ratus", "5rb", "2", "2 goceng", "0 risol 5rb", "~2 risol 5rb~",
    "foto 3x4 10rb 2 5rb", "2 risol 1 juta 500 ribu"]) {
    const order = parseOrder(text);
    assert.deepEqual([order.items, order.unread.map((entry) => entry.text)], [[], [text]], text);
  }
});
