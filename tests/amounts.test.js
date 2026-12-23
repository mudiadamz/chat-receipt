// The price rules of github.com/mudiadamz/goceng, with the same cases as its Python tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findAmounts, parseAmount } from "../src/amounts.js";

const values = (text) => findAmounts(text).map((amount) => amount.value);
const readings = (text) => findAmounts(text).map((amount) => [amount.value, amount.checks]);

function onlyAmount(text) {
  const amounts = findAmounts(text);
  assert.equal(amounts.length, 1, `one amount in "${text.slice(0, 40)}"`);
  return amounts[0];
}

test("slang words with one clear value", () => {
  const clear = {
    seceng: 1_000, ceceng: 1_000, noceng: 2_000, goceng: 5_000, ceban: 10_000, noban: 20_000,
    goban: 50_000, "cepek ceng": 100_000, cetiao: 1_000_000, cetiau: 1_000_000,
    gotiao: 5_000_000, gotiau: 5_000_000,
  };
  for (const [word, value] of Object.entries(clear)) {
    const amount = onlyAmount(`harganya ${word} aja`);
    assert.deepEqual([amount.value, amount.text, amount.checks], [value, word, []]);
  }
});

test("small slang words keep the literal value and are flagged", () => {
  for (const [word, value] of Object.entries({ gocap: 50, cepek: 100, gopek: 500 })) {
    const amount = onlyAmount(`harganya ${word} aja`);
    assert.deepEqual([amount.value, amount.checks], [value, ["below_1000"]]);
  }
});

test("slang: case, punctuation and spaces", () => {
  assert.deepEqual(values("GOCENG, Ceban! (noban) 'goban'... cetiau?"),
    [5_000, 10_000, 20_000, 50_000, 1_000_000]);
  assert.deepEqual(values("cepek  ceng"), [100_000]);
  assert.deepEqual(values("harganya goceng.makasih ya"), [5_000]);
});

test("slang inside other words, names and links is not an amount", () => {
  for (const text of ["gocengan", "segoceng", "cebanan", "gobang", "nobano", "kopi_goceng",
    "goceng2", "2goceng", "écebané", "pego, saban, 500 perak, sejuta", "cek @goceng ya", "#ceban",
    "https://example.com/goceng?p=25rb", "www.goceng.com", "goceng.id", "goceng@example.com",
    "toko.co.id/ceban", "\u017feceng 25\u212a cet\u0130au"]) {
    assert.deepEqual(findAmounts(text), [], text);
  }
});

test("written amounts that are clear", () => {
  const clear = {
    "25rb": 25_000, "25 rb": 25_000, "25 ribu": 25_000, "25RB": 25_000, "25k": 25_000,
    "25K": 25_000, "2,5rb": 2_500, "1,5jt": 1_500_000, "1.5jt": 1_500_000, "1.5 juta": 1_500_000,
    "1,25 juta": 1_250_000, "0,5jt": 500_000, "2 miliar": 2_000_000_000,
    "2,5 milyar": 2_500_000_000, "3 triliun": 3_000_000_000_000, "Rp 1.500.000": 1_500_000,
    "Rp1.500.000,00": 1_500_000, "Rp. 25.000": 25_000, rp25000: 25_000, "Rp 1.500": 1_500,
    "Rp\u00a025.000": 25_000, "Rp 1,500,000": 1_500_000, "Rp 1,500,000.00": 1_500_000,
    "IDR 25.000": 25_000, Rp25rb: 25_000, "Rp 25 k": 25_000, "Rp 1,5 juta": 1_500_000,
    "1.500 rupiah": 1_500, "25 ribu rupiah": 25_000,
  };
  for (const [text, value] of Object.entries(clear)) {
    const amount = onlyAmount(`harga ${text}, nett`);
    assert.deepEqual([amount.value, amount.text, amount.checks], [value, text, []], text);
  }
});

test("punctuation around a price", () => {
  assert.deepEqual(readings("Rp 25.000,- per kg"), [[25_000, []]]);
  assert.deepEqual(readings("3 pcs @10rb, 2 @Rp12.500, 25rb/kg"),
    [[10_000, []], [12_500, []], [25_000, []]]);
  assert.deepEqual(readings("kopi,25rb harganya...5jt (,) 9rb"),
    [[25_000, []], [5_000_000, []], [9_000, []]]);
});

test("a word ending in rp or idr is not a currency", () => {
  assert.deepEqual(readings("TV Sharp 1,5jt"), [[1_500_000, []]]);
  assert.deepEqual(readings("sharp 25rb, Sharp 25.000"), [[25_000, []]]);
});

test("the position points at the text", () => {
  const text = "kopi goceng, roti Rp 12.500 ya";
  const amounts = findAmounts(text);
  assert.deepEqual(amounts.map((amount) => amount.start), [5, 18]);
  for (const amount of amounts) assert.equal(text.slice(amount.start, amount.end), amount.text);
});

test("small Rupiah is flagged like the slang", () => {
  for (const [text, value] of [["Rp 25", 25], ["500 rupiah", 500], ["Rp 0", 0]]) {
    assert.deepEqual(readings(text), [[value, ["below_1000"]]]);
  }
});

