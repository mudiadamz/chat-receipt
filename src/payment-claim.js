// What a buyer says about having paid: "sudah lunas ya kak", "udah aku transfer 30rb". It is only what somebody says,
// so it never counts as money. The seller sees it and decides.
import { isFiller, normalize, tokenize } from "./order-tokens.js";
import { CLAIM_WORDS } from "./order-words.js";
import { readLines } from "./parse-order.js";

const START = "(^|[^\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const ME = "(?:aku|saya|sy|ak|ku|gw|gue|kita|kami|tak)";
const DONE = "(?:(?:udah+|sudah+|udh|sdh|dah|uda|wes|wis|sampun|barusan|baru aja|baru saja)|(?:tadi|td)(?: (?:pagi|siang|sore|malam))?)";
const BETWEEN = `(?:(?:${ME}|semua|semuanya|langsung|juga|jg|barusan|tadi|full|di|melakukan|berhasil) )*`;
const POLITE = "(?:ya+h?|y|iya|kak+|kakak|ka|bu|pak|mas|mba|mbak|bang|sis|gan|min|nih|ini|deh|dong|kok|lho|loh|sih|nggih|njih|makasih|mksh|semua|semuanya)";

// The words for paying, and what the page calls them.
const FULL = "(?:(?:ku)?lunas(?:in|i)?|dilunas(?:in|i)|pelunasan(?:nya)?)";
const PAY = "(?:(?:ku|di|ter)?bayar(?:in|kan)?|pembayaran(?:nya)?)";
const WALLET = "(?:(?:via|lewat|pakai|pake) )?(?:qris|gopay|ovo|dana|shopeepay)";
const SEND = "(?:(?:ku|di?)?(?:transfer|tranfer|trasfer|trnsfr|tf|trf)(?:in|kan)?|transfer(?:an)?(?:nya)?|tf(?:nya|an)|kirim (?:uang|duit|bukti)(?:nya)?)";
const DOWN = "(?:dp(?:[ -]?nya)?|uang muka(?:nya)?|panjar)";
const PAYING = `(?:${FULL}|${PAY}|${SEND}|${DOWN})`;
const SAID = [["DP", DOWN], ["lunas", FULL], ["bayar", `(?:${PAY}|${WALLET})`], ["transfer", SEND]].map(([word, pattern]) => [word, new RegExp(START + pattern + END, "iu")]);

const AMOUNT = "(?:rp\\.? ?)?\\d[\\d.,]* ?(?:rb|ribu|k|jt|juta|%)?";
// What may come before the end of the question, or before "sisanya": "udah transfer 50rb ke bca belum ya".
const DETAILS = `(?: (?:${POLITE}|${AMOUNT}|ke|via|lewat|pakai|pake|rekening|rek|bca|bri|bni|bsi|mandiri|gopay|ovo|dana|shopeepay|qris))*`;
const CLAIMS = [
  `${PAYING}(?: ${AMOUNT})? ${DONE}(?: ${BETWEEN}(?:masuk|${PAYING}|(?:di)?kirim))?`, // "dp 50rb udah ditransfer", "transfernya udah ya"
  `${DONE} ${BETWEEN}${PAYING}(?: (?:${DOWN}|lunas))?`, // "udah aku transfer", "udah tf dp"
  `${DONE} ${WALLET}(?=${DETAILS}$)`, // "udah qris ya kak"
  `(?:uang|duit)(?:nya)?(?: ${AMOUNT})? ${DONE} ${BETWEEN}(?:masuk|(?:di)?kirim)`,
  `(?:ini|nih|ni|berikut) bukti (?:transfer|tf|trf|bayar|pembayaran) ?(?:nya)?`,
].map((pattern) => new RegExp(`${START}(${pattern})${END}`, "iu"));
const ONLY_PAID = new RegExp(`${START}(lunas)(?: ${POLITE})*$`, "iu"); // "lunas ya kak"

