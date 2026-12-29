// Messages that were read wrong (or needlessly refused) when the first version,
// with all its tests green, was tried on 341 more made-up but realistic order chats.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOrder, readChat, summarize, describeProblems } from "../src/order-state.js";

const read = (text) => readChat(createOrder(), text);
const total = (text) => summarize(read(text)).total;
const rows = (text) => read(text).rows.map((row) => [row.qty, row.name, row.price]);
const unread = (text) => read(text).unread.map((entry) => entry.text);

test("'10rb dapat 5' is 10.000 for all five", () => {
  for (const text of ["gorengan 10rb dapat 5", "gorengan 10rb dpt 5 biji", "gorengan 10rb isi 5 biji"]) {
    assert.equal(total(text), 10_000, text);
  }
});

test("free delivery is no fee and no part of the name", () => {
  for (const text of ["2 bolu 40rb free ongkir", "2 bolu 40rb gratis ongkir ya", "2 bolu 40rb, ongkir gratis", "2 bolu 40rb ongkir 0"]) {
    assert.deepEqual([rows(text), total(text), describeProblems(read(text))], [[[2, "bolu", 40_000]], 80_000, ""], text);
  }
});

test("down payment and delivery behind one item", () => {
  const order = read("2 bolu 40rb dp 30rb ongkir 10rb");
  assert.deepEqual([order.deposit.value, order.shipping.value, order.unread], [30_000, 10_000, []]);
});

test("a comma inside brackets does not split the item", () => {
  const text = "nasi goreng 2 (1 pedas, 1 sedang) 15rb";
  assert.deepEqual([rows(text), unread(text)], [[], [text]]);
});

test("a birthday cake is an item, its age and size are part of the name", () => {
  assert.deepEqual(rows("kue ulang tahun 150rb"), [[1, "kue ulang tahun", 150_000]]);
  assert.deepEqual(rows("kue ulang tahun ke 7 150rb"), [[1, "kue ulang tahun ke 7", 150_000]]);
  assert.deepEqual(rows("kue diameter 20 cm 150rb"), [[1, "kue diameter 20 cm", 150_000]]);
});

test("'2 porsi 17.5' and '17,500' are asked, not refused", () => {
  assert.deepEqual(read("bakso urat 2 porsi 17.5").rows[0].question, { text: "17.5", options: [17_500] });
  assert.deepEqual(read("bakso 2 porsi 17,500").rows[0].question, { text: "17,500", options: [17_500] });
  assert.deepEqual(read("kue 100pcs @1,500").rows[0].question, { text: "1,500", options: [1_500] });
});

test("a price of 100rb or more behind the quantity", () => {
  assert.deepEqual(rows("hampers 2 250rb"), [[2, "hampers", 250_000]]);
  assert.deepEqual(rows("baju 1 125 ribu"), [[1, "baju", 125_000]]);
});

test("subtotal and total are both only compared", () => {
  assert.equal(describeProblems(read("20 risol 3.000\nOngkir: 15.000\nSubtotal: 60.000\nTotal: 75.000")), "");
  assert.match(describeProblems(read("20 risol 3.000\nSubtotal: 60.000\nTotal: 75.000")), /tertulis total 75\.000/);
});

test("the question behind the last item does not swallow the item", () => {
  const text = "bakso jumbo 1, es jeruk 3 totalnya berapa kak?";
  assert.deepEqual([rows(text), unread(text)], [[[1, "bakso jumbo", null], [3, "es jeruk", null]], []]);
});

test("small talk is not shown as unread", () => {
  for (const text of ["P", "DP dulu 50rb ya, sisanya pas ambil", "1 bolu 45rb, tulis happy birthday Dina"]) {
    assert.deepEqual(unread(text), [], text);
  }
});

test("'risolnya' is the risol from before", () => {
  assert.deepEqual(rows("eh risolnya 5 aja deh"), [[5, "risol", null]]);
  assert.match(describeProblems(read("risol 3 5rb\nrisolnya 2 5rb")), /risol tertulis 2 kali/);
});

test("no space after the comma behind a price", () => {
  assert.deepEqual(rows("2 nasi goreng @15.000,1 mie goreng @13.000,ongkir 5.000"),
    [[2, "nasi goreng", 15_000], [1, "mie goreng", 13_000]]);
  assert.equal(total("2 nasi goreng @15000,1 mie goreng @13.000,ongkir 5.000"), 48_000);
});

test("a postcode is not a price", () => {
  for (const text of ["kirim ke Bandung 40123", "Kirim ke: Rina, Jl Kenanga No. 5, RT 02/RW 03, Bandung 40100",
    "alamat Depok, Jawa Barat 16400", "Bandung 40123"]) {
    assert.deepEqual([rows(text), unread(text).length], [[], 1], text);
  }
});

