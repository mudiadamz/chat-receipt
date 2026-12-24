// What buyers write every day: a date with the name of the month, a request behind the pickup, a time without a day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createListStore } from "../src/list-store.js";
import { addEntry, describeEntry, itemsToPrepare, openEntry } from "../src/order-list.js";
import { createOrder, describeProblems, readChat, setPickup, summarize } from "../src/order-state.js";
import { parseOrder } from "../src/parse-order.js";
import { pickupHint } from "../src/pickup-hint.js";
import { createSavedOrder } from "../src/saved-order.js";

const THURSDAY = new Date(2026, 11, 24, 10, 0);
const readAll = (text) => readChat(createOrder(), text, { now: THURSDAY });
const read = (line) => readAll(`10 risol @5rb\n${line}`);
const unread = (order) => order.unread.map(({ text }) => text);
const goods = (order) => order.rows.map(({ qty, name, price }) => [qty, name, price]);
const RISOL = [10, "risol", 5_000];
const unclear = (quote) => `Tanggalnya belum jelas: “${quote}”.`;
const noDay = (...quotes) => `Harinya belum disebut: ${quotes.map((quote) => `“${quote}”`).join(" dan ")}.`;

test("a date with the name of the month is never an item", () => {
  for (const [line, time] of [
    ["diambil 26 Desember", ""], ["diambil 26 Desember ya kak", ""], ["diambil 26 des", ""], ["diambil tgl 26", ""], ["diambil tanggal 26 Desember jam 9", "jam 9"],
    ["buat 26/12", ""], ["buat 26 Desember", ""], ["diambil 26 Desember 2026", ""], ["26 Desember 2026", ""], ["26 Desember", ""], ["26 des jam 9 ya", "jam 9"],
    ["diambil 26 Des, jam 9", "jam 9"], ["diambil Sabtu 26 Desember", ""], ["Sabtu 26 Desember ya", ""], ["Diambil 26 DESEMBER jam 10.30 ya", "jam 10.30"],
  ]) {
    const order = read(line);
    assert.deepEqual([order.pickup?.date, order.pickup?.time], ["2026-12-26", time], line);
    assert.deepEqual([goods(order), unread(order), describeProblems(order), pickupHint(order)], [[RISOL], [], "", ""], line);
    assert.equal(summarize(order).isComplete, true, line);
  }
});

test("goods on the same line as the date are read as before", () => {
  const LEMPER = [2, "lemper", 4_000];
  for (const [text, expected] of [
    ["10 risol 5rb diambil 26 Desember", [RISOL]], ["10 risol 5rb, diambil 26 des ya", [RISOL]], ["10 risol 5rb buat 26 Desember jam 9", [RISOL]],
    ["10 risol buat 26 Desember 5rb", [RISOL]], ["diambil 26 Desember 2 lemper 4rb", [LEMPER]], ["buat 26 Desember sama 2 lemper 4rb", [LEMPER]],
    ["10 risol 5rb diambil 26 Desember 2 lemper 4rb", [RISOL, LEMPER]], ["10 risol diambil 26 Desember", [[10, "risol", null]]],
    ["kue ultah buat 26 Desember 5 box 50rb", [[5, "kue ultah", 50_000]]],
  ]) {
    const order = readAll(text);
    assert.deepEqual([goods(order), unread(order), order.pickup?.date], [expected, [], "2026-12-26"], text);
  }
  const all = readAll("10 risol 5rb diambil 26 Desember ongkir 10rb total 60rb");
  assert.deepEqual([goods(all), all.shipping.value, describeProblems(all)], [[RISOL], 10_000, ""]);
});

