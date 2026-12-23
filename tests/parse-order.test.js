// Whole chats: splitting, greetings, copied WhatsApp lines, delivery, discount, down payment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOrder } from "../src/parse-order.js";

const items = (text, options) =>
  parseOrder(text, options).items.map((item) => [item.qty, item.name, item.price]);
const unread = (text) => parseOrder(text).unread.map((entry) => entry.text);

const EXAMPLE = "Halo kak, mau pesan\n2 risol 5rb\n1 kopi goceng\n3 es teh 4rb\nongkir 10rb\nmakasih ya";

test("the example on the page", () => {
  const order = parseOrder(EXAMPLE);
  assert.deepEqual(items(EXAMPLE), [[2, "risol", 5_000], [1, "kopi", 5_000], [3, "es teh", 4_000]]);
  assert.equal(order.shipping.value, 10_000);
  assert.deepEqual([order.unread, order.discount, order.deposit], [[], null, null]);
});

test("items on one line", () => {
  const expected = [[2, "risol", 5_000], [1, "kopi", 5_000]];
  for (const text of [
    "2 risol 5rb, 1 kopi goceng", "2 risol 5rb,1 kopi goceng", "2 risol 5rb + 1 kopi goceng",
    "2 risol 5rb+1 kopi goceng", "2 risol 5rb; 1 kopi goceng", "2 risol 5rb dan 1 kopi goceng",
    "2 risol 5rb sama 1 kopi goceng", "2 risol 5rb & kopi goceng", "2 risol 5rb. 1 kopi goceng.",
    "2 risol 5rb / 1 kopi goceng", "2 risol 5rb 1 kopi goceng", "risol 2 5rb kopi 1 goceng",
    "mau pesan 2 risol 5rb, sama kopi goceng ya kak, makasih",
  ]) {
    assert.deepEqual(items(text), expected, text);
    assert.deepEqual(unread(text), [], text);
  }
});

test("several quantities in a row without prices", () => {
  const expected = [[2, "nasi goreng", null], [3, "es teh", null]];
  for (const text of ["2 nasi goreng 3 es teh", "nasi goreng 2 es teh 3", "2 nasi goreng dan 3 es teh"]) {
    assert.deepEqual(items(text), expected, text);
  }
});

test("a decimal comma, thousands dots and a price after a comma do not split", () => {
  assert.deepEqual(items("tumpeng 1,5jt, risol 12.500"), [[1, "tumpeng", 1_500_000], [1, "risol", 12_500]]);
  assert.deepEqual(items("2 risol, 5rb"), [[2, "risol", 5_000]]);
  assert.deepEqual(items("risol, 2, 5rb"), [[2, "risol", 5_000]]);
  assert.deepEqual(items("Rp. 5.000 risol"), [[1, "risol", 5_000]]);
});

test("one dish with 'dan', 'sama' or '+' in its name stays one item", () => {
  assert.deepEqual(items("nasi ayam dan sambal 15rb"), [[1, "nasi ayam dan sambal", 15_000]]);
  assert.deepEqual(items("2 nasi + telur"), [[2, "nasi + telur", null]]);
  assert.deepEqual(items("roti sama selai 2 8rb"), [[2, "roti sama selai", 8_000]]);
});

test("greetings and chatter are neither items nor unread", () => {
  for (const text of ["halo kak mau pesan", "Halo kak", "assalamualaikum bu", "makasih ya",
    "terima kasih banyak kak 🙏", "selamat pagi kak Rina", "ditunggu ya kak", "bisa dikirim besok?",
    "oke siap", "ongkirnya berapa kak?", "ready kak?", "yang pedas ya", "totalnya berapa ya",
    "kirim ke rumah ya", "", "   ", "👍👍", "atas nama Rina"]) {
    const order = parseOrder(text);
    assert.deepEqual([order.items, order.unread], [[], []], text);
  }
});

test("a line with a number that is not an order is shown as unread", () => {
  for (const text of ["kirim jam 10 ya", "0812-3456-7890", "Jl. Mawar 12 RT 03/05", "aku transfer 50rb ya",
    "uangnya 100rb", "buat tanggal 25", "BCA 1234567890", "risolnya jadi 3 ya", "batal kopi 1",
    "risol yang 5rb ada?", "udah termasuk ongkir 50rb", "untuk 10 orang", "https://maps.app/abc123"]) {
    const order = parseOrder(text);
    assert.deepEqual([order.items, order.shipping, order.deposit], [[], null, null], text);
    assert.deepEqual(unread(text), [text], text);
  }
});

