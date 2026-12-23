// Delivery, discount or down payment: one field, and a question when the amount is unclear.
import { element, setValue, showQuestion } from "./dom.js";
import { formatNumber, readPrice } from "./format.js";
import { createFee } from "./order-state.js";

const NOTHING = "none";

/** @param {{kind: string, label: string}} fee  @param {(fee: object|null) => void} onchange */
export function createFeeView({ kind, label }, onchange) {
  const id = `fee-${kind}`;
  const title = element("label", { htmlFor: id, textContent: label });
  const input = element("input", { id, type: "text", inputMode: "numeric", maxLength: 16, autocomplete: "off", enterKeyHint: "done", placeholder: "0" });
  const field = element("div", { className: "field" }, title, input);
  const question = element("div", { className: "question", hidden: true });

  input.addEventListener("input", () => {
    if (!input.value.trim()) return onchange(null);
    const { value, options } = readPrice(input.value);
    return onchange({ ...createFee(value), question: value === null ? { text: input.value.trim(), options } : null });
  });

  function update(fee, shownValue) {
    const isMissing = Boolean(fee) && fee.value === null && !fee.percent;
    title.textContent = fee?.percent ? `${label} ${String(fee.percent).replace(".", ",")}%` : label;
    setValue(input, !fee || (isMissing && !fee.question) ? "" : isMissing ? fee.question.text : formatNumber(shownValue));
    field.classList.toggle("is-missing", isMissing);
    showQuestion(question, {
      text: isMissing ? ask(fee) : "",
      options: isMissing ? [
        ...(fee.question?.options ?? (kind === "shipping" ? [5_000, 10_000, 15_000] : [])).map((value) => ({ label: formatNumber(value), value })),
        { label: `Tanpa ${kind === "deposit" ? label : label.toLowerCase()}`, value: NOTHING },
      ] : [],
      // The amount of a DP in the chat is clear now, but not whether it came in. So it stays a DP from the chat.
      onpick: (value) => onchange(value === NOTHING ? null : { ...createFee(value), source: kind === "deposit" ? fee.source : null }),
    });
  }

  function ask({ question: unclear }) {
    if (!unclear) return `${label} disebut di chat, tapi belum ada angkanya. Berapa?`;
    return unclear.options.length > 0 ? `${label} “${unclear.text}” itu berapa?` : `${label} belum kebaca. Tulis angkanya, misalnya 10000.`;
  }

  return { field, question, update };
}