test("units with several meanings have no value", () => {
  for (const text of ["5m", "1,5M", "2 M", "Rp 2,5M", "Rp 5 T", "Rp 1.500 T", "Rp 5bn"]) {
    const amount = onlyAmount(text);
    assert.equal(amount.value, null, text);
    assert.ok(amount.checks.includes("unclear_unit"), text);
  }
});

test("numbers with two readings have no value", () => {
  for (const text of ["1.500rb", "1,500 juta", "1.500jt", "1.234.567rb", "1,2345jt", "Rp 1.5",
    "Rp 1,5", "Rp 1,500", "Rp 1.50.000", "Rp 1500.000", "Rp 1.500,50", "Rp 05.000", "Rp 25 000",
    "Rp 1 500 000", "2 500 ribu", "Rp25x", `Rp ${"9".repeat(5000)}`, "1..5jt", "cuma ,5jt",
    ".5 juta"]) {
    const amount = onlyAmount(text);
    assert.equal(amount.value, null, text.slice(0, 20));
    assert.ok(amount.checks.includes("unclear_number"), text.slice(0, 20));
  }
});

test("k that can be a screen or gold is flagged", () => {
  for (const [text, value] of [["TV 4K", 4_000], ["emas 24k", 24_000], ["kelas 25 k", 25_000]]) {
    assert.deepEqual(readings(text), [[value, ["unclear_k"]]]);
  }
});

test("ranges are flagged, a menu dash is not", () => {
  const cases = {
    "10-20rb": [20_000], "10 - 20rb": [20_000], "10rb-20rb": [10_000, 20_000],
    "10rb - 20rb": [10_000, 20_000], "ceban sampai goban": [10_000, 50_000],
    "10 s/d 20 ribu": [20_000], "Rp 10.000 - 15.000": [10_000], "-25rb": [25_000],
  };
  for (const [text, expected] of Object.entries(cases)) {
    assert.deepEqual(values(text), expected, text);
    for (const amount of findAmounts(text)) assert.ok(amount.checks.includes("dash_or_range"), text);
  }
  assert.deepEqual(readings("Kopi - 10rb\nRoti - goceng"), [[10_000, []], [5_000, []]]);
});

test("a number that may continue is flagged", () => {
  for (const text of ["1 juta 500 ribu", "ceban goceng", "25 ribu 500", "25 ribu lima ratus",
    "2 juta setengah", "dua juta 500 ribu", "25 ribu 5 ratus", "Rp 2 juta 5 ratus ribu",
    "2 ribu 5ratus", "noban go", "goceng juta"]) {
    const amounts = findAmounts(text);
    assert.ok(amounts.length > 0, text);
    for (const amount of amounts) assert.ok(amount.checks.includes("next_to_number"), text);
  }
});

test("about, and counts", () => {
  for (const [text, value] of [["25 ribuan", 25_000], ["25 rb an", 25_000], ["25rb-an", 25_000],
    ["goceng an", 5_000]]) {
    const amount = onlyAmount(`yang ${text} ada?`);
    assert.equal(amount.value, value, text);
    assert.ok(amount.checks.includes("approximate"), text);
  }
  for (const text of ["10 ribu orang", "2jt followers", "goceng pcs", "10rb km"]) {
    assert.deepEqual(onlyAmount(text).checks, ["maybe_count"], text);
  }
});

test("not an amount at all", () => {
  for (const text of ["", "   ", "halo kak", "25", "25.000", "1.500.000", "1.5", "2 pcs",
    "beli 3 kg", "0812-3456-7890", "0812 3456 7890", "+62 812 3456 7890", "081234567890",
    "081234567890 k", "12/10/2025", "12-10-2025", "10.30", "jam 10:30", "tahun 2025",
    "17 Agustus 2025", "25%", "25 kali", "25ribut", "25 jtx", "25rb2", "a25rb", "1/2 juta",
    "1jt500rb", "Rp", "rp goban2", "ribu", "k", "5 kan", "iPhone 15", "nomor 25. ribuan orang",
    "$25k", "US$ 25k", "USD 25k", "25k usd", "10 ribu dolar", "RM 5 ribu", "5 juta won", "25k$",
    "€ 1,5 juta", "qty 2\nribu"]) {
    assert.deepEqual(findAmounts(text), [], text);
  }
});

test("parseAmount: the whole text is one amount, or null", () => {
  for (const [text, value] of [["goceng", 5_000], [" Noban! ", 20_000], ["(25rb)", 25_000],
    ["Rp 25.000,-", 25_000], ["cepek ceng", 100_000]]) {
    assert.deepEqual([parseAmount(text).value, parseAmount(text).checks], [value, []], text);
  }
  assert.deepEqual(parseAmount("gocap").checks, ["below_1000"]);
  assert.equal(parseAmount("5m").value, null);
  for (const text of ["", "halo", "25", "harganya goceng", "goceng ceban", "1 juta 500 ribu",
    "noban go", "2 goceng", "$25k", "@goceng"]) {
    assert.equal(parseAmount(text), null, text);
  }
});

test("long input stays fast", () => {
  for (const piece of ["a", "1", "1.", "a.", "goceng ", "25rb ", "Rp ", " ", "-", "a@", "10 - "]) {
    const text = piece.repeat(100_000 / piece.length);
    const start = performance.now();
    findAmounts(text);
    assert.ok(performance.now() - start < 5_000, piece);
  }
});
