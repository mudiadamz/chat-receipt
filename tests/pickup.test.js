// When an order is picked up: only read when it is clear, and kept as a real date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOrder, readChat } from "../src/order-state.js";
import { coversLine, formatPickup, readPickup } from "../src/pickup.js";

const WEDNESDAY = new Date(2026, 11, 23, 15, 0);
const at = (text, options = {}) => {
  const pickup = readPickup(text, { now: WEDNESDAY, ...options });
  return pickup && [pickup.date, pickup.time];
};

test("a clear day and time are read", () => {
  const cases = {
    "diambil besok jam 9": ["2026-12-24", "jam 9"],
    "Sabtu 26/12": ["2026-12-26", ""],
    "2 risol 5rb\ndiambil hari Sabtu jam 10.30 ya kak": ["2026-12-26", "jam 10.30"],
    "2 risol 5rb buat besok pagi": ["2026-12-24", "pagi"],
    "diambil lusa": ["2026-12-25", ""],
    "ambilnya nanti sore": ["2026-12-23", "sore"],
    "diantar jam 3 sore besok": ["2026-12-24", "jam 3 sore"],
    "diambil tgl 26": ["2026-12-26", ""],
    "diambil 5 Januari": ["2027-01-05", ""],
    "diambil Sabtu, 26 Desember 2026, sebelum jam 9": ["2026-12-26", "sebelum jam 9"],
    "besok jam 9 ya kak": ["2026-12-24", "jam 9"],
    "2 risol 5rb, diambil besok jam 9": ["2026-12-24", "jam 9"],
  };
  for (const [text, expected] of Object.entries(cases)) assert.deepEqual(at(text), expected, text);
});

test("anything unclear stays empty", () => {
  for (const text of [
    "", "2 risol 5rb", "besok ya", "sabtu", "besok aku transfer", "transfer besok jam 9", "bisa diambil besok jam 9?", "diambil besok atau lusa",
    "kalau besok hujan diambil lusa", "diambil jam 9", "diambil Rabu", "diambil Sabtu depan", "diambil minggu depan", "diambil minggu ini",
    "diambil malam minggu", "diambil Jumat 26/12", "diambil 26/13", "diambil 22/12", "ambil 1/2 kg ayam", "ambil 1/2 ayam", "sabtu 1/2 kg ayam 40rb",
    "acara sabtu 26/12", "diambil besok jam 9\neh lusa aja ya", "diambil besok jam 9\neh jam 10 aja", "jangan diambil besok", "diambil 31/11",
  ]) assert.equal(at(text), null, text);
});

test("in a copied chat, besok counts from the day of the message", () => {
  assert.deepEqual(at("[21/12 14.05] Rina: 2 risol 5rb\n[21/12 14.06] Rina: diambil besok jam 9"), ["2026-12-22", "jam 9"]);
  assert.deepEqual(at("[14:05, 12/21/2026] Rina: diambil besok jam 9"), ["2026-12-22", "jam 9"]);
  assert.deepEqual(at("20/12/26 14.05 - Rina: diambil Sabtu"), ["2026-12-26", ""]);
  // 11/12 or 12/11: both can be, so the day is not known.
  assert.equal(at("[11/12 14.05] Rina: diambil besok", { now: new Date(2026, 11, 13) }), null);
  assert.equal(at("[14.05] Rina: diambil besok"), null);
});

test("only the chosen person counts", () => {
  const chat = "[23/12 14.05] Rina: diambil besok jam 9\n[23/12 14.06] Sari: diambil lusa";
  assert.equal(at(chat), null);
  assert.deepEqual(at(chat, { sender: "Sari" }), ["2026-12-25", ""]);
});

test("the real date stays when the chat is read again on a later day", () => {
  const first = readChat(createOrder(), "2 risol 5rb\ndiambil besok jam 9", { now: WEDNESDAY });
  assert.equal(first.pickup.date, "2026-12-24");
  const later = new Date(2026, 11, 26);
  assert.equal(readChat(first, first.text, { now: later }).pickup.date, "2026-12-24");
  assert.equal(readChat(first, `${first.text}\n1 teh 3rb`, { now: later }).pickup.date, "2026-12-24");
  // Written under a chat from an earlier day: from which day does it count?
  const old = readChat(createOrder(), "2 risol 5rb", { now: WEDNESDAY });
  assert.equal(readChat(old, "2 risol 5rb\ndiambil besok", { now: later }).pickup, null);
});

test("typed by hand it stays, until the next buyer", () => {
  const order = readChat(createOrder(), "2 risol 5rb\ndiambil besok jam 9", { now: WEDNESDAY });
  order.pickup = { date: "2026-12-30", time: "sore", source: null };
  assert.equal(readChat(order, `${order.text}\n1 teh 3rb`, { now: WEDNESDAY }).pickup.date, "2026-12-30");
  assert.equal(readChat(order, "halo, pesan 1 bolu pandan 40rb", { now: WEDNESDAY }).pickup, null);
});

test("the day is written so that it is still right later", () => {
  const pickup = { date: "2026-12-24", time: "jam 9", source: null };
  assert.equal(formatPickup(pickup), "Kamis 24 Des 2026, jam 9");
  assert.equal(formatPickup(pickup, WEDNESDAY), "besok, Kamis 24 Des, jam 9");
  assert.equal(formatPickup(pickup, new Date(2026, 11, 24)), "hari ini, Kamis 24 Des, jam 9");
  assert.equal(formatPickup(pickup, new Date(2026, 11, 25)), "kemarin, Kamis 24 Des, jam 9");
  assert.equal(formatPickup({ date: "2027-01-05", time: "", source: null }, WEDNESDAY), "Selasa 5 Jan 2027");
  assert.equal(formatPickup({ date: "", time: "jam 9", source: null }, WEDNESDAY), "jam 9, tanggalnya belum diisi");
  assert.equal(formatPickup(null, WEDNESDAY), "");
});

test("an unread line that says only the pickup time is not an open question", () => {
  const pickup = readPickup("diambil besok jam 9 ya kak", { now: WEDNESDAY });
  assert.equal(coversLine(pickup, "diambil besok jam 9 ya kak"), true);
  assert.equal(coversLine(pickup, "diambil besok jam 9 di Jl Mawar 5"), false);
  assert.equal(coversLine(pickup, "diambil besok jam 9 sama risol mayo"), false);
  assert.equal(coversLine({ date: "2026-12-24", time: "jam 9", source: null }, "diambil besok jam 9"), false);
  assert.equal(coversLine(null, "diambil besok jam 9"), false);
});
