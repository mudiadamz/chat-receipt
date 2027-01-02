// What the page says about a pickup line: nothing when it was understood, a calm hint when its day is not clear.
import { test } from "node:test";
import assert from "node:assert/strict";
import { listText } from "../src/list-text.js";
import { addEntry, describeEntry, openEntry } from "../src/order-list.js";
import { createOrder, describeProblems, readChat, setPickup } from "../src/order-state.js";
import { hasPickupLine, pickupHint } from "../src/pickup-hint.js";
import { buildReceipt, receiptText } from "../src/receipt.js";

const THURSDAY = new Date(2026, 11, 24, 10, 0);
const SATURDAY = new Date(2026, 11, 26, 10, 0);
const ORDER = "10 risol @5rb";
const read = (line, { now = THURSDAY, ...options } = {}) => readChat(createOrder(), `${ORDER}\n${line}`, { now, ...options });
const unread = (order) => order.unread.map(({ text }) => text);
const hint = (line, options) => pickupHint(read(line, options));
const quoted = (...quotes) => `Tanggalnya belum jelas: ${quotes.map((quote) => `“${quote}”`).join(" dan ")}.`;

test("a pickup line that was understood is not unread", () => {
  for (const line of [
    "diambil Rabu jam 9 ya kak", "Diambil Rabu jam 9", "pesanannya diambil hari Rabu jam 9 pagi ya", "diambil Rabu, 30/12, jam 10.30 ya kak",
    "aku ambil besok jam 9 ya, makasih", "diambil Rabu jam 9 terima kasih", "besok jam 9 ya kak", "diambil Rabu jam 9 ya\njadi diambil Rabu jam 9 ya kak",
  ]) {
    const order = read(line);
    assert.ok(order.pickup?.date, line);
    assert.deepEqual([unread(order), describeProblems(order), pickupHint(order)], [[], "", ""], line);
  }
});

test("on the line of the item, or alone in the chat, it is understood too", () => {
  const order = readChat(createOrder(), "10 risol @5rb, diambil Rabu jam 9 ya kak", { now: THURSDAY });
  assert.deepEqual([order.pickup.date, unread(order), order.rows.length], ["2026-12-30", [], 1]);
  const alone = readChat(createOrder(), "diambil Rabu jam 9 ya kak", { now: THURSDAY });
  assert.deepEqual([alone.pickup.date, unread(alone), hasPickupLine(alone)], ["2026-12-30", [], true]);
  assert.equal(hasPickupLine(readChat(createOrder(), "halo kak", { now: THURSDAY })), false);
});

test("of a line that is partly understood, the rest is still shown", () => {
  const cases = {
    "diambil Rabu jam 9, sama tambah lemper ya": ["sama tambah lemper ya"],
    "tambah lemper ya, diambil Rabu jam 9": ["tambah lemper ya"],
    "diambil Rabu jam 9, transfer 50rb ya": ["transfer 50rb ya"],
    // Without a comma nobody knows where the other part starts, so all of it.
    "diambil Rabu jam 9 sama tambah lemper ya": ["diambil Rabu jam 9 sama tambah lemper ya"],
    "diambil Rabu jam 9 tambah ya": ["diambil Rabu jam 9 tambah ya"],
    "diambil Rabu jam 9 di Jl Mawar 5": ["diambil Rabu jam 9 di Jl Mawar 5"],
    "diambil Rabu jam 9 2": ["diambil Rabu jam 9 2"],
  };
  for (const [line, expected] of Object.entries(cases)) {
    const order = read(line);
    assert.deepEqual([unread(order), order.pickup.date], [expected, "2026-12-30"], line);
    assert.match(describeProblems(order), /1 tulisan belum kebaca/, line);
  }
  // Without a number left it is a name, so the page asks for its price next.
  assert.equal(read("diambil Rabu jam 9, sama tambah lemper ya").unread[0].reason, "no_number");
  assert.equal(read("diambil Rabu jam 9, sama tambah 5 lemper ya").rows[1].name, "lemper");
});