test("a line that is only a place and its postcode is shown, not counted", () => {
  for (const text of ["Bandung 40100", "bandung 40100", "Kota Bandung 40100", "Kab. Bandung 40300", "Bandung, 40100", "Bandung: 40100",
    "Jakarta Selatan 12100", "Bandung, Jawa Barat 40100", "Jawa Barat 40100", "Jabar 40100", "Bandung Jawa Barat Indonesia 40100",
    "DKI Jakarta 10100", "Sleman, DI Yogyakarta 55500", "Garut 44100", "Bandung 40100 ya kak", "di Bandung 40100", "kode pos 40100", "Bandung kodepos 40100",
    "Nusa Tenggara Barat 83100"]) {
    const order = read(text);
    assert.deepEqual([rows(text), unread(text), order.unread[0]?.reason], [[], [text], "number"], text);
  }
  assert.deepEqual([rows("2 risol 5rb, Bandung 40100"), unread("2 risol 5rb, Bandung 40100")], [[[2, "risol", 5_000]], ["Bandung 40100"]]);
  assert.deepEqual([total("2 risol 5rb\nBandung 40100\nongkir 10rb"), unread("2 risol 5rb\nBandung 40100\nongkir 10rb")], [20_000, ["Bandung 40100"]]);
});

test("items with a bare price stay items, also with a place in the name", () => {
  const items = [["risol 40000", "risol", 40_000], ["kopi 15000", "kopi", 15_000], ["Ayam geprek 25500", "Ayam geprek", 25_500],
    ["nasi padang 25000", "nasi padang", 25_000], ["kopi aceh 40100", "kopi aceh", 40_100], ["Bandung 40.100", "Bandung", 40_100],
    ["Bandung 40rb", "Bandung", 40_000], ["Bandung 5000", "Bandung", 5_000], ["Bandung 140100", "Bandung", 140_100],
    ["palu 35000", "palu", 35_000], ["ambon 20000", "ambon", 20_000], ["gula jawa 18000", "gula jawa", 18_000], ["jawa 18000", "jawa", 18_000]];
  for (const [text, name, price] of items) assert.deepEqual([rows(text), unread(text)], [[[1, name, price]], []], text);
  assert.deepEqual(rows("2 Bandung 40100"), [[2, "Bandung", 40_100]]);
  assert.equal(read("ongkir Bandung 40000").shipping.value, 40_000);
});

test("money that comes off is never added", () => {
  for (const text of ["cashback 5rb", "korting 5rb"]) assert.equal(read(text).discount?.value, 5_000, text);
  for (const text of ["potong 5rb", "minus 5rb", "lebih 5rb simpan aja", "refund 5rb", "utang 5rb"]) {
    assert.deepEqual([rows(text), unread(text)], [[], [text]], text);
  }
});

test("a price per box does not go with a number of pieces", () => {
  assert.deepEqual(unread("donat 6 pcs 25rb/box"), ["donat 6 pcs 25rb/box"]);
  assert.equal(total("donat 2 box 25rb/box"), 50_000);
  assert.equal(total("telur 2 kg 28rb/kilo"), 56_000);
  assert.equal(total("kelapa muda 3 butir 12 ribu / butir"), 36_000);
});

test("'masing2 2' is two of each, so it is not read as two in all", () => {
  const text = "risol dan lemper masing2 2 5rb";
  assert.deepEqual([rows(text), unread(text)], [[], [text]]);
});

test("the sum at the end of the line is compared, not lost", () => {
  for (const text of ["2 risol 5rb + 1 kopi 5rb + ongkir 8rb = 23rb", "2 risol 5rb 1 kopi 5rb ongkir 8rb total 23rb",
    "2 risol 5rb, 1 kopi 5rb, ongkir 8rb, jadi 23rb"]) {
    const order = read(text);
    assert.deepEqual([summarize(order).total, order.statedTotals, describeProblems(order)], [23_000, [23_000], ""], text);
  }
  assert.match(describeProblems(read("2 risol 10rb, 3 lemper 12rb, jadi 22rb ya")), /tertulis total 22\.000/);
});

test("other words for times, a dozen and fees", () => {
  assert.deepEqual(rows("risol 3 kali 5rb"), [[3, "risol", 5_000]]);
  assert.deepEqual(rows("donat 2 lsn 60rb"), [[2, "donat", 60_000]]);
  assert.deepEqual(rows("biaya admin 2500"), [[1, "biaya admin", 2_500]]);
});

test("free pieces and changes of mind are for a person to read", () => {
  for (const text of ["risol 10 gratis 1 30rb", "bukan 2", "kalo ada mau 2", "banner 2x1 meter 50rb"]) {
    assert.deepEqual([rows(text), unread(text)], [[], [text]], text);
  }
});

test("package names next to each other", () => {
  assert.deepEqual(rows("paket A 2 paket B 1"), [[2, "paket A", null], [1, "paket B", null]]);
  assert.deepEqual(rows("risol mayo 5000 2 risol ayam 4000 3"), [[2, "risol mayo", 5_000], [3, "risol ayam", 4_000]]);
});

