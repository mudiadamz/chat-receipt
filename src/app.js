// Connects the page to the order. All reading and counting happens in the other modules.
import { button, byId, copyText, element, openStorage, setValue } from "./dom.js";
import { createFeeView } from "./fee-view.js";
import { formatNumber } from "./format.js";
import { createKeepView } from "./keep-view.js";
import { createListStore } from "./list-store.js";
import { NO_NAME } from "./list-text.js";
import { NOT_KEPT, createListView } from "./list-view.js";
import { createMemoryView } from "./memory-view.js";
import { addEntry, findSame, openEntry, updateEntry } from "./order-list.js";
import { acceptDeposit, addRow, confirmDeposit, createOrder, describeProblems, readChat, setPickup, summarize } from "./order-state.js";
import { hasPickupLine } from "./pickup-hint.js";
import { createPriceMemory } from "./price-memory.js";
import { buildReceipt, claimHint, receiptFileName, receiptText } from "./receipt.js";
import { drawReceipt, receiptFile } from "./receipt-image.js";
import { createRowView } from "./row-view.js";
import { createSavedOrder } from "./saved-order.js";

const EXAMPLE = "Halo kak, mau pesan\n2 risol 5rb\n1 kopi goceng\n3 es teh 4rb\nongkir 10rb\nmakasih ya";
const SHOP_KEY = "chat-receipt.shop";
const FEES = [{ kind: "shipping", label: "Ongkir" }, { kind: "discount", label: "Diskon" }, { kind: "deposit", label: "DP" }];

const storage = openStorage();
const memory = createPriceMemory(storage);
const memoryView = createMemoryView(memory);
const savedOrder = createSavedOrder(storage, EXAMPLE);
const listView = createListView(createListStore(storage), { onopen: openFromList, isBoxInUse });
const keepView = createKeepView({ onpickup: changePickup, onkeep: keepOrder });
const rowViews = new Map();
const chat = byId("chat");
const shop = byId("shop");
const buyer = byId("buyer");
const canvas = byId("picture");
let order = createOrder();
let opened = ""; // the order from the list as it was opened, to see whether it was changed
let savedUrl = null;
let areButtonsReached = false;

const feeViews = FEES.map((fee) => [fee.kind, createFeeView(fee, (value) => changeFee(fee.kind, value))]);
byId("fees").append(
  element("div", { className: "fee-fields" }, ...feeViews.map(([, view]) => view.field)),
  ...feeViews.map(([, view]) => view.question),
);

function readText(options) {
  order = readChat(order, chat.value, { ...options, memory });
  render();
}

// A chat that only says when it is picked up has no rows and nothing unread, but was understood.
const hasContent = () => order.rows.length > 0 || order.unread.length > 0 || hasPickupLine(order);

function changeFee(kind, fee) {
  const source = order[kind]?.source;
  if (source && fee?.source !== source) order.ignored.add(`${kind}|${source}`);
  order[kind] = fee;
  render();
}

function render() {
  const summary = summarize(order);
  savedOrder.save(order);
  const hasText = chat.value.trim() !== "";
  const hasOrder = hasContent();
  byId("try-example").hidden = hasText;
  byId("clear-all").hidden = !hasText && !hasOrder;
  byId("edit").hidden = byId("receipt").hidden = !hasOrder;
  document.body.classList.toggle("has-order", hasOrder);
  renderSenders();
  renderUnread();
  renderRows(summary);
  for (const [kind, view] of feeViews) view.update(order[kind], summary[kind]);
  setValue(buyer, order.buyer);
  renderReceipt(summary);
  renderClaim();
  renderBar();
  renderKeep();
  memoryView.update();
}

function renderBar() {
  byId("total-bar").hidden = areButtonsReached || !document.body.classList.contains("has-order");
}

function renderSenders() {
  byId("senders").hidden = order.senders.length < 2;
  const choices = [...order.senders.map((name) => [name, name]), ["Semua", ""]];
  byId("sender-choices").replaceChildren(...choices.map(([label, sender]) => {
    const choice = button(label, () => readText({ sender }), "choice");
    choice.setAttribute("aria-pressed", String(order.sender === sender));
    return choice;
  }));
}

function renderUnread() {
  byId("unread").hidden = order.unread.length === 0;
  byId("unread-list").replaceChildren(...order.unread.map((entry) => element("li", {},
    element("q", { textContent: entry.text }),
    element("div", { className: "choices" },
      button("Jadikan barang", () => makeItem(entry), "choice"),
      button("Abaikan", () => ignore(entry.key), "choice")))));
}

function makeItem(entry) {
  order.ignored.add(entry.key);
  order.unread = order.unread.filter((other) => other !== entry);
  const row = addRow(order, { name: entry.text.slice(0, 80) });
  render();
  if (entry.reason === "no_number") rowViews.get(row.key).focusPrice();
  else rowViews.get(row.key).selectName();
}