test("a pickup line without a clear day is quoted, and blocks nothing", () => {
  for (const line of [
    "diambil minggu depan ya kak", "bisa diambil besok?", "bisa diambil besok jam 9 ga kak?", "diambil besok atau lusa ya", "diambil besok jam 9 atau lusa jam 10",
    "kalau bisa diambil besok jam 9", "diambil malam Minggu jam 7", "diambil Jumat 26/12", "diambil Kamis ya", "buat minggu ini", "diambil 31/11",
  ]) {
    const order = read(line);
    assert.deepEqual([order.pickup, pickupHint(order), unread(order), describeProblems(order)], [null, quoted(line), [], ""], line);
  }
  assert.equal(hint("diambil Sabtu ya", { now: SATURDAY }), quoted("diambil Sabtu ya"));
  assert.equal(hint("diambil besok jam 9\neh lusa aja ya"), quoted("diambil besok jam 9", "eh lusa aja ya"));
  assert.equal(hint("diambil besok jam 9\neh jam 10 aja"), quoted("diambil besok jam 9", "eh jam 10 aja"));
});

test("only the words about the pickup are quoted", () => {
  assert.equal(hint("3 lemper 4rb, diambil minggu depan ya kak, makasih"), quoted("diambil minggu depan ya kak"));
  assert.equal(hint("diambil besok jam 10.30, atau lusa ya. Makasih"), quoted("diambil besok jam 10.30, atau lusa ya"));
  const long = hint(`diambil minggu depan ${"kalau tidak hujan ".repeat(30)}`);
  assert.ok(long.length < 200 && long.includes("…"), long);
});

test("no hint for a line that is about something else", () => {
  for (const line of [
    "makasih ya", "minggu depan aku transfer ya", "transfer besok atau lusa?", "acara Sabtu 26/12", "besok buka jam 8?", "minggu depan ada promo?",
    "ambil 1/2 kg ayam", "besok ya", "bayarnya pas diambil minggu depan",
  ]) assert.equal(hint(line), "", line);
  assert.equal(pickupHint(createOrder()), "");
});

test("an unclear line that says more is still shown as unread, also after the date is filled in", () => {
  for (const [line, expected] of [
    ["diambil minggu depan jam 9, sama tambah lemper ya", "sama tambah lemper ya"],
    ["diambil Rabu atau Kamis jam 9 sama 2 lemper", "diambil Rabu atau Kamis jam 9 sama 2 lemper"],
    ["batal diambil besok jam 9", "batal diambil besok jam 9"],
    ["ga jadi diambil besok jam 9", "ga jadi diambil besok jam 9"],
  ]) {
    const order = read(line);
    assert.notEqual(pickupHint(order), "", line);
    if (order.rows.length === 1) assert.deepEqual(unread(order), [expected], line);
    setPickup(order, { date: "2026-12-30", time: "", source: null });
    if (order.rows.length === 1) assert.deepEqual(unread(readChat(order, order.text, { now: THURSDAY })), [expected], line);
  }
});

test("the hint goes when the seller fills in the date, not with only a time, and is back when it is emptied", () => {
  let order = read("diambil minggu depan jam 9 ya kak");
  const text = quoted("diambil minggu depan jam 9 ya kak");
  setPickup(order, { date: "", time: "sore", source: null });
  assert.equal(pickupHint(order), text);
  setPickup(order, { date: "2027-01-03", time: "jam 9", source: null });
  assert.equal(pickupHint(order), "");
  order = readChat(order, `${order.text}\n1 teh 3rb`, { now: THURSDAY });
  assert.deepEqual([pickupHint(order), unread(order), order.pickup.date], ["", [], "2027-01-03"]);
  setPickup(order, null);
  assert.equal(pickupHint(order), text);
});

test("a clear day that the seller took away or changed needs no hint", () => {
  const order = read("diambil Rabu jam 9 ya kak");
  setPickup(order, null);
  const again = readChat(order, `${order.text}\n1 teh 3rb`, { now: THURSDAY });
  assert.deepEqual([again.pickup, pickupHint(again), unread(again)], [null, "", []]);
});