test("the price for all with the price of one behind it", () => {
  assert.deepEqual(rows("ayam penyet 3 porsi 54rb (18rb/porsi)"), [[3, "ayam penyet", 18_000]]);
});

test("names without loose brackets, 'udah' or a lone 'pcs'", () => {
  assert.deepEqual(rows("risol (isi ayam) 10"), [[10, "risol (isi ayam)", null]]);
  assert.deepEqual(rows("2 risol 5rb udah tf ya"), [[2, "risol", 5_000]]);
  assert.deepEqual([rows("2 pcs"), unread("2 pcs")], [[], ["2 pcs"]]);
  assert.deepEqual(rows("onde2 10 3rb"), [[10, "onde2", 3_000]]);
});

test("the remainder is compared, a heading is not unread", () => {
  const recap = "Pesanan Ibu Dewi\n1. Nasi box 30 x 25.000\n2. Air 1 dus 25.000\nOngkir 20.000\nTotal 795.000\nDP 500.000\nSisa 295.000";
  assert.deepEqual([summarize(read(recap)).remainder, describeProblems(read(recap))], [295_000, ""]);
  assert.deepEqual(unread("2 risol 5rb dp 5rb sisa 5rb"), []);
});

test("when the total in the chat fits 'for all', the sentence says so", () => {
  assert.equal(describeProblems(read("Risol Mayo x2 Rp10.000\nLemper x1 Rp4.000\nSubtotal Rp14.000\nOngkir Rp9.000\nTotal Rp23.000")),
    "Cek dulu: di chat tertulis total 23.000, hitungan di sini 33.000. Mungkin harganya sudah untuk semua.");
});

test("a quantity of 1.000 or more behind the name, when '@' or 'x' tells it from the price", () => {
  for (const [text, qty, price, name = "nasi box"] of [
    ["nasi box 1000 @25rb", 1_000, 25_000], ["nasi box 1500 @25rb", 1_500, 25_000], ["nasi box 1.500 @25rb", 1_500, 25_000],
    ["nasi box 1.500 x 25.000", 1_500, 25_000], ["nasi box 1500 x 25.000", 1_500, 25_000], ["nasi box 1500 × 25.000", 1_500, 25_000],
    ["nasi box 1500x25rb", 1_500, 25_000], ["nasi box x 1500 @25rb", 1_500, 25_000], ["nasi box 1500 x @25rb", 1_500, 25_000],
    ["nasi box 25rb x 1500", 1_500, 25_000], ["nasi box @25.000 x 1.500", 1_500, 25_000], ["nasi box 12.500 @5rb", 12_500, 5_000],
    ["nasi box 1.250 @25rb", 1_250, 25_000], ["undangan 2.000 @1.500", 2_000, 1_500, "undangan"], ["nasi box 1500 @25rb/pcs", 1_500, 25_000],
    ["nasi box 1.500 x 1.500", 1_500, 1_500], ["nasi box 1.500 x 25.000 = 37.500.000", 1_500, 25_000], ["nasi box\n1500 @25rb", 1_500, 25_000],
  ]) {
    const order = read(text);
    assert.deepEqual([rows(text), unread(text), order.rows[0]?.basisIsClear], [[[qty, name, price]], [], true], text);
    assert.equal(summarize(order).total, qty * price, text);
  }
  assert.deepEqual(rows("risol 1500 @2rb kopi 2 @5rb"), [[1_500, "risol", 2_000], [2, "kopi", 5_000]]);
});

test("quantities next to that keep their reading", () => {
  for (const [text, qty, name, price] of [
    ["nasi box 150 @25rb", 150, "nasi box", 25_000], ["nasi box 999 @25rb", 999, "nasi box", 25_000],
    ["nasi box 1500 pcs @25rb", 1_500, "nasi box", 25_000], ["nasi box 1.500 pcs @25rb", 1_500, "nasi box", 25_000],
    ["1500 nasi box @25rb", 1_500, "nasi box", 25_000], ["1.500 nasi box @25rb", 1_500, "nasi box", 25_000],
    ["nasi box 150 x 25.000", 150, "nasi box", 25_000], ["1000 risol 2rb", 1_000, "risol", 2_000],
    ["es teh 5000 x 2", 2, "es teh", 5_000], ["risol 2 @5000 = 10000", 2, "risol", 5_000],
  ]) {
    assert.deepEqual([rows(text), unread(text)], [[[qty, name, price]], []], text);
  }
});

test("a big number that may be the price, or part of the name, stays unread", () => {
  for (const text of ["risol 1000 2000", "5.000 x 2", "risol 2rb 1000", "nasi box 1500 25rb", "nasi box @25rb 1500",
    "nasi box 25.000 x 1.500", "undangan 2.000 x 1.500",
    "kalender 2027 @25rb", "kaos 2026 @50rb", "kalender 2027 x 25rb", "kalender 2027 x 25.000", "kalender 2027 2 @25rb", "nokia 3310 @200rb"]) {
    assert.deepEqual([rows(text), unread(text)], [[], [text]], text);
  }
});
