// The list on the page: one row per order, the totals above it, and what has to be made below it.
import { button, byId, copyText, element, showQuestion } from "./dom.js";
import { formatNumber, readPrice } from "./format.js";
import { NO_NAME, describeCount, describeOpenOrders, describeTotal, listText, paymentHint } from "./list-text.js";
import { cancelEntry, describeEntry, itemsToPrepare, removeEntry, setDeposit, setPayment, sumUp, addEntry } from "./order-list.js";
import { createFee } from "./order-state.js";
import { formatPickup } from "./pickup.js";

const PAYMENT_LABELS = [["none", "Belum bayar"], ["deposit", "DP"], ["paid", "Lunas"]];
export const NOT_KEPT = "Belum tersimpan. Tempat simpan di HP ini penuh, atau tidak diizinkan.";

/**
 * @param {object} store from createListStore
 * @param {{onopen: (entry: object) => void, isBoxInUse: () => boolean}} handlers
 */
export function createListView(store, { onopen, isBoxInUse }) {
  let entries = [];

  function update() {
    const kept = store.read();
    entries = kept.entries;
    const hasList = entries.length > 0 || kept.damage > 0;
    byId("list").hidden = !hasList;
    byId("to-list").hidden = !hasList;
    byId("to-list").textContent = entries.length > 0 ? `Daftar pesanan (${entries.length})` : "Daftar pesanan";
    document.body.classList.toggle("has-list", hasList);
    byId("list-damage").hidden = kept.damage === 0;
    byId("list-damage-text").textContent = `${kept.isAllLost ? "Daftar yang tersimpan" : `${kept.damage} pesanan di daftar`} tidak bisa dibuka lagi, datanya rusak. Cek lagi chatnya, ya.`;
    byId("list-body").hidden = entries.length === 0;
    keepFocus(() => {
      renderSums();
      byId("list-rows").replaceChildren(...entries.map(createRow));
      const items = itemsToPrepare(entries);
      byId("prepare").hidden = items.length === 0;
      byId("prepare-list").replaceChildren(...items.map(({ text }) => element("li", { textContent: text })));
    });
  }

  function renderSums() {
    const sums = sumUp(entries);
    byId("list-count").textContent = describeCount(sums);
    byId("list-in").textContent = `Rp ${formatNumber(sums.moneyIn)}`;
    byId("list-to-come").textContent = `Rp ${formatNumber(sums.toCome)}`;
    byId("list-open").textContent = describeOpenOrders(sums);
    byId("list-open").hidden = sums.open === 0;
  }

  /** Keep a change, or say that it was not kept. */
  function apply(change, text = "", undo = null) {
    const isKept = store.change(change);
    update();
    if (isKept) tell(text, undo);
    else tell(NOT_KEPT);
    return isKept;
  }

  function createRow(entry) {
    const facts = describeEntry(entry);
    const name = facts.buyer || NO_NAME;
    const question = element("div", { className: "question", hidden: true });
    const row = element("li", { className: "order" },
      element("div", { className: "order-head" },
        element("strong", { className: "order-buyer", textContent: name }),
        ...(facts.isExample ? [element("span", { className: "tag", textContent: "Contoh" })] : []),
        element("span", { className: "order-total", textContent: facts.isCancelled ? "Batal" : describeTotal(facts) })),
      element("p", { className: "order-items", textContent: facts.items }));
    row.classList.toggle("is-cancelled", facts.isCancelled);
    row.classList.toggle("is-open", Boolean(facts.problem));
    const act = (key, label, onclick) => {
      const link = button(label, onclick, "remove");
      link.dataset.focus = `${facts.id}|${key}`;
      link.setAttribute("aria-label", `${label} pesanan ${name}`);
      return link;
    };
    const remove = act("remove", "Hapus", () => {
      apply((list) => removeEntry(list, facts.id), `Pesanan ${name} dihapus.`, () => apply((list) => addEntry(list, null, { entry }), `Pesanan ${name} kembali.`));
    });
    if (facts.isCancelled) {
      if (facts.moneyIn > 0) row.append(element("p", { className: "note", textContent: `Rp ${formatNumber(facts.moneyIn)} sempat masuk, tidak dihitung lagi.` }));
      row.append(element("div", { className: "order-actions" },
        act("cancel", "Tidak jadi batal", () => apply((list) => cancelEntry(list, facts.id, false), `Pesanan ${name} dihitung lagi.`)), remove));
      return row;
    }
    const pickup = formatPickup(facts.pickup, new Date());
    if (pickup) row.append(element("p", { className: "order-pickup", textContent: `Diambil: ${pickup}` }));
    if (facts.pickupHint) row.append(element("p", { className: "note", textContent: facts.pickupHint }));
    if (facts.problem) row.append(element("p", { className: "order-problem", textContent: facts.problem }));
    row.append(createPayment(facts, name));
    if (facts.payment === "deposit") row.append(createDeposit(entry, facts, name));
    const hint = paymentHint(facts);
    if (hint) row.append(element("p", { className: "claim", textContent: hint }));
    row.append(element("div", { className: "order-actions" },
      act("open", "Ubah", () => {
        if (!isBoxInUse()) return onopen(entry);
        return showQuestion(question, {
          text: "Di kotak chat masih ada pesanan yang belum masuk daftar. Ganti dengan yang ini?",
          options: [{ label: "Ganti", value: true }, { label: "Tidak jadi", value: false }],
          onpick: (isSure) => (isSure ? onopen(entry) : showQuestion(question, {})),
        });
      }),
      act("cancel", "Batal", () => apply((list) => cancelEntry(list, facts.id, true), `Pesanan ${name} batal.`,
        () => apply((list) => cancelEntry(list, facts.id, false), `Pesanan ${name} dihitung lagi.`))),
      remove), question);
    return row;
  }

  function createPayment(facts, name) {
    return element("div", { className: "choices payment", role: "group", "aria-label": `Pembayaran ${name}` }, ...PAYMENT_LABELS.map(([payment, label]) => {
      const choice = button(label, () => {
        apply((list) => setPayment(list, facts.id, payment));
        if (payment === "deposit" && facts.deposit === null) byId(`deposit-${facts.id}`)?.focus();
      }, "choice");
      choice.setAttribute("aria-pressed", String(facts.payment === payment));
      choice.dataset.focus = `${facts.id}|${payment}`;
      return choice;
    }));
  }

  function createDeposit({ order }, facts, name) {
    const unclear = order.deposit?.value === null ? order.deposit.question : null;
    const question = element("div", { className: "question", hidden: true });
    const input = element("input", {
      id: `deposit-${facts.id}`, type: "text", className: "price", inputMode: "numeric", maxLength: 16, autocomplete: "off", enterKeyHint: "done",
      placeholder: "berapa?", value: facts.deposit === null ? unclear?.text ?? "" : formatNumber(facts.deposit), "aria-label": `DP ${name}`,
      onchange: () => {
        const text = input.value.trim();
        const { value, options } = readPrice(text);
        apply((list) => setDeposit(list, facts.id, { ...createFee(value), question: text && value === null ? { text, options } : null }));
      },
      onkeydown: (event) => event.key === "Enter" && input.blur(),
    });
    input.dataset.focus = `${facts.id}|amount`;
    input.classList.toggle("is-wrong", facts.deposit === null);
    showQuestion(question, unclear ? {
      text: unclear.options.length > 0 ? `“${unclear.text}” itu berapa?` : "Belum kebaca. Tulis angkanya, misalnya 10000.",
      options: unclear.options.map((value) => ({ label: formatNumber(value), value })),
      onpick: (value) => apply((list) => setDeposit(list, facts.id, createFee(value))),
    } : {});
    return element("div", {}, element("div", { className: "line deposit" }, element("span", { textContent: "DP" }), input,
      element("span", { className: "order-rest", textContent: facts.deposit === null ? "" : `sisa Rp ${formatNumber(facts.toCome)}` })), question);
  }

  // ---- What the page says about the list, at the bottom of the screen ----

  function tell(text, undo = null) {
    byId("toast").hidden = !text;
    byId("toast-text").textContent = text;
    byId("toast-undo").hidden = !undo;
    byId("toast-undo").onclick = undo;
  }

  async function copy(text = listText(entries, new Date())) {
    tell(await copyText(text) ? "Daftar disalin. Tinggal tempel di WhatsApp." : "Daftarnya belum bisa disalin di sini.");
  }

  async function send() {
    const text = listText(entries, new Date());
    try {
      if (!navigator.share) throw new Error("no share sheet");
      await navigator.share({ text });
    } catch (error) {
      if (error.name === "AbortError") return;
      const isCopied = await copyText(text);
      tell(isCopied ? "Di sini belum bisa langsung dikirim, jadi daftarnya disalin. Tinggal tempel di WhatsApp." : "Daftarnya belum bisa dikirim di sini.");
    }
  }

  function askToClear() {
    showQuestion(byId("clear-question"), {
      text: `Hapus ${entries.length} pesanan dari HP ini? Yang sudah dihapus tidak bisa kembali.`,
      options: [{ label: "Ya, hapus semua", value: true }, { label: "Tidak jadi", value: false }],
      onpick: (isSure) => {
        showQuestion(byId("clear-question"), {});
        if (!isSure) return;
        const isCleared = store.clear();
        update();
        tell(isCleared ? "Daftar sudah kosong." : "Belum bisa dihapus di sini.");
      },
    });
  }

  byId("copy-list").addEventListener("click", () => copy());
  byId("send-list").addEventListener("click", send);
  byId("clear-list").addEventListener("click", askToClear);
  byId("toast-close").addEventListener("click", () => tell(""));
  byId("list-damage-seen").addEventListener("click", () => {
    store.forgetDamage();
    update();
  });
  // Another open page changed the list, or the page comes back on another day.
  window.addEventListener("storage", update);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !byId("list").contains(document.activeElement)) update();
  });

  return { update, apply, tell, entries: () => entries };
}

function keepFocus(render) {
  const key = document.activeElement?.dataset?.focus;
  render();
  if (!key) return;
  const again = [...document.querySelectorAll("[data-focus]")].find((node) => node.dataset.focus === key);
  again?.focus({ preventScroll: true });
}
