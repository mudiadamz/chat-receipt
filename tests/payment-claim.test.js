// What a buyer says about payment is shown to the seller, and never counted as money by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createListStore } from "../src/list-store.js";
import { describePayment, listText, paymentHint } from "../src/list-text.js";
import { addEntry, describeEntry, openEntry, setPayment, sumUp, updateEntry } from "../src/order-list.js";
import { confirmDeposit, createFee, createOrder, describeClaim, describeProblems, readChat, summarize } from "../src/order-state.js";
import { buildReceipt, claimHint, receiptText } from "../src/receipt.js";
import { createSavedOrder } from "../src/saved-order.js";

const NOW = new Date(2026, 11, 23, 15, 0);
const read = (text, options) => readChat(createOrder(), text, { now: NOW, ...options });
const listOf = (order, id = "1") => addEntry([], order, { id, addedAt: Number(id) });
const facts = (entries, i = 0) => describeEntry(entries[i]);
const receiptOf = (order) => receiptText(buildReceipt(order, { shop: "", buyer: "", date: NOW }));
const JOINS = [", ", "\n", " "]; // behind the order, on its own line, or without any mark

/** [what the page says, the button it asks for, the amount that is filled in] */
const claimOf = (order) => {
  const claim = describeClaim(order);
  return claim && [claim.text, claim.payment, claim.amount];
};

test("a buyer who says it is paid is quoted, and nothing is counted", () => {
  const wordings = {
    lunas: ["sudah lunas ya kak", "udah lunas", "udh lunas ya", "sdh lunas kak", "lunas ya kak", "LUNAS", "udah aku lunasin ya", "udah dilunasin", "ini udah lunas semua ya"],
    bayar: ["sudah bayar", "udah aku bayar ya kak", "sudah dibayar kak"],
    transfer: ["udah transfer", "sdh tf", "udh trf ya kak", "barusan aku transfer ya", "udah ditransfer kak, makasih", "transfernya udah ya kak"],
  };
  for (const [word, texts] of Object.entries(wordings)) {
    for (const text of texts) {
      for (const join of JOINS) {
        const order = read(`10 risol 6rb${join}${text}`);
        assert.deepEqual(claimOf(order), [`Pembeli bilang sudah ${word}`, "paid", null], text);
        const { payment, moneyIn, toCome, total } = facts(listOf(order));
        assert.deepEqual([payment, moneyIn, toCome, total], ["none", 0, 60_000, 60_000], text);
        assert.equal(describeProblems(order), "", text);
      }
    }
  }
});

test("part of the money: the amount is named, and the DP button is the one to tap", () => {
  for (const text of ["udah aku transfer 30rb", "udah tf 30rb ya kak", "sudah bayar 30rb", "30rb udah aku transfer ya", "udah transfer ke bca 30rb ya"]) {
    for (const join of [", ", "\n"]) {
      const order = read(`10 risol 6rb${join}${text}`);
      const word = text.includes("bayar") ? "bayar" : "transfer";
      assert.deepEqual(claimOf(order), [`Pembeli bilang sudah ${word} Rp 30.000`, "deposit", 30_000], text);
      assert.deepEqual([order.unread, summarize(order).total, facts(listOf(order)).moneyIn], [[], 60_000, 0], text);
    }
  }
  assert.deepEqual(claimOf(read("10 risol 6rb, udah transfer 60rb")), ["Pembeli bilang sudah transfer Rp 60.000", "paid", 60_000]);
  // Without all prices nobody knows whether 60.000 is everything.
  assert.deepEqual(claimOf(read("10 risol 6rb\n2 kopi\nudah transfer 60rb")), ["Pembeli bilang sudah transfer Rp 60.000", "deposit", 60_000]);
  // The rest of the money is all of it.
  assert.deepEqual(claimOf(read("10 risol 6rb, dp 50rb\nudah transfer sisanya 10rb ya")), ["Pembeli bilang sudah transfer sisanya Rp 10.000", "paid", null]);
});