test("goods that look a bit like a date stay goods", () => {
  for (const [text, expected] of [
    ["26 risol", [26, "risol", null]], ["26 risol 5rb", [26, "risol", 5_000]], ["kue desember 2 box 50rb", [2, "kue desember", 50_000]],
    ["1 juni bakery 20rb", [1, "juni bakery", 20_000]], ["ambil 26 risol 5rb", [26, "risol", 5_000]], ["5 kue desember", [5, "kue desember", null]], ["2 mie 10rb", [2, "mie", 10_000]],
  ]) assert.deepEqual(goods(readAll(text)), [expected], text);
});

test("a date that is not used for the pickup is shown, not dropped", () => {
  const cases = { "10 risol 5rb 26 Desember": "26 Desember", "10 risol 26 Desember": "26 Desember", "10 risol 5rb\nbuat 26 Desember 5rb": "buat 26 Desember 5rb" };
  for (const [text, expected] of Object.entries(cases)) {
    const order = readAll(text);
    assert.deepEqual([order.rows.length, order.rows[0].name], [1, "risol"], text);
    assert.ok(unread(order).join(" ").includes(expected.split(" ").at(-1)), `${text}: ${unread(order)}`);
  }
  // On its own the parser knows no pickup, so it says what it left out.
  assert.deepEqual(parseOrder("diambil 26 Desember").unread, [{ text: "diambil 26 Desember", reason: "number" }]);
  const typed = readAll("10 risol @5rb");
  setPickup(typed, { date: "2026-12-30", time: "", source: null });
  assert.deepEqual(unread(readChat(typed, "10 risol @5rb\ndiambil 26 Desember ya", { now: THURSDAY })), ["diambil 26 Desember"]);
  const asked = read("diambil 26 Desember?");
  assert.deepEqual([goods(asked), unread(asked), pickupHint(asked)], [[RISOL], [], unclear("diambil 26 Desember?")]);
  const two = read("diambil 26 Desember atau 27 Desember");
  assert.deepEqual([goods(two), unread(two), pickupHint(two)], [[RISOL], [], unclear("diambil 26 Desember atau 27 Desember")]);
  const party = read("acara 26 Desember");
  assert.deepEqual([goods(party), unread(party)], [[RISOL], ["acara 26 Desember"]]);
});

test("a request behind the pickup is shown", () => {
  for (const [line, expected] of Object.entries({
    "diambil Rabu jam 9, tambah ya": "tambah ya", "diambil Rabu jam 9. Nambah dong": "Nambah dong", "diambil Rabu jam 9, minta yang pedas ya, makasih": "minta yang pedas ya",
    "diambil Rabu jam 9, ganti yang pedas ya": "ganti yang pedas ya", "diambil Rabu jam 9, batal ya": "batal ya", "diambil Rabu jam 9, ga jadi ya": "ga jadi ya",
    "diambil Rabu jam 9, gak jadi deh": "gak jadi deh", "diambil Rabu jam 9, kurangin ya": "kurangin ya", "tambah ya, diambil Rabu jam 9": "tambah ya",
    "diambil Rabu, tambah ya": "tambah ya", "diambil Rabu tambah ya": "diambil Rabu tambah ya", "diambil 26 Desember, tambah ya": "tambah ya",
    "diambil minggu depan, tambah ya": "tambah ya", "diambil jam 9 ya kak, tambah ya": "tambah ya",
  })) {
    const order = read(line);
    assert.deepEqual([unread(order), goods(order)], [[expected], [RISOL]], line);
    assert.equal(describeProblems(order), "Cek dulu: 1 tulisan belum kebaca.", line);
  }
  // Read as goods, or no request at all: nothing is left to show.
  assert.deepEqual(unread(read("diambil Rabu jam 9, tambah 5 lemper 3rb")), []);
  for (const line of ["diambil Rabu jam 9, tolong ya, makasih", "minta diantar Rabu ya", "minta tolong dikirim Rabu jam 9 ya"]) assert.deepEqual(unread(read(line)), [], line);
});

