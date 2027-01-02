// One item on the page: name, quantity, price, and the choice "each or for all".
import { button, element, setValue, showQuestion } from "./dom.js";
import { formatNumber, formatQuantity, readPrice, readQuantity, shortPrice } from "./format.js";
import { mayBeForAllParts } from "./order-item.js";
import { answerPrice, needsChoice, rowAmount } from "./order-state.js";

const COMMON_PRICES = [5_000, 10_000, 15_000, 20_000];
const asOptions = (prices) => prices.map((value) => ({ label: formatNumber(value), value }));

/**
 * @param {object} row changed in place while typing
 * @param {{onchange: Function, onpriced: Function, ondelete: Function, onnext: Function}} handlers
 */
export function createRowView(row, handlers) {
  const name = element("input", {
    type: "text", className: "name", maxLength: 80, autocomplete: "off", enterKeyHint: "next", placeholder: "Nama barang", "aria-label": "Nama barang",
  });
  const quantity = element("input", {
    type: "text", className: "quantity", inputMode: "decimal", maxLength: 7, autocomplete: "off", enterKeyHint: "next", "aria-label": "Jumlah",
  });
  const price = element("input", {
    type: "text", className: "price", inputMode: "numeric", maxLength: 16, autocomplete: "off", enterKeyHint: "next", placeholder: "harga?",
  });
  const unit = element("span", { className: "unit" });
  const amount = element("strong", { className: "amount" });
  const remove = button("Hapus", () => handlers.ondelete(row), "remove");
  const each = button("", () => choose("each"), "choice");
  const all = button("", () => choose("total"), "choice");
  const basis = element("div", { className: "choices basis", role: "group", "aria-label": "Harga satuan atau harga semuanya" }, each, all);
  const question = element("div", { className: "question", hidden: true });
  const note = element("p", { className: "note", textContent: "Harga dari nota sebelumnya.", hidden: true });
  const node = element("li", { className: "row" },
    element("div", { className: "line" }, name, remove),
    element("div", { className: "line" }, quantity, unit, price, amount),
    question, basis, note);

  function choose(value) {
    row.basis = value;
    handlers.onchange(row);
  }

  function pick(value) {
    answerPrice(row, value);
    price.value = formatNumber(value);
    handlers.onpriced(row);
    handlers.onnext(row);
  }

  name.addEventListener("input", () => {
    row.name = name.value;
    handlers.onchange(row);
  });
  quantity.addEventListener("input", () => {
    row.qty = readQuantity(quantity.value);
    handlers.onchange(row);
  });
  price.addEventListener("input", () => {
    const wasEmpty = row.price === null;
    const { value, options } = readPrice(price.value);
    Object.assign(row, { price: value, fromMemory: false, question: price.value.trim() && value === null ? { text: price.value.trim(), options } : null });
    if (wasEmpty && row.basis === "each") row.basisIsClear = true; // typed as the price of one
    handlers.onchange(row);
  });
  price.addEventListener("change", () => {
    if (row.price === null) return;
    price.value = formatNumber(row.price);
    handlers.onpriced(row);
  });
  for (const field of [name, quantity, price]) {
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (field === name) quantity.focus();
      else if (field === quantity) price.focus();
      else handlers.onnext(row);
    });
  }

  function update(isFirstMissing) {
    const label = row.name.trim() || "barang ini";
    const cost = rowAmount(row);
    const isUnclear = !row.basisIsClear && row.price !== null && row.qty !== 1;
    setValue(name, row.name);
    setValue(quantity, row.qty === null ? quantity.value : formatQuantity(row.qty));
    setValue(price, row.price === null ? row.question?.text ?? "" : formatNumber(row.price));
    unit.textContent = `${row.unit} ${row.basis === "total" ? "semuanya" : needsChoice(row) ? "" : "x"}`.trim();
    price.setAttribute("aria-label", needsChoice(row) ? `Harga ${label}` : row.basis === "total" ? `Harga semua ${label}` : `Harga satu ${label}`);
    remove.setAttribute("aria-label", `Hapus ${label}`);
    amount.textContent = cost === null ? "" : formatNumber(cost);
    node.classList.toggle("is-missing", row.price === null);
    quantity.classList.toggle("is-wrong", row.qty === null);
    basis.hidden = !isUnclear;
    if (isUnclear) {
      const perPiece = formatNumber(rowAmount({ ...row, basis: "each" }) ?? 0);
      each.textContent = `${formatQuantity(row.qty ?? 0)} x ${formatNumber(row.price)} = ${perPiece}`;
      all.textContent = `${formatNumber(row.price)} total semua`;
      const isOfParts = mayBeForAllParts(row);
      if (isOfParts) {
        each.textContent = `Per ${row.unit}, jadi ${perPiece}`;
        all.textContent = `Total ${formatNumber(row.price)}`;
      }
      const first = isOfParts ? all : each; // in the order of the question
      if (basis.firstChild !== first) basis.prepend(first);
      each.setAttribute("aria-pressed", String(row.basis === "each"));
      all.setAttribute("aria-pressed", String(row.basis === "total"));
    }
    showQuestion(question, { ...ask(isFirstMissing), onpick: pick });
    note.hidden = !row.fromMemory;
  }

  function ask(isFirstMissing) {
    if (needsChoice(row) && mayBeForAllParts(row)) return { text: `${shortPrice(row.price)} total atau per ${row.unit}?` };
    if (needsChoice(row)) return { text: `${formatNumber(row.price)} itu per ${row.unit}, atau untuk semuanya?` };
    if (row.price !== null) return {};
    if (row.question?.quantities) return { text: `“${row.question.text}”: harga satunya yang mana?`, options: asOptions(row.question.options) };
    if (row.question?.options.length > 1) return { text: `“${row.question.text}” itu berapa?`, options: asOptions(row.question.options) };
    if (row.question?.options.length === 1) return { text: `“${row.question.text}” maksudnya ini?`, options: asOptions(row.question.options) };
    if (row.question) return { text: "Harganya belum kebaca. Tulis angkanya, misalnya 5000.", options: [] };
    return isFirstMissing ? { text: "Berapa harga satunya?", options: asOptions(COMMON_PRICES) } : {};
  }

  return { node, update, focusName: () => name.focus(), focusPrice: () => price.focus(), selectName: () => name.select() };
}