test("a DP in the chat is not money that came in, whatever the words are", () => {
  for (const text of ["sudah dp 50rb", "udah dp 50rb ya kak", "sudah DP dulu 50rb", "udah tf dp 50rb", "dp 50rb udah ditransfer", "dp 50rb sudah masuk ya kak"]) {
    for (const join of JOINS) {
      const order = read(`10 risol 6rb${join}${text}`);
      assert.deepEqual(claimOf(order), ["Pembeli bilang sudah DP Rp 50.000", "deposit", 50_000], text);
      const { payment, moneyIn, toCome } = facts(listOf(order));
      assert.deepEqual([payment, moneyIn, toCome, order.deposit?.value], ["none", 0, 60_000, 50_000], text);
    }
  }
  assert.deepEqual(claimOf(read("10 risol 6rb, udah dp ya kak")), ["Pembeli bilang sudah DP", "deposit", null]);
  assert.deepEqual(claimOf(read("10 risol 6rb\ndp 50rb ya\nudah dp ya kak")), ["Pembeli bilang sudah DP Rp 50.000", "deposit", 50_000]);
});

test("a planned DP is no claim: it is shown as a DP that is not marked as received", () => {
  for (const text of ["dp dulu 50rb ya", "nanti dp 50rb", "bisa dp 50rb?", "DP 50rb", "udah dp 50rb belum ya"]) {
    const order = read(`10 risol 6rb\n${text}`);
    const { claim, payment, moneyIn, paymentNote } = facts(listOf(order));
    assert.deepEqual([claim, payment, moneyIn, paymentNote], [null, "none", 0, "DP 50.000 belum ditandai masuk"], text);
  }
  // First the plan, then the transfer: it was the DP that was sent.
  assert.deepEqual(claimOf(read("10 risol 6rb\ndp dulu 50rb ya\nudah aku transfer ya kak")), ["Pembeli bilang sudah transfer", "deposit", 50_000]);
});

test("questions, plans, conditions and denials are not claims", () => {
  for (const text of [
    "belum lunas", "belum bayar", "belum lunas ya kak", "nanti aku lunasin", "besok transfer", "besok aku lunasin ya", "bisa transfer?", "bisa transfer kak",
    "udah bisa bayar belum kak", "kalau udah lunas dikirim kapan", "kalo udah transfer aku kabarin", "lunas pas ambil", "lunas nanti ya", "sudah lunas belum ya",
    "udah transfer belum kak", "udah lunas?", "udah lunas ya kak?", "apa udah lunas ya", "habis transfer aku kabarin ya", "setelah lunas dikirim ya", "bayar pas ambil ya",
    "besok aku udah transfer ya", "transfer kemana kak", "dp dulu ya", "udah ya, transfer besok", "sudah boleh dibayar?", "aku mau lunasin besok", "yang udah lunas siapa aja",
  ]) {
    for (const join of [", ", "\n"]) assert.equal(claimOf(read(`10 risol 6rb${join}${text}`)), null, text);
  }
});

test("a claim next to other words is still one", () => {
  for (const [text, says] of [
    ["mau pesan 10 risol 6rb udah lunas ya kak", "lunas"], ["10 risol 6rb diambil besok udah lunas ya", "lunas"], ["10 risol 6rb\nudah lunas kak, kapan dikirim?", "lunas"],
    ["10 risol 6rb\nsudah transfer ya kak, sudah masuk belum?", "transfer"], ["10 risol 6rb\nudah lunas tapi belum dikirim ya", "lunas"], ["10 risol 6rb\nmohon dicek sudah transfer ya", "transfer"],
    ["udah lunas ya kak\n10 risol 6rb", "lunas"], ["10 risol 6rb\nudah dp 50rb\nudah lunas ya kak", "lunas"], ["10 risol 6rb\nudah lunas ya\nudah aku transfer", "lunas"],
  ]) assert.equal(claimOf(read(text))?.[0], `Pembeli bilang sudah ${says}`, text);
});

test("the seller's own words are not the buyer's", () => {
  const chat = [
    "[23/12 14.05] Rina: 10 risol 6rb", "[23/12 14.06] Dapur Sari: sudah lunas ya kak, makasih", "[23/12 14.07] Tuti: 2 kopi 5rb", "[23/12 14.08] Tuti: udah transfer ya kak",
  ].join("\n");
  assert.equal(claimOf(read(chat, { sender: "Rina" })), null);
  assert.deepEqual(claimOf(read(chat, { sender: "Tuti" })), ["Pembeli bilang sudah transfer", "paid", null]);
  // Nobody chosen: then it says who said it.
  const everyone = "Dapur Sari bilang sudah lunas, Tuti bilang sudah transfer";
  assert.equal(claimOf(read(chat))[0], everyone);
  assert.equal(claimOf(read(chat, { sender: "" }))[0], everyone);
  assert.equal(claimOf(read("[23/12 14.05] Rina: 10 risol 6rb\n[23/12 14.06] Rina: udah lunas ya"))[0], "Pembeli bilang sudah lunas");
});