test("another day that is written after the seller filled one in is not hidden", () => {
  const order = read("makasih ya");
  setPickup(order, { date: "2026-12-30", time: "jam 9", source: null });
  for (const line of ["diambil Jumat jam 10 ya", "diambil Jumat atau Sabtu jam 10 ya"]) {
    const later = readChat(order, `${order.text}\n${line}`, { now: THURSDAY });
    assert.deepEqual([later.pickup.date, unread(later)], ["2026-12-30", [line]], line);
  }
  assert.deepEqual(unread(readChat(order, `${order.text}\ndiambil Rabu jam 9 ya`, { now: THURSDAY })), []);
});

test("besok, written under a chat from an earlier day, is asked", () => {
  const old = readChat(createOrder(), ORDER, { now: THURSDAY });
  const order = readChat(old, `${ORDER}\ndiambil besok jam 9`, { now: SATURDAY });
  assert.deepEqual([order.pickup, pickupHint(order), unread(order)], [null, quoted("diambil besok jam 9"), []]);
});

test("with several people, only the chosen one is quoted", () => {
  const chat = "[24/12 09.05] Rina: 10 risol @5rb\n[24/12 09.06] Rina: diambil minggu depan ya\n[24/12 09.07] Sari: 2 teh 3rb\n[24/12 09.08] Sari: diambil lusa jam 9";
  const order = readChat(createOrder(), chat, { now: THURSDAY });
  assert.equal(pickupHint(order), ""); // first: whose order is it?
  assert.equal(pickupHint(readChat(order, chat, { sender: "Rina", now: THURSDAY })), quoted("diambil minggu depan ya"));
  const sari = readChat(order, chat, { sender: "Sari", now: THURSDAY });
  assert.deepEqual([pickupHint(sari), unread(sari), sari.pickup.date], ["", [], "2026-12-26"]);
});

test("the list says the same, and an order kept by an older version too", () => {
  const listOf = (order) => addEntry([], order, { id: "a", addedAt: 1 });
  const unclear = listOf(read("diambil minggu depan jam 9 ya kak"));
  const facts = describeEntry(unclear[0]);
  assert.deepEqual([facts.problem, facts.pickupHint], ["", quoted("diambil minggu depan jam 9 ya kak")]);
  assert.deepEqual(describeEntry(listOf(read("diambil Rabu jam 9 ya kak"))[0]).pickupHint, "");
  assert.match(describeEntry(listOf(read("diambil Rabu jam 9, sama tambah lemper ya"))[0]).problem, /1 tulisan belum kebaca/);
  assert.equal(pickupHint(openEntry(unclear[0])), facts.pickupHint);
  // v0.2.1 kept these lines as unread.
  const old = structuredClone(unclear[0]);
  old.order.unread = [{ text: "diambil minggu depan jam 9 ya kak", reason: "number", key: "1|unread|diambil minggu depan jam 9 ya kak" }];
  assert.deepEqual([describeEntry(old).problem, describeEntry(old).pickupHint], ["", facts.pickupHint]);
});

test("nothing about it is in the receipt, its text or the copied list", () => {
  const order = read("diambil minggu depan ya kak");
  const plain = readChat(createOrder(), ORDER, { now: THURSDAY });
  const receipt = (from) => buildReceipt(from, { shop: "Dapur Sari", buyer: "Rina", date: THURSDAY });
  assert.deepEqual(receipt(order), receipt(plain));
  assert.equal(receiptText(receipt(order)), receiptText(receipt(plain)));
  assert.doesNotMatch(listText(addEntry([], order, { id: "a", addedAt: 1 }), THURSDAY), /belum jelas|minggu depan/);
});

test("a very long chat is read quickly", () => {
  const start = performance.now();
  pickupHint(read("diambil minggu depan jam 9, ".repeat(700)));
  read("diambil minggu depan jam 9 ya\n".repeat(700));
  // On one line without a comma, reading the whole line again for every day took 9 seconds.
  read("diambil besok jam 9 ".repeat(1_000));
  read("besok jam 9 jam 10 ".repeat(1_000));
  assert.ok(performance.now() - start < 5_000);
});