test("a name without a number is shown too, so no order gets lost", () => {
  const order = parseOrder("Halo kak\nrisol mayo\n2 kopi 5rb");
  assert.deepEqual(order.items.map((item) => item.name), ["kopi"]);
  assert.deepEqual(order.unread, [{ text: "risol mayo", reason: "no_number" }]);
  assert.deepEqual(parseOrder("kirim jam 10").unread, [{ text: "kirim jam 10", reason: "number" }]);
});

test("a bulleted name is an item", () => {
  assert.deepEqual(items("- risol mayo\n- kopi susu"), [[1, "risol mayo", null], [1, "kopi susu", null]]);
});

test("time and place after an item do not swallow the item", () => {
  assert.deepEqual(items("2 risol 5rb kirim jam 10 ya"), [[2, "risol", 5_000]]);
  assert.deepEqual(unread("2 risol 5rb kirim jam 10 ya"), ["kirim jam 10 ya"]);
  assert.deepEqual(items("2 risol 5rb buat besok"), [[2, "risol", 5_000]]);
  assert.deepEqual(unread("2 risol 5rb buat besok"), []);
});

test("copied WhatsApp lines", () => {
  const chat = "[23/12 14.05] Ibu Rina: Halo kak\n[23/12 14.06] Ibu Rina: 2 risol 5rb\n1 kopi goceng";
  assert.deepEqual(items(chat), [[2, "risol", 5_000], [1, "kopi", 5_000]]);
  assert.deepEqual(parseOrder(chat).senders, ["Ibu Rina"]);
  for (const text of ["[14:05, 23/12/2026] Rina: 2 risol 5rb", "[23/12/26 14.05.10] Rina: 2 risol 5rb",
    "23/12/26 14.05 - Rina: 2 risol 5rb", "\u200e[23/12/26, 2:05:10 PM] Rina: 2 risol 5rb"]) {
    assert.deepEqual(items(text), [[2, "risol", 5_000]], text);
    assert.deepEqual(parseOrder(text).senders, ["Rina"], text);
    assert.deepEqual(unread(text), [], text);
  }
});

test("a chat of two people can be read for one of them", () => {
  const chat = "[23/12 14.05] Rina: 2 risol 5rb\n[23/12 14.06] Dapur Sari: siap, 2 risol 5rb ya kak";
  assert.deepEqual(parseOrder(chat).senders, ["Rina", "Dapur Sari"]);
  assert.equal(items(chat).length, 2);
  assert.deepEqual(items(chat, { sender: "Rina" }), [[2, "risol", 5_000]]);
});

test("delivery is added once, whatever the wording", () => {
  for (const text of ["ongkir 10rb", "ongkirnya 10rb ya", "ongkos kirim 10.000", "10rb ongkir",
    "+ ongkir 10rb", "ongkir ke Depok 10rb", "Ongkir: Rp 10.000", "biaya kirim ceban"]) {
    const order = parseOrder(text);
    assert.deepEqual([order.shipping?.value, order.items, order.unread], [10_000, [], []], text);
  }
  const inline = parseOrder("2 risol 5rb ongkir 10rb");
  assert.deepEqual([inline.items.length, inline.shipping.value], [1, 10_000]);
});

test("delivery without a clear amount is asked", () => {
  assert.deepEqual(parseOrder("2 risol 5rb + ongkir").shipping, { value: null, percent: null, question: null, source: "ongkir" });
  assert.deepEqual(parseOrder("ongkir 10").shipping.question, { text: "10", options: [10_000] });
  assert.deepEqual(parseOrder("ongkir gocap").shipping.question, { text: "gocap", options: [50_000, 50] });
  for (const text of ["gratis ongkir ya", "tanpa ongkir"]) assert.equal(parseOrder(text).shipping, null, text);
});