// "kalau udah lunas", "besok aku udah transfer", "yang udah lunas": not said about now, or not about this order.
const CONDITION = new RegExp(`${START}(?:kalau|kalo|klo|klu|jika|jk|bila|misal|misalnya|asal|asalkan|setelah|stlh|sesudah|habis|abis|sebelum|sampai|sampe|nunggu|tunggu|biar|supaya|apakah|pas)${END}`, "iu");
const NOT_YET = new RegExp(`${START}(?:apa|yang|yg|harus|wajib|dianggap|(?:nanti|ntar|besok|bsk|lusa|mau|akan|bakal)(?: (?:pagi|siang|sore|malam|${ME}))*)(?: ${POLITE})* $`, "iu");
const PICKUP_DAY = /(?:buat|untuk|utk|(?:di)?(?:ambil|kirim|antar|jemput)(?:nya)?)(?: (?:besok|bsk|nanti|lusa))+/giu;
const OTHER_ORDER = new RegExp(`${START}(?:yang|yg|pesanan|orderan|utang|hutang|tagihan)(?: \\p{L}+)? (?:kemarin|kmrn|kemaren|lalu|sebelumnya)${END}`, "iu");
const ASKED = new RegExp(`^${DETAILS}(?:(?: (?:apa|atau))? (?:belum|blm|blum|kan)(?: ${POLITE})*\\??$| (?:berapa|brp)${END}|\\?$)`, "iu");
const FAILED = new RegExp(`${START}(?:gagal|error|eror)${END}`, "iu");
// "udah transfer sisanya" is all of it, "udah bayar ongkirnya" is not. Also in front: "sisanya udah aku transfer".
const WHAT = "(sisa|kekurangan|setengah|separuh|separo|sebagian|ongkir)(?:nya)?";
const WHAT_AFTER = new RegExp(`^${DETAILS} ${WHAT}${END}`, "iu");
const WHAT_BEFORE = new RegExp(`${START}${WHAT}(?: (?:${POLITE}|${AMOUNT}))* $`, "iu");

/**
 * What everyone in the chat says about having paid; of one person the last thing that says the most.
 * @param {string} text the whole chat
 * @param {{sender?: string}} options only the lines of this sender
 * @returns {{by: string|null, word: string, isFull: boolean, isPart: boolean, amount: number|null, source: string}[]}
 *   `by` is only a name when the chat has several senders and none was chosen. `isFull`: nothing is left to
 *   pay, `isPart`: something is. With neither, nobody knows
 */
export function readClaims(text, { sender } = {}) {
  const senders = [];
  const said = new Map();
  for (const line of readLines(String(text ?? ""), senders)) {
    if (sender && line.sender && line.sender !== sender) continue;
    for (const clause of splitClauses(line.text)) {
      const claim = readClause(clause);
      const before = said.get(line.sender);
      // "udah dp 50rb" and later "udah aku transfer": the same money, said again.
      const saysLess = before && claim && !claim.isFull && claim.amount === null && (claim.word !== "DP" || before.isFull || before.amount !== null);
      if (claim && !saysLess) said.set(line.sender, claim);
    }
  }
  const isNamed = !sender && senders.length > 1;
  return [...said].map(([by, claim]) => ({ by: isNamed ? by : null, ...claim }));
}

// Up to a comma, a bracket or the end of a sentence. A question mark stays, and 1,5jt, 50.000,- and (30rb) are one number.
const splitClauses = (line) => line.replace(/\s+/g, " ").replace(/\((\d[^()]*)\)/g, "$1").split(/,(?![\d-])|[.!;]+(?= |$)|\((?= ?\p{L})|\)|(\?+)/u)
  .reduce((clauses, part = "") => {
    if (part.startsWith("?")) clauses[clauses.length - 1] += "?";
    else clauses.push(part.trim());
    return clauses;
  }, [])
  .filter(Boolean);

function readClause(clause) {
  const found = findClaim(clause);
  if (!found) return null;
  const { before, words, after } = found;
  const context = before.replace(PICKUP_DAY, " ");
  if (CONDITION.test(context) || NOT_YET.test(context) || OTHER_ORDER.test(context) || ASKED.test(after) || FAILED.test(after)) return null;
  const word = SAID.find(([, pattern]) => pattern.test(words))?.[0] ?? "transfer"; // "uangnya udah aku kirim"
  const isLoose = word === "bayar" || word === "transfer"; // may be for all of it or not
  const what = isLoose ? (WHAT_AFTER.exec(after)?.[1] ?? WHAT_BEFORE.exec(before)?.[2])?.toLowerCase() : undefined;
  const isRest = what === "sisa" || what === "kekurangan";
  return {
    word: isRest ? `${word} sisanya` : what ? `${word} ${what}` : word, isFull: isRest || word === "lunas", isPart: word === "DP" || (what !== undefined && !isRest),
    amount: readAmount(found), source: clause,
  };
}

function findClaim(clause) {
  for (const pattern of CLAIMS) {
    const match = pattern.exec(clause);
    if (match) return cut(clause, match);
  }
  const match = ONLY_PAID.exec(clause);
  if (!match) return null;
  // "lunas ya kak" alone or right behind the order, not "belum lunas" and "mau lunas".
  const found = cut(clause, match);
  const last = tokenize(normalize(found.before)).at(-1);
  return !last || isFiller(last) || last.type === "price" || last.type === "number" ? found : null;
}

function cut(clause, match) {
  const start = match.index + match[1].length;
  const end = start + match[2].length;
  return { before: clause.slice(0, start), words: clause.slice(start, end), after: clause.slice(end) };
}