test("apa between two days is read like atau, and shown once", () => {
  const FRIDAY = new Date(2026, 11, 25, 10, 0);
  for (const line of [
    "diambilnya sabtu apa minggu ya", "Diambil Sabtu apa Minggu?", "diambil besok apa lusa ya kak", "diambil hari Sabtu apa hari Minggu", "diambil besok jam 9 apa lusa jam 10",
    "diambil 26 Desember apa 27 Desember", "diambil 26/12 apa 27/12 ya", "bisa diambil sabtu apa minggu ga kak?", "diambil besok apa minggu depan ya", "diambil sabtu, apa minggu ya",
    "diambil besok apa sabtu ya", // the same day on a Friday, but still a question
  ]) {
    const order = read(line, { now: FRIDAY });
    assert.deepEqual([order.pickup, pickupHint(order), unread(order), order.rows.length], [null, quoted(line), [], 1], line);
    const other = read(line.replace("apa", "atau"), { now: FRIDAY });
    assert.deepEqual([other.pickup, pickupHint(other), unread(other)], [null, quoted(line.replace("apa", "atau")), []], line);
  }
});

test("apa anywhere else is no atau, and goods next to it stay in sight", () => {
  for (const [line, date, expected, isQuoted] of [
    ["diambilnya sabtu bisa apa nggak", undefined, [], true], ["diambilnya sabtu apa nggak ya", undefined, ["diambilnya sabtu apa nggak ya"], true],
    ["diambilnya sabtu, ada apa aja", "2026-12-26", [], false], ["diambilnya sabtu, minggu ini ada apa", undefined, ["minggu ini ada apa"], true],
    ["diambilnya sabtu minggu apa", undefined, ["diambilnya sabtu minggu apa"], true], ["diambilnya apa sabtu", undefined, ["diambilnya apa sabtu"], false],
    ["diambilnya sabtu apa minggu ini ada promo", undefined, ["diambilnya sabtu apa minggu ini ada promo"], true],
    ["ada apa aja", undefined, [], false], ["minggu ini ada apa", undefined, ["minggu ini ada apa"], false], ["sabtu bisa apa nggak", undefined, [], false],
    ["acaranya sabtu apa minggu ya", undefined, ["acaranya sabtu apa minggu ya"], false], ["sabtu apa minggu ya", undefined, ["sabtu apa minggu ya"], false],
  ]) {
    const order = read(line);
    assert.deepEqual([order.pickup?.date, unread(order), pickupHint(order)], [date, expected, isQuoted ? quoted(line) : ""], line);
  }
  for (const line of ["diambilnya sabtu apa minggu sama 2 lemper", "diambilnya sabtu apa minggu sama lemper ya", "diambilnya sabtu apa minggu tambah ya", "2 lemper diambilnya sabtu apa minggu"]) {
    const order = read(line);
    assert.ok(order.rows.some(({ name }) => name.includes("lemper")) || unread(order).includes(line), `${line}: ${unread(order)}`);
  }
  assert.deepEqual(unread(read("diambilnya sabtu apa minggu, sama tambah lemper ya")), ["sama tambah lemper ya"]);
  const two = read("diambilnya sabtu apa minggu, 2 lemper 4rb");
  assert.deepEqual([two.rows[1].name, two.rows[1].qty, unread(two)], ["lemper", 2, []]);
});