function ignore(key) {
  order.ignored.add(key);
  order.unread = order.unread.filter((entry) => entry.key !== key);
  order.rows = order.rows.filter((row) => row.key !== key);
  render();
}

function renderRows(summary) {
  const list = byId("rows");
  const keys = new Set(order.rows.map((row) => row.key));
  for (const [key, view] of rowViews) {
    if (keys.has(key)) continue;
    view.node.remove();
    rowViews.delete(key);
  }
  order.rows.forEach((row, i) => {
    if (!rowViews.has(row.key)) rowViews.set(row.key, createRowView(row, rowHandlers));
    const { node, update } = rowViews.get(row.key);
    update(row === summary.missing[0]);
    if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null);
  });
}

const rowHandlers = {
  onchange: render,
  ondelete: (row) => ignore(row.key),
  onpriced(row) {
    if (row.basis === "each") memory.set(row, row.price);
    render();
  },
  onnext(row) { // on to the next item without a price, so a whole order is filled in one go
    const after = [...order.rows.slice(order.rows.indexOf(row) + 1), ...order.rows];
    const next = after.find((other) => other !== row && other.price === null);
    if (next) rowViews.get(next.key).focusPrice();
    else document.activeElement?.blur();
  },
};

const currentReceipt = () => buildReceipt(order, { shop: shop.value, buyer: order.buyer, date: new Date() });

function renderReceipt(summary) {
  const receipt = currentReceipt();
  const isEmpty = summary.rows.length === 0;
  const problem = describeProblems(order);
  canvas.hidden = isEmpty;
  if (!isEmpty) drawReceipt(canvas, receipt, window.devicePixelRatio);
  canvas.setAttribute("aria-label", `Gambar nota. ${receiptText(receipt).replaceAll("*", "")}`);
  byId("problem").textContent = problem || `Total ${receipt.total}. Siap dikirim.`;
  byId("problem").classList.toggle("is-ready", !problem);
  for (const id of ["send", "save", "copy"]) byId(id).disabled = isEmpty;
  byId("bar-label").textContent = summary.isComplete ? (problem ? "Cek dulu" : "Total") : "Belum lengkap";
  byId("bar-total").textContent = `Rp ${formatNumber(summary.total)}`;
  byId("total-bar").classList.toggle("has-problem", Boolean(problem));
  say("");
}

const currentHint = () => claimHint(order, findEdited()?.payment === "paid" ? "paid" : undefined);

function renderClaim() {
  const hint = currentHint();
  byId("claim").hidden = !hint;
  byId("claim-text").textContent = hint?.text ?? "";
  byId("claim-confirm").hidden = !hint?.canConfirm;
  byId("claim-confirm").textContent = hint?.isQuestion ? "Boleh, jadikan DP" : "Ya, sudah masuk";
}

// ---- Sending, saving, copying ------------------------------------------------

function say(text) {
  byId("message").textContent = text;
  if (!text) byId("saved").hidden = true;
}

function rememberPrices() {
  for (const row of order.rows) if (row.basis === "each") memory.set(row, row.price);
  memoryView.update();
}

function makeFile() {
  const receipt = currentReceipt();
  return receiptFile(receipt, receiptFileName(receipt));
}

async function send() {
  rememberPrices();
  say("");
  const file = await makeFile();
  if (!navigator.canShare?.({ files: [file] })) {
    saveFile(file, "Di sini gambarnya belum bisa langsung dikirim, jadi disimpan dulu. Kirim dari galeri, ya.");
    return;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    if (error.name !== "AbortError") saveFile(file, "Belum berhasil dikirim, jadi gambarnya disimpan dulu. Kirim dari galeri, ya.");
  }
}

async function save() {
  rememberPrices();
  saveFile(await makeFile(), "Gambar disimpan. Kalau tidak ketemu, tekan lama gambar di bawah ini.");
}

function saveFile(file, text) {
  if (savedUrl) URL.revokeObjectURL(savedUrl);
  savedUrl = URL.createObjectURL(file);
  element("a", { href: savedUrl, download: file.name }).click();
  say(text);
  byId("saved").src = savedUrl;
  byId("saved").hidden = false;
}

async function copy() {
  rememberPrices();
  const text = receiptText(currentReceipt());
  say(await copyText(text) ? "Teks disalin. Tinggal tempel di WhatsApp." : "Teksnya belum bisa disalin di sini. Pakai gambarnya saja, ya.");
}

const failed = () => say("Gambarnya belum bisa dibuat di sini. Coba Salin teks, ya.");

// ---- The list of orders ------------------------------------------------------

function changePickup(pickup) {
  setPickup(order, pickup);
  savedOrder.save(order);
  renderKeep();
}

const findEdited = () => listView.entries().find(({ id }) => id === order.listId);

function renderKeep() {
  const edited = findEdited();
  keepView.update(order, { isEditing: Boolean(edited), hasItems: order.rows.length > 0 || order.unread.length > 0 });
  byId("editing").hidden = !edited;
  byId("editing").textContent = edited ? `Kamu sedang mengubah pesanan ${edited.order.buyer.trim() || NO_NAME} dari daftar.` : "";
}

