// The list of remembered prices: visible, editable, and easy to clear.
import { button, byId, element } from "./dom.js";
import { formatNumber, readPrice } from "./format.js";

export function createMemoryView(memory) {
  let shown = null;

  function update() {
    const entries = memory.list();
    byId("memory").hidden = entries.length === 0;
    byId("memory-count").textContent = String(entries.length);
    const signature = JSON.stringify(entries);
    if (signature === shown || byId("memory-list").contains(document.activeElement)) return;
    shown = signature;
    byId("memory-list").replaceChildren(...entries.map(createEntry));
  }

  function createEntry({ key, label, price }) {
    const input = element("input", {
      type: "text", className: "price", inputMode: "numeric", maxLength: 16, autocomplete: "off", value: formatNumber(price), "aria-label": `Harga ${label}`,
      onchange: () => {
        const { value } = readPrice(input.value);
        if (value !== null) memory.setByKey(key, value);
        input.value = formatNumber(memory.list().find((entry) => entry.key === key)?.price ?? price);
      },
    });
    const forget = button("Hapus", () => {
      forget.blur();
      memory.forget(key);
      update();
    }, "remove");
    forget.setAttribute("aria-label", `Hapus harga ${label}`);
    return element("li", { className: "line" }, element("span", { className: "label", textContent: label }), input, forget);
  }

  byId("forget-all").addEventListener("click", () => {
    memory.clear();
    update();
  });
  return { update };
}