test("sudah lunas: the line stays until the tap on Lunas, and is back when the tap is taken back", () => {
  let list = listOf(read("10 risol 3rb, sudah lunas ya kak"));
  const line = "Pembeli bilang sudah lunas. Uangnya sudah masuk? Ketuk Lunas.";
  assert.equal(paymentHint(facts(list)), line);
  assert.equal(describePayment(facts(list)), "Belum bayar (pembeli bilang sudah lunas)");
  assert.deepEqual([sumUp(list).moneyIn, sumUp(list).toCome], [0, 30_000]);
  list = setPayment(list, "1", "paid");
  assert.deepEqual([paymentHint(facts(list)), describePayment(facts(list)), sumUp(list).moneyIn], ["", "Lunas", 30_000]);
  list = setPayment(list, "1", "none");
  assert.deepEqual([paymentHint(facts(list)), sumUp(list).moneyIn, sumUp(list).toCome], [line, 0, 30_000]);
  // Only a DP is confirmed: the buyer still says that all of it is paid.
  list = setPayment(list, "1", "deposit");
  assert.equal(paymentHint(facts(list)), line);
});

test("sudah dp 50rb: counted after the tap on DP, with the amount filled in", () => {
  for (const [chat, line] of [
    ["10 risol 6rb, sudah dp 50rb", "Pembeli bilang sudah DP Rp 50.000. Uangnya sudah masuk? Ketuk DP."],
    ["10 risol 6rb, udah aku transfer 50rb", "Pembeli bilang sudah transfer Rp 50.000. Uangnya sudah masuk? Ketuk DP."],
  ]) {
    let list = listOf(read(chat));
    assert.deepEqual([paymentHint(facts(list)), sumUp(list).moneyIn, sumUp(list).toCome], [line, 0, 60_000]);
    list = setPayment(list, "1", "deposit");
    assert.deepEqual([paymentHint(facts(list)), describePayment(facts(list))], ["", "DP 50.000, sisa 10.000"]);
    assert.deepEqual([sumUp(list).moneyIn, sumUp(list).toCome], [50_000, 10_000]);
    list = setPayment(list, "1", "none");
    assert.deepEqual([paymentHint(facts(list)), sumUp(list).moneyIn, sumUp(list).toCome], [line, 0, 60_000]);
  }
  assert.equal(paymentHint(facts(listOf(read("10 risol 6rb\ndp dulu 50rb ya")))), "DP 50.000 belum ditandai masuk. Sudah masuk? Ketuk DP.");
});

test("the copied list says what the buyer says as the buyer's word", () => {
  const list = addEntry(listOf(read("10 risol 3rb, sudah lunas ya kak")), read("10 risol 6rb, sudah dp 50rb"), { id: "2", addedAt: 2 });
  const text = listText(list, NOW);
  assert.match(text, /^Sudah masuk: Rp 0$/m);
  assert.match(text, /^Belum masuk: Rp 90\.000$/m);
  assert.match(text, /^Belum bayar \(pembeli bilang sudah lunas\)$/m);
  assert.match(text, /^Belum bayar \(pembeli bilang sudah DP Rp 50\.000\)$/m);
  assert.doesNotMatch(text, /^(?:Lunas|DP)/m);
});

test("the receipt never says that money came in because the chat says so", () => {
  for (const text of ["sudah lunas ya kak", "udah aku transfer 30rb", "udah transfer 60rb"]) {
    const receipt = receiptOf(read(`10 risol 6rb, ${text}`));
    assert.match(receipt, /\*Total: Rp 60\.000\*$/, text);
    assert.doesNotMatch(receipt, /lunas|DP|Sisa/i, text);
  }
  for (const text of ["sudah dp 50rb", "dp dulu 50rb ya", "DP 50rb"]) {
    assert.match(receiptOf(read(`10 risol 6rb, ${text}`)), /\*Total: Rp 60\.000\*\nDP \(belum dikonfirmasi\): 50\.000$/, text);
  }
});