test("a day that is past is called past, not unclear, and is not put a year ahead", () => {
  const MONDAY = new Date(2026, 11, 28, 10, 0);
  const past = (quote) => `Tanggalnya sudah lewat: “${quote}”.`;
  for (const line of ["diambil 26 Desember", "diambil 27 Desember ya kak", "diambil 26/12 jam 9", "diambil Sabtu 26 Desember", "diambil 26 Desember?", "diambil 26 Desember atau 27 Desember", "diambil 26 Desember apa 27 Desember"]) {
    const order = read(line, { now: MONDAY });
    assert.deepEqual([order.pickup, pickupHint(order), unread(order), describeProblems(order)], [null, past(line), [], ""], line);
  }
  assert.equal(hint("diambil 26 Desember\ntransfer besok ya", { now: MONDAY }), past("diambil 26 Desember"));
  for (const [line, date] of [["diambil 28 Desember", "2026-12-28"], ["diambil 29 Desember", "2026-12-29"], ["diambil 2 Januari", "2027-01-02"], ["diambil 2/1", "2027-01-02"], ["diambil hari ini", "2026-12-28"]]) {
    const order = read(line, { now: new Date(2026, 11, 28, 23, 59) });
    assert.deepEqual([order.pickup?.date, pickupHint(order)], [date, ""], line);
  }
  // One day that is still to come, a weekday that does not fit, or "tgl 26" without a month: not clear, as before.
  for (const line of ["diambil 26 Desember atau 29 Desember", "diambil Jumat 26/12", "diambil tgl 26", "diambil 31/11"]) assert.equal(hint(line, { now: MONDAY }), quoted(line), line);
  assert.equal(hint("diambil 26 Desember\neh 29 Desember aja", { now: MONDAY }), quoted("diambil 26 Desember", "eh 29 Desember aja"));
  // A copied message counts from its own day.
  const copied = readChat(createOrder(), "[24/12 09.05] Rina: 10 risol @5rb\n[24/12 09.06] Rina: diambil 26 Desember", { now: MONDAY });
  assert.deepEqual([copied.pickup?.date, pickupHint(copied)], ["2026-12-26", ""]);
});

test("early in the year, a day late in the last year is past, not almost a year ahead", () => {
  const JANUARY = new Date(2027, 0, 2, 10, 0);
  const past = (quote) => `Tanggalnya sudah lewat: “${quote}”.`;
  for (const line of ["diambil 31 Desember", "diambil 28 Desember", "diambil 28 des jam 9 ya", "diambil 28/12", "diambil Senin 28 Desember", "diambil 28 Desember atau 29 Desember", "diambil 1 Januari",
    "diambil 10 November", "diambil 3 November", "diambil 3/11"]) {
    const order = read(line, { now: JANUARY });
    assert.deepEqual([order.pickup, pickupHint(order), unread(order), order.rows.length], [null, past(line), [], 1], line);
  }
  const dateOf = (line, now) => read(line, { now }).pickup?.date;
  for (const [line, now, date] of [
    ["diambil 2 Januari", JANUARY, "2027-01-02"], ["diambil 5 Januari", JANUARY, "2027-01-05"], ["diambil 5/1", JANUARY, "2027-01-05"],
    ["diambil 28 Desember 2027", JANUARY, "2027-12-28"], ["diambil 28/12/2027", JANUARY, "2027-12-28"],
    ["diambil 2 Januari", new Date(2026, 11, 28), "2027-01-02"], ["diambil 28 Desember", new Date(2026, 11, 28), "2026-12-28"],
    // Last year's 3 November is 60 days back, and past. From 61 days back it is an order far ahead.
    ["diambil 3 November", JANUARY, undefined], ["diambil 2 November", JANUARY, "2027-11-02"], ["diambil 2/11", JANUARY, "2027-11-02"],
    ["diambil 1 Oktober", JANUARY, "2027-10-01"], ["diambil 17 Agustus", JANUARY, "2027-08-17"], ["diambil 6 Juli", JANUARY, "2027-07-06"],
    ["diambil 31 Desember", new Date(2027, 2, 1), undefined], ["diambil 31 Desember", new Date(2027, 2, 2), "2027-12-31"],
    ["diambil 29 Februari", new Date(2028, 0, 2), "2028-02-29"], ["diambil 29 Februari", new Date(2028, 11, 28), undefined],
    ["diambil 29 Februari", JANUARY, undefined], ["diambil 31 Desember", new Date(2028, 1, 29), undefined], ["diambil 30 Desember", new Date(2028, 1, 29), "2028-12-30"],
  ]) assert.equal(dateOf(line, now), date, `${line} on ${now.toDateString()}`);
  // A day that does not exist this year, or a weekday of the other year, is not clear.
  for (const line of ["diambil 29 Februari", "diambil 29/2", "diambil Selasa 28 Desember"]) assert.equal(hint(line, { now: JANUARY }), quoted(line), line);
  assert.equal(hint("diambil 31 Desember", { now: new Date(2028, 1, 29) }), past("diambil 31 Desember"));
});