test("a time without a day is filled in, and the hint says that the day was not mentioned", () => {
  for (const [line, time] of [["diambil jam 9 ya kak", "jam 9"], ["diambil jam 9", "jam 9"], ["kirim jam 10.30 ya", "jam 10.30"], ["buat jam 3 sore", "jam 3 sore"],
    ["diambil sebelum jam 9 ya", "sebelum jam 9"], ["diambil sore ya", "sore"]]) {
    const order = read(line);
    assert.deepEqual([order.pickup?.date, order.pickup?.time, pickupHint(order)], ["", time, noDay(line)], line);
    assert.deepEqual([unread(order), describeProblems(order)], [[], ""], line);
  }
});

test("a time that is not clear is quoted, not filled in", () => {
  for (const line of ["diambil jam 9?", "bisa diambil jam 9 ga kak?", "diambil jam 9 atau jam 10"]) {
    const order = read(line);
    assert.deepEqual([order.pickup, pickupHint(order), unread(order)], [null, noDay(line), []], line);
  }
  assert.equal(pickupHint(read("diambil jam 9\neh jam 10 aja")), noDay("diambil jam 9", "eh jam 10 aja"));
  assert.deepEqual(pickupHint(read("diambil jam 9 ya\nacara Sabtu 26/12")), unclear("diambil jam 9 ya")); // a day is mentioned, but which one is it?
  // Not about a pickup, or it does name the day.
  for (const line of ["buka jam 9?", "transfer jam 9 ya", "bayar pas diambil jam 9", "diambil jam 9 malam ini"]) {
    const order = read(line);
    assert.deepEqual([order.pickup, pickupHint(order), unread(order)], [null, "", [line]], line);
  }
  assert.deepEqual(unread(read("diambil jam 9 di Jl Mawar 5")), ["diambil jam 9 di Jl Mawar 5"]);
});

test("the day and the time on two lines belong together", () => {
  const order = read("diambil Rabu ya\ndiambil jam 9 ya");
  assert.deepEqual([order.pickup?.date, order.pickup?.time, unread(order), pickupHint(order)], ["2026-12-30", "jam 9", [], ""]);
});

test("filling in the day keeps the time, and the hint goes until the day is emptied", () => {
  let order = read("diambil jam 9 ya kak");
  setPickup(order, { date: "", time: "jam 10", source: null });
  assert.equal(pickupHint(order), noDay("diambil jam 9 ya kak"));
  setPickup(order, { date: "2026-12-30", time: "jam 10", source: null });
  assert.equal(pickupHint(order), "");
  order = readChat(order, `${order.text}\n1 teh 3rb`, { now: THURSDAY });
  assert.deepEqual([order.pickup.time, unread(order), pickupHint(order)], ["jam 10", [], ""]);
  setPickup(order, { date: "", time: "jam 10", source: null });
  assert.equal(pickupHint(order), noDay("diambil jam 9 ya kak"));
});

test("days without a date get the hint, and are no item", () => {
  for (const line of ["diambil akhir bulan ya kak", "diambil 2 minggu lagi", "diambil dua minggu lagi ya", "diambil seminggu lagi", "diambil 3 hari lagi",
    "diambil bulan depan", "buat awal bulan", "diambil akhir bulan jam 9", "diambil minggu ke 2"]) {
    const order = read(line);
    assert.deepEqual([order.pickup, pickupHint(order), goods(order), unread(order)], [null, unclear(line), [RISOL], []], line);
  }
  const more = read("diambil 2 minggu lagi, sama 3 lemper 4rb");
  assert.deepEqual([goods(more), unread(more)], [[RISOL, [3, "lemper", 4_000]], []]);
  assert.equal(pickupHint(read("aku transfer akhir bulan")), "");
  assert.equal(read("diambil Rabu jam 9\nbayarnya akhir bulan ya").pickup?.date, "2026-12-30");
});