test("one tap under the receipt, or typing the DP, puts it on the receipt and counts it", () => {
  for (const chat of ["10 risol 6rb, sudah dp 50rb", "10 risol 6rb, udah aku transfer 50rb"]) {
    const order = read(chat);
    order.deposit = confirmDeposit(order);
    assert.match(receiptOf(order), /\*Total: Rp 60\.000\*\nDP: 50\.000\n\*Sisa: Rp 10\.000\*$/);
    assert.equal(describeClaim(order), null);
    const { payment, moneyIn } = facts(listOf(order));
    assert.deepEqual([payment, moneyIn], ["deposit", 50_000]);
    assert.equal(readChat(order, `${chat}\n1 teh 3rb`).deposit.isIn, true); // more chat does not take it back
    order.deposit = null; // the field is emptied again
    assert.equal(describeClaim(order).amount, 50_000);
  }
  const typed = Object.assign(read("10 risol 6rb"), { deposit: createFee(20_000) });
  assert.match(receiptOf(typed), /\nDP: 20\.000\n\*Sisa: Rp 40\.000\*$/);
  assert.equal(facts(listOf(typed)).moneyIn, 20_000);
});

test("under the receipt, before the order is in the list, the seller sees what the buyer says", () => {
  const hint = (text, payment) => claimHint(read(`10 risol 6rb\n${text}`), payment);
  assert.deepEqual(hint("sudah lunas ya kak"), { text: "Pembeli bilang sudah lunas. Kalau uangnya sudah masuk, ketuk Lunas di daftar pesanan.", canConfirm: false });
  assert.deepEqual(hint("sudah dp 50rb"), { text: "Pembeli bilang sudah DP Rp 50.000. Uangnya sudah masuk?", canConfirm: true });
  assert.deepEqual(hint("udah aku transfer 30rb"), { text: "Pembeli bilang sudah transfer Rp 30.000. Uangnya sudah masuk?", canConfirm: true });
  assert.deepEqual(hint("udah dp ya kak"), { text: "Pembeli bilang sudah DP. Kalau uangnya sudah masuk, isi jumlahnya di kolom DP.", canConfirm: false });
  assert.deepEqual(hint("dp dulu 50rb ya"), { text: "DP Rp 50.000 baru disebut di chat. Uangnya sudah masuk?", canConfirm: true });
  for (const text of ["makasih ya", "belum lunas ya"]) assert.equal(hint(text), null, text);
  assert.equal(hint("sudah lunas ya kak", "paid"), null); // opened from the list, where it is marked as paid
  const confirmed = read("10 risol 6rb\nsudah dp 50rb");
  confirmed.deposit = confirmDeposit(confirmed);
  assert.equal(claimHint(confirmed), null);
  assert.equal(claimHint(Object.assign(read("10 risol 6rb"), { deposit: createFee(20_000) })), null);
});

test("an order opened from the list keeps what the seller said about the money", () => {
  let list = listOf(read("10 risol 6rb, sudah dp 50rb"));
  assert.match(receiptOf(openEntry(list[0])), /DP \(belum dikonfirmasi\)/);
  assert.equal(facts(updateEntry(list, "1", openEntry(list[0]))).payment, "none");
  list = setPayment(list, "1", "deposit");
  assert.match(receiptOf(openEntry(list[0])), /\nDP: 50\.000\n/);
  assert.equal(facts(updateEntry(list, "1", openEntry(list[0]))).moneyIn, 50_000);
  // The same chat pasted again takes its place: what was confirmed stays confirmed.
  assert.equal(facts(updateEntry(list, "1", read("10 risol 6rb, sudah dp 50rb"))).moneyIn, 50_000);
  // Another amount in the chat does not become money that came in.
  const changed = readChat(openEntry(list[0]), "10 risol 6rb, sudah dp 55rb");
  assert.equal(facts(updateEntry(list, "1", changed)).moneyIn, 50_000);
  assert.equal(facts(updateEntry(list, "1", read("10 risol 6rb, sudah dp 55rb"))).moneyIn, 0);
  // Taken back in the list: then it is not on the receipt as received either.
  list = setPayment(list, "1", "none");
  assert.match(receiptOf(openEntry(list[0])), /DP \(belum dikonfirmasi\)/);
});

test("an unclear DP that gets its amount is still only the buyer's word", () => {
  const order = read("10 risol 6rb, udah dp 50");
  assert.deepEqual([order.deposit.value, describeClaim(order).amount], [null, null]);
  order.deposit = { ...createFee(50_000), source: order.deposit.source }; // what a tap on "50.000" does
  assert.deepEqual(claimOf(order), ["Pembeli bilang sudah DP Rp 50.000", "deposit", 50_000]);
  assert.equal(facts(listOf(order)).moneyIn, 0);
});