// One clear amount behind the words, inside them, or alone in front of them: "30rb udah aku transfer".
function readAmount({ before, words, after }) {
  for (const text of [`${words} ${after}`, before]) {
    const tokens = tokenize(normalize(text));
    const amounts = tokens.filter(isAmount);
    if (text === before && !tokens.every((token) => isAmount(token) || isKnown(token))) return null;
    if (amounts.length > 0) return amounts.length === 1 ? valueOf(amounts[0]) : null;
  }
  return null;
}

const isAmount = (token) => token.type === "price" || token.type === "number";
const isKnown = (token) => isFiller(token) || token.type === "equals" || CLAIM_WORDS.has(token.text.toLowerCase());
const valueOf = (token) => (token.type === "price" ? token.checks.length === 0 : !token.unit && token.value >= 1_000) ? token.value : null;

// "dp dulu 20rb boleh?", "boleh dp 20rb ga kak", "dp 20rb ya?". Read with every amount written as #.
const SOFT = `(?:${POLITE}|dulu|dl|aja|saja|aj|segitu|gitu|kan)`;
const NO = "(?:ga|gak|gk|nggak|ngga|enggak|engga|tidak|tdk)";
const LEAVE = `(?:boleh|bolehkah|blh|bole|bisa|bisakah|gapapa|gakpapa|ngapapa|nggapapa|gpp|${NO} (?:papa|apa-apa|apa apa))(?: (?:apa|atau))?(?: ${NO})?`;
const REST = "(?:sisa(?:nya)?(?: \\p{L}+){1,5}? )?"; // "sisanya pas ambil boleh?"
const ASKED_DOWN = `(?:${DOWN}(?: ${SOFT})* #|# (?:${SOFT} )*${DOWN})(?: ${SOFT})*`;
const PAY_WORD = `(?:${SOFT}|${ME}|kalau|kalo|klo|bayar|transfer|tf|trf|kasih|pakai|pake)`;
const LEAVE_BEFORE = new RegExp(`${START}${LEAVE}(?: ${PAY_WORD})* ${ASKED_DOWN}${END}`, "iu"); // "boleh dp 20rb"
const LEAVE_BEHIND = new RegExp(`${START}${ASKED_DOWN} ${REST}${LEAVE}(?: ${SOFT})*$`, "iu"); // "dp 20rb boleh"
const ENDS_WITH_DOWN = new RegExp(`${START}${ASKED_DOWN}$`, "iu");
const ONLY_LEAVE = new RegExp(`^(?:${SOFT} )*${REST}${LEAVE}(?: ${SOFT})*$`, "iu");
const ONLY_SOFT = new RegExp(`^${SOFT}(?: ${SOFT})*$`, "iu");
const ALREADY = new RegExp(`${START}${DONE}${END}`, "iu"); // "udah dp 50rb ya?" asks whether it came in

/** Whether the DP in the chat is only a question: "dp dulu 20rb boleh?". A question about anything else does not count. */
export function asksDeposit(text, { sender } = {}) {
  if (!mentionsDeposit(text)) return false;
  const clauses = readLines(String(text), []).filter((line) => !(sender && line.sender && line.sender !== sender))
    .flatMap((line) => splitClauses(line.text).map((clause) => ({ clause, by: line.sender })));
  // The first DP with an amount is the one that is read.
  const i = clauses.findIndex(({ clause }) => mentionsDeposit(clause) && /#/.test(withoutAmounts(clause)));
  if (i < 0) return false;
  const words = withoutAmounts(clauses[i].clause);
  if (ALREADY.test(words)) return false;
  if (LEAVE_BEFORE.test(words) || LEAVE_BEHIND.test(words)) return true;
  if (!ENDS_WITH_DOWN.test(words)) return false;
  if (clauses[i].clause.endsWith("?")) return true;
  // "dp dulu 20rb ya, boleh?", also in the next message of the same person.
  const next = clauses[i + 1];
  if (next?.by !== clauses[i].by) return false;
  const nextWords = withoutAmounts(next.clause);
  return ONLY_LEAVE.test(nextWords) || (next.clause.endsWith("?") && ONLY_SOFT.test(nextWords));
}

const withoutAmounts = (clause) => tokenize(normalize(clause)).map((token) => (isAmount(token) ? "#" : token.text)).join(" ");

/** Whether a DP is named anywhere, also by the seller: "dp 15rb dulu ya kak", and then "udah aku transfer". */
export const mentionsDeposit = (text) => SAID[0][1].test(text);

/** Whether an unread line says nothing more than one of these claims. */
export function coversClaim(claims, text) {
  const tokens = tokenize(normalize(text));
  const plain = (words) => ` ${words.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return claims.some(({ source, amount }) => plain(source).includes(plain(text))
    && tokens.every((token) => (isAmount(token) ? amount !== null && valueOf(token) === amount : isKnown(token))));
}