test("discount and down payment", () => {
  for (const text of ["diskon 5rb", "potongan 5.000", "disc 5rb", "diskon -5rb", "potongan harga 5rb"]) {
    assert.equal(parseOrder(text).discount?.value, 5_000, text);
  }
  const percent = parseOrder("diskon 10%").discount;
  assert.deepEqual([percent.value, percent.percent], [null, 10]);
  for (const text of ["DP 20rb", "udah dp 20rb ya kak", "dp: 20.000", "uang muka 20rb"]) {
    assert.equal(parseOrder(text).deposit?.value, 20_000, text);
  }
  assert.deepEqual(items("ayam potong 2 ekor 35rb"), [[2, "ayam potong", 35_000]]);
  assert.deepEqual(items("2 potong kue 5rb"), [[2, "kue", 5_000]]);
});

test("a second, different delivery line is not guessed away", () => {
  const order = parseOrder("ongkir 10rb\nongkir 12rb");
  assert.equal(order.shipping.value, 10_000);
  assert.deepEqual(order.unread.map((entry) => entry.text), ["ongkir 12rb"]);
});

test("a total in the chat is kept to compare with, not added", () => {
  for (const text of ["total 37rb", "totalnya 37.000 ya", "Total: Rp 37.000", "jadi 37rb", "total semua 37rb"]) {
    const order = parseOrder(text);
    assert.deepEqual([order.statedTotals, order.items, order.unread], [[37_000], [], []], text);
  }
});

test("odd input does not crash and stays fast", () => {
  for (const text of [undefined, null, "\n\n", "x", "@", "=", ",,,", "1/0 kg telur", "__proto__ 2 5rb", "]["]) {
    assert.ok(Array.isArray(parseOrder(text).items));
  }
  for (const piece of ["a ", "1 ", "2 risol 5rb ", "2 risol 5rb\n", ",", "x", "dan ", "[", "1.\n", "lima ",
    "2 risol 5rb, ", "risol dan ", "total 5rb "]) {
    const start = performance.now();
    parseOrder(piece.repeat(Math.ceil(20_000 / piece.length)));
    assert.ok(performance.now() - start < 3_000, JSON.stringify(piece));
  }
});

// When every item reads the whole line again, eight times the text is 64 times the work. Counted, not timed: the
// letters handed to the functions that always go through all of them. The same on every computer, busy or not.
function countLettersRead(text) {
  let letters = 0;
  const patched = [[String.prototype, "split"], [String.prototype, "replace"], [String.prototype, "matchAll"],
    [String.prototype, "toLowerCase"], [RegExp.prototype, "test"]].map(([owner, name]) => {
    const original = owner[name];
    owner[name] = function count(...args) {
      letters += name === "test" ? String(args[0]).length : this.length;
      return original.apply(this, args);
    };
    return () => { owner[name] = original; };
  });
  try {
    parseOrder(text);
  } finally {
    for (const restore of patched) restore();
  }
  return letters;
}

test("a longer line is not read again for every item in it", () => {
  for (const piece of ["2 risol 5rb ", "risol 2 ", "2 risol 5rb, ", "Bandung 40123, ", "risol dan ", "risol, 2, ", "(a) , ", "lima a ",
    "total 5rb ", "= 5rb ", "diskon 5rb kirim ", "2 risol 5rb\n"]) {
    const [short, long] = [100, 800].map((times) => countLettersRead(piece.repeat(times)));
    assert.ok(long < 10 * short, `${JSON.stringify(piece)}: ${(long / short).toFixed(1)} times the work for 8 times the text`);
  }
});

// The rest can only be timed. Twice as slow as expected is still fine, and one quiet round out of four is enough.
test("the time grows with the length of the text, not with its square", () => {
  const time = (text) => {
    const start = performance.now();
    parseOrder(text);
    return performance.now() - start;
  };
  const fastest = (text) => Math.min(time(text), time(text), time(text));
  for (const [piece, end] of [["1 ", ""], ["2 risol 5rb ", ""], ["a", "b"]]) {
    const text = (length) => piece.repeat(length / piece.length) + end;
    const ratios = [];
    do ratios.push(Math.round(fastest(text(16_000)) / fastest(text(2_000))));
    while (ratios.at(-1) > 16 && ratios.length < 4);
    assert.ok(ratios.at(-1) <= 16, `${JSON.stringify(piece)}: ${ratios.join(", ")} times as long for 8 times the text`);
  }
});