test("payment words with an amount never become an item", () => {
  for (const text of ["udah dilunasin 30rb", "udah aku lunasin 30rb", "pelunasan 30rb", "udah ditf 30rb"]) {
    const order = read(`10 risol 6rb\n${text}`);
    assert.deepEqual(order.rows.map((row) => row.name), ["risol"], text);
    assert.ok(order.unread.length === 1 || describeClaim(order), text);
  }
});

// ---- Found by trying made-up chats after the tests above were green. ----

test("more ways to say it, without a second mention as unread", () => {
  for (const [text, says, amount = null] of [
    ["sudah tak transfer 30rb nggih", "transfer Rp 30.000", 30_000], ["tadi aku transfer 30rb ya kak", "transfer Rp 30.000", 30_000],
    ["td pagi udah tf 30.000 ya", "transfer Rp 30.000", 30_000], ["udah aku tf 30rb pas ya", "transfer Rp 30.000", 30_000],
    ["sudah melakukan pembayaran sebesar Rp 30.000", "bayar Rp 30.000", 30_000], ["pembayaran sudah dilakukan ya kak", "bayar"],
    ["udah qris ya kak", "bayar"], ["udah via gopay ya", "bayar"], ["sudah terbayar ya", "bayar"], ["sampun lunas nggih bu", "lunas"],
    ["udh ku transfer yaa kakk", "transfer"], ["ini bukti transfernya ya kak", "transfer"], ["berikut bukti tf nya", "transfer"], ["udah dibayarin suami saya ya bu", "bayar"],
    ["uangnya udah aku kirim ya kak", "transfer"], ["udah tranfer ya kak", "transfer"], ["udh dtransfer ya", "transfer"], ["sudah bayar lunas ya", "lunas"],
    ["sudah di tf Rp30.000,- ya", "transfer Rp 30.000", 30_000], ["udah tf (30rb) ya kak", "transfer Rp 30.000", 30_000], ["total 30rb udah aku transfer ya", "transfer Rp 30.000", 30_000],
  ]) {
    const order = read(`10 risol 3rb\n${text}`);
    assert.deepEqual(claimOf(order), [`Pembeli bilang sudah ${says}`, "paid", amount], text);
    assert.deepEqual([order.rows.map((row) => row.name), order.unread], [["risol"], []], text);
  }
});

test("part of it, or a DP that somebody asked for, never asks for Lunas", () => {
  for (const [text, says] of [
    ["udah transfer setengah dulu ya", "transfer setengah"], ["udah tf separuh ya kak", "transfer separuh"], ["udah bayar sebagian", "bayar sebagian"],
    ["dp 50% udah ditransfer ya kak", "DP"], ["udah dp 50%", "DP"], ["udah bayar ongkirnya ya", "bayar ongkir"], ["ongkirnya udah aku transfer", "transfer ongkir"],
  ]) assert.deepEqual(claimOf(read(`10 risol 3rb\n${text}`)), [`Pembeli bilang sudah ${says}`, "deposit", null], text);
  const chat = "[23/12/26 14.05] Rina: 10 risol 3rb\n[23/12/26 14.06] Dapur Sari: dp 15rb dulu ya kak\n[23/12/26 14.07] Rina: oke kak, udah aku transfer ya";
  assert.deepEqual(claimOf(read(chat, { sender: "Rina" })), ["Pembeli bilang sudah transfer", "deposit", null]);
});

test("the rest of the money, also when it is named first", () => {
  for (const text of ["sisanya udah aku transfer ya kak", "udah tf sisa nya ya"]) {
    assert.deepEqual(claimOf(read(`10 risol 3rb\ndp 10rb\n${text}`)), ["Pembeli bilang sudah transfer sisanya", "paid", null], text);
  }
  assert.deepEqual(claimOf(read("10 risol 3rb\nsisanya 20rb udah aku tf")), ["Pembeli bilang sudah transfer sisanya Rp 20.000", "paid", null]);
  assert.deepEqual(claimOf(read("10 risol 3rb\ndp-nya udah ya kak 10rb")), ["Pembeli bilang sudah DP Rp 10.000", "deposit", 10_000]);
});

test("the buyer sent less than the planned DP: the tap fills in what was sent", () => {
  const list = setPayment(listOf(read("10 risol 6rb\ndp dulu 50rb ya\nudah aku transfer 30rb")), "1", "deposit");
  assert.equal(describePayment(facts(list)), "DP 30.000, sisa 30.000");
});