test("orders kept by v0.2.1 open in this version", () => {
  // As v0.2.1 stored it: the date as an item, the time as unread.
  const text = "10 risol @5rb\ndiambil 26 Desember jam 9";
  const base = { key: "", unit: "", basis: "each", basisIsClear: true, question: null, fromMemory: false, isManual: false };
  const rows = [
    { ...base, key: "1|10 risol @5rb|risol", source: "10 risol @5rb", name: "risol", qty: 10, price: 5_000 },
    { ...base, key: "1|diambil 26 Desember|diambil Desember", source: "diambil 26 Desember", name: "diambil Desember", qty: 26, price: null, basisIsClear: false },
  ];
  const old = {
    text, sender: null, senders: [], rows, unread: [{ text: "jam 9", reason: "number", key: "1|unread|jam 9" }], shipping: null, discount: null, deposit: null,
    statedTotals: [], buyer: "Rina", isBuyerTyped: true, ignored: [], pickup: { date: "2026-12-26", time: "jam 9", source: "diambil 26 Desember jam 9" }, pastedOn: "2026-12-24",
  };
  const kept = createSavedOrder({ getItem: () => JSON.stringify(old), setItem() {}, removeItem() {} }, "").load();
  const [entry] = addEntry([], { ...createOrder(), ...old }, { id: "a", addedAt: 1 });
  assert.equal(describeEntry(entry).problem.includes("tulisan"), false);
  for (const order of [readChat(kept, kept.text, { now: THURSDAY }), readChat(openEntry(entry), text, { now: THURSDAY })]) {
    assert.deepEqual([goods(order), unread(order), order.pickup, order.buyer, describeProblems(order)], [[RISOL], [], old.pickup, "Rina", ""]);
  }
  // Out of the list on the phone it comes without the false item, and with the same total.
  const stored = (order) => createListStore({ getItem: (key) => (key === "chat-receipt.list" ? JSON.stringify([{ ...entry, order }]) : null) }).read().entries;
  const [clean] = stored(entry.order);
  assert.deepEqual([describeEntry(clean).items, describeEntry(clean).problem, describeEntry(clean).total], ["10 risol", "", 50_000]);
  assert.deepEqual(itemsToPrepare([clean]), [{ text: "10 risol" }]);
  assert.deepEqual([goods(openEntry(clean)), unread(openEntry(clean))], [[RISOL], []]);
  // What the seller gave a price or another name stays, and so does the row when the day is nowhere else.
  for (const change of [{ price: 2_000 }, { name: "kue" }, { isManual: true }]) {
    assert.equal(stored({ ...entry.order, rows: [rows[0], { ...rows[1], ...change }] })[0].order.rows.length, 2, JSON.stringify(change));
  }
  assert.equal(stored({ ...entry.order, pickup: null })[0].order.rows.length, 2);
  const jam = { ...old, text: "10 risol @5rb\ndiambil jam 9 ya kak", rows: [rows[0]], pickup: null, unread: [{ text: "diambil jam 9 ya kak", reason: "number", key: "1|unread|diambil jam 9 ya kak" }] };
  const [noDate] = addEntry([], { ...createOrder(), ...jam }, { id: "b", addedAt: 1 });
  const facts = describeEntry(noDate);
  assert.deepEqual([unread(openEntry(noDate)), pickupHint(openEntry(noDate))], [[], noDay("diambil jam 9 ya kak")]);
  assert.deepEqual([facts.problem, facts.pickupHint], ["", noDay("diambil jam 9 ya kak")]);
});

test("one long line is read quickly, with and without commas", () => {
  const start = performance.now();
  for (const words of ["diambil 26 Desember ", "diambil 26 Desember, ", "diambil jam 9 ", "diambil jam 9, tambah ya, ", "diambil 2 minggu lagi ", "2 risol 5rb buat 26 des "]) {
    pickupHint(readAll(words.repeat(Math.ceil(20_000 / words.length))));
  }
  assert.ok(performance.now() - start < 12_000, `${performance.now() - start} ms`);
});
