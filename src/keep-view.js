// Under the receipt: when it is picked up, and the button that puts the order in the list.
import { byId, setValue, showQuestion } from "./dom.js";
import { pickupHint } from "./pickup-hint.js";
import { formatPickup } from "./pickup.js";

/** @param {{onpickup: (pickup: object|null) => void, onkeep: (choice: object) => void}} handlers */
export function createKeepView({ onpickup, onkeep }) {
  const date = byId("pickup-date");
  const time = byId("pickup-time");
  const name = byId("keep-buyer");

  function changePickup() {
    const pickup = { date: date.value, time: time.value.trim(), source: null };
    onpickup(pickup.date || pickup.time ? pickup : null);
  }
  date.addEventListener("input", changePickup);
  time.addEventListener("input", changePickup);
  time.addEventListener("keydown", (event) => event.key === "Enter" && time.blur());

  byId("add-to-list").addEventListener("click", () => onkeep({}));
  byId("keep-with-name").addEventListener("click", () => (name.value.trim() ? onkeep({ buyer: name.value }) : name.focus()));
  byId("keep-without-name").addEventListener("click", () => onkeep({ isNameless: true }));
  name.addEventListener("keydown", (event) => event.key === "Enter" && name.value.trim() && onkeep({ buyer: name.value }));

  /** Every change of the order takes away a question that was asked about it. */
  function update(order, { isEditing, hasItems }) {
    setValue(date, order.pickup?.date ?? "");
    setValue(time, order.pickup?.time ?? "");
    // In words too: a phone may show the date as 12/24 or as 24/12.
    const { source = null, date: day = "" } = order.pickup ?? {};
    byId("pickup-note").hidden = !day;
    byId("pickup-note").textContent = `${source ? `Dari chat: “${source}”, jadi ` : "Diambil "}${formatPickup(order.pickup, new Date())}.`;
    const hint = pickupHint(order);
    byId("pickup-hint").hidden = !hint;
    byId("pickup-hint").textContent = hint && `${hint} Tanya pembelinya, atau isi sendiri.`;
    byId("add-to-list").textContent = isEditing ? "Simpan perubahan" : "Masukkan ke daftar";
    byId("add-to-list").disabled = !hasItems;
    closeQuestions();
  }

  function closeQuestions() {
    byId("keep-name").hidden = true;
    byId("add-to-list").hidden = false;
    showQuestion(byId("keep-question"), {});
  }

  function askName() {
    closeQuestions();
    name.value = "";
    byId("keep-name").hidden = false;
    byId("add-to-list").hidden = true;
    name.focus();
  }

  function ask(question) {
    closeQuestions();
    byId("add-to-list").hidden = true;
    showQuestion(byId("keep-question"), question);
    byId("keep-question").querySelector("button")?.focus();
  }

  return { update, askName, ask, closeQuestions };
}