test("a transfer that failed is no claim", () => {
  for (const text of ["udah transfer tapi gagal", "udah coba transfer tapi gagal", "udah aku tf tapi error terus kak", "nanti aku kirim bukti transfernya", "bukti transfernya mana kak", "utang kemarin udah lunas ya", "udah pakai qris ya kak sekarang?", "udah ada qris belum"]) {
    assert.equal(claimOf(read(`10 risol 3rb\n${text}`)), null, text);
  }
});

test("belum lunas behind an item does not become part of its name", () => {
  for (const text of ["belum lunas ya", "belum transfer ya kak", "blm aku bayar"]) {
    const order = read(`10 risol 3rb ${text}`);
    assert.deepEqual([order.rows.map((row) => row.name), claimOf(order)], [["risol"], null], text);
  }
});

test("lunas in brackets behind an item is not part of it, and money that arrived is no item", () => {
  const order = read("1. 10 risol 3rb (lunas)\n2. 5 lemper 4rb (belum lunas)");
  assert.deepEqual([order.rows.map((row) => row.name), order.unread], [["risol", "lemper"], []]);
  const money = read("10 risol 3rb\n30rb udah masuk ya kak");
  assert.deepEqual([money.rows.length, money.unread.length], [1, 1]);
});

test("a transfer without an order is still shown as unread", () => {
  assert.deepEqual(read("udah aku transfer 30rb").unread.map(({ text }) => text), ["udah aku transfer 30rb"]);
});

// ---- What v0.2.0 left on people's phones: written by its own code, before anything was changed. ----

const KEPT = JSON.parse(readFileSync(new URL("./fixtures/storage-v0.2.0.json", import.meta.url), "utf8"));
const oldStorage = () => {
  const data = new Map(Object.entries(KEPT).map(([key, value]) => [key, JSON.stringify(value)]));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
};

test("orders kept by v0.2.0 load with the same amounts and payment", () => {
  const { entries, damage } = createListStore(oldStorage()).read();
  assert.equal(damage, 0);
  const money = (entry) => {
    const { buyer, payment, total, deposit, moneyIn, toCome } = describeEntry(entry);
    return [buyer, payment, total, deposit, moneyIn, toCome];
  };
  const expected = [
    ["Rina", "none", 30_000, null, 0, 30_000], ["Sari", "deposit", 60_000, 50_000, 50_000, 10_000], ["Budi", "none", 60_000, 50_000, 0, 60_000],
    ["Tuti", "deposit", 20_000, 5_000, 5_000, 15_000], ["Dewi", "paid", 20_000, null, 20_000, 0], ["Wati", "none", 10_000, null, 0, 10_000],
  ];
  assert.deepEqual(entries.map(money), expected);
  assert.deepEqual(sumUp(entries), { count: 5, cancelled: 1, moneyIn: 75_000, toCome: 115_000, open: 1 });
  // Opened and saved again without a change, it is still the same.
  assert.deepEqual(entries.map((entry) => money(updateEntry(entries, entry.id, openEntry(entry)).find(({ id }) => id === entry.id))), expected);
  // The words that v0.2.0 lost are shown now.
  assert.equal(paymentHint(describeEntry(entries[0])), "Pembeli bilang sudah lunas. Uangnya sudah masuk? Ketuk Lunas.");
  assert.equal(paymentHint(describeEntry(entries[1])), "");
});

test("a chat left in the box by v0.2.0 opens with its DP unconfirmed", () => {
  const kept = createSavedOrder(oldStorage(), "example").load();
  const order = readChat(kept, kept.text, { now: NOW });
  assert.deepEqual([order.buyer, summarize(order).total, order.deposit.value], ["Nina", 60_000, 50_000]);
  assert.match(receiptOf(order), /DP \(belum dikonfirmasi\): 50\.000$/);
});

test("a confirmed DP is still confirmed when the page opens again", () => {
  const storage = oldStorage();
  const order = read("10 risol 6rb, sudah dp 50rb");
  order.deposit = confirmDeposit(order);
  createSavedOrder(storage, "example").save(order);
  const kept = createSavedOrder(storage, "example").load();
  assert.match(receiptOf(readChat(kept, kept.text)), /\nDP: 50\.000\n/);
});

test("a long chat is read in one go", () => {
  const start = performance.now();
  for (const piece of ["udah ", "udah aku ", "sudah lunas ya kak ", "udah transfer 30rb ", "kalau ", "ya kak ", "udah lunas, "]) read(piece.repeat(20_000 / piece.length));
  assert.ok(performance.now() - start < 5_000);
});