/** Put the order in the list, after asking what only the seller knows. */
function keepOrder({ buyer: name = order.buyer, isNameless = false, isExample = false, isNew = false }) {
  const answers = { buyer: name, isNameless, isExample, isNew };
  if (!name.trim() && !isNameless) return keepView.askName();
  if (savedOrder.isExample() && !isExample) {
    return keepView.ask({
      text: "Ini pesanan contoh. Tetap masukkan ke daftar?",
      options: [{ label: "Ya, buat coba", value: true }, { label: "Tidak jadi", value: false }],
      onpick: (isSure) => (isSure ? keepOrder({ ...answers, isExample: true }) : keepView.closeQuestions()),
    });
  }
  const same = findSame(listView.entries(), order);
  if (same && !isNew) {
    return keepView.ask({
      text: `Chat ini sudah ada di daftar, atas nama ${same.order.buyer.trim() || NO_NAME}${same.isCancelled ? " (batal)" : ""}.`,
      options: [{ label: "Ganti yang di daftar", value: "replace" }, { label: "Ini pesanan lain", value: "new" }, { label: "Tidak jadi", value: "" }],
      onpick(choice) {
        if (choice === "") return keepView.closeQuestions();
        if (choice === "replace") order.listId = same.id;
        return keepOrder({ ...answers, isNew: true });
      },
    });
  }
  const kept = { ...order, buyer: name.trim() };
  const edited = findEdited();
  const label = kept.buyer || NO_NAME;
  const isKept = listView.apply(
    (entries) => (entries.some(({ id }) => id === edited?.id) ? updateEntry(entries, edited.id, kept)
      : addEntry(entries, kept, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, addedAt: Date.now(), isExample })),
    edited ? `Pesanan ${label} sudah diubah.` : `Pesanan ${label} masuk daftar. Kotaknya siap untuk chat berikutnya.`,
  );
  if (!isKept) {
    keepView.closeQuestions();
    return listView.tell(`${NOT_KEPT} Pesanan ${label} belum masuk daftar, chatnya masih ada di kotak.`);
  }
  if (!isExample) rememberPrices();
  emptyBox();
  return window.scrollTo(0, 0);
}

/** Whether there is an order in the box that would be lost. */
function isBoxInUse() {
  if (!hasContent()) return false;
  return !savedOrder.isExample() && snapshot(order) !== opened;
}

const snapshot = ({ text, rows, buyer: name, shipping, discount, deposit, pickup }) => JSON.stringify([text, rows, name, shipping, discount, deposit, pickup]);

function openFromList(entry) {
  chat.value = entry.order.text;
  order = openEntry(entry);
  opened = snapshot(order);
  listView.tell("");
  render();
  byId("edit").scrollIntoView();
}

function emptyBox() {
  chat.value = "";
  order = createOrder();
  buyer.value = "";
  render();
}

// ---- Start -----------------------------------------------------------------

chat.addEventListener("input", () => {
  listView.tell(""); // it would cover the total
  readText();
});
byId("try-example").addEventListener("click", () => {
  chat.value = EXAMPLE;
  readText();
});
byId("clear-all").addEventListener("click", () => {
  emptyBox();
  chat.focus();
});
byId("add-row").addEventListener("click", () => {
  const row = addRow(order);
  render();
  rowViews.get(row.key).focusName();
});
shop.addEventListener("input", () => {
  try {
    storage?.setItem(SHOP_KEY, shop.value);
  } catch { /* full or blocked: the name lasts until the page closes */ }
  render();
});
buyer.addEventListener("input", () => {
  Object.assign(order, { buyer: buyer.value, isBuyerTyped: true });
  render();
});
byId("claim-confirm").addEventListener("click", () => changeFee("deposit", currentHint()?.isQuestion ? acceptDeposit(order) : confirmDeposit(order)));
byId("send").addEventListener("click", () => send().catch(failed));
byId("save").addEventListener("click", () => save().catch(failed));
byId("copy").addEventListener("click", copy);

// The bar with the total is only needed until the buttons are reached. The large
// margin on top makes everything above the screen count as seen, also after a jump.
new IntersectionObserver(([entry]) => {
  areButtonsReached = entry.isIntersecting;
  renderBar();
}, { rootMargin: "1000000px 0px 0px" }).observe(byId("actions"));

shop.value = storage?.getItem(SHOP_KEY) ?? "";
listView.update();
start();

// Go on where the seller was. Some browsers bring back the text themselves after going back to the page.
function start() {
  const kept = savedOrder.load();
  if (!kept) {
    readText();
    return;
  }
  const typed = chat.value;
  try {
    chat.value = kept.text;
    order = kept;
    readText();
  } catch { // whatever is wrong with it, the page must open
    savedOrder.clear();
    chat.value = typed;
    order = createOrder();
    readText();
  }
}
