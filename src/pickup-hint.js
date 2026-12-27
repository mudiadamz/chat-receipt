// What to do with the lines about a pickup: those that were understood are not unread, and those without a clear day
// are quoted, so that the seller can ask or fill it in. Only for the page, never for the buyer.
import { isFiller, normalize, tokenize } from "./order-tokens.js";
import { fromIso, studyPickup } from "./pickup.js";
import { blankDayChoice, withoutAsking, withoutPickup } from "./pickup-phrase.js";

const MOST_QUOTES = 3;

// Words around a pickup that ask for nothing more. Filler that can be an order or a request is not in here.
const REQUEST = /^(?:(?:di)?tambah(?:in|an)?|nambah|minta|mnta|harga(?:nya)?|hrg|seharga|sebanyak|sebesar|rupiah)$/i;
const AROUND = /^(?:(?:di)?(?:ambil|jemput|antar|anter|kirim)(?:nya)?|sendiri|pas|nanti|terima|kasih|terimakasih|kalau|kalo|klo|atau|mungkin|kayaknya|kapan|jadi|jadinya)$/i;
const ASKED = /(?:^|[^\p{L}])(?:bisa|boleh)(?!\p{L}).*?[^\p{L}](ga|gak|gk|nggak|ngga|enggak|tidak|tdk)(?: (?:ya|kak|ka|kk|bu|pak|mas|mba|mbak|bang|min))* ?\??$/iu;

const study = ({ text, sender, pastedOn }) => studyPickup(text, { sender, now: fromIso(pastedOn) ?? new Date() });
const keyOf = (words) => `pickup|${words}`;

// The quotes to show now. A clear day that the seller took away needs none.
function openQuotes(order, { pickup, quotes }) {
  const isPersonAsked = order.sender === null && order.senders.length > 1;
  if (order.pickup?.date || isPersonAsked || (pickup?.date && new Set(order.ignored).has(keyOf(pickup.source)))) return [];
  return quotes.slice(-MOST_QUOTES); // the last words count most
}

/** One calm sentence for next to the empty date, or "". */
export function pickupHint(order) {
  const reading = study(order);
  const quotes = openQuotes(order, reading);
  const problem = reading.isPast ? "Tanggalnya sudah lewat" : reading.isDayNamed ? "Tanggalnya belum jelas" : "Harinya belum disebut";
  return quotes.length > 0 ? `${problem}: ${quotes.map((quote) => `“${quote}”`).join(" dan ")}.` : "";
}

/** Whether the chat says anything about a pickup. */
export const hasPickupLine = (order) => study(order).quotes.length > 0;

/** What has to be remembered as seen when the seller fills in the pickup. */
export function pickupKeys(order) {
  if (order.pickup?.source) return [keyOf(order.pickup.source)];
  return openQuotes(order, study(order)).map(keyOf);
}

/** The unread lines without what they say about a pickup, when the page shows that somewhere else. */
export function withoutPickupLines(order, unread) {
  if (unread.length === 0) return unread;
  const known = knownLines(order).map((line) => ({ line, plain: blankDayChoice(line) }));
  if (known.length === 0) return unread;
  return unread.flatMap((entry) => {
    const text = findRest(entry.text, known);
    if (text === entry.text) return [entry];
    return text ? [{ ...entry, text, reason: /\d/.test(normalize(text)) ? "number" : "no_number" }] : [];
  });
}

function knownLines(order) {
  const reading = study(order);
  const ignored = new Set(order.ignored);
  const { pickup, understood, quotes } = reading;
  // Another day than the one that is filled in stays unread: the buyer may have changed it.
  const isUsed = pickup && (ignored.has(keyOf(pickup.source)) || (order.pickup && (!pickup.date || order.pickup.date === pickup.date)
    && (!pickup.time || order.pickup.time.toLowerCase() === pickup.time.toLowerCase())));
  if (isUsed) return understood;
  return [...openQuotes(order, reading), ...quotes.filter((quote) => ignored.has(keyOf(quote)))];
}

// Whole parts, up to a comma or the end of a sentence, are taken off at the start and at the end.
function findRest(text, known) {
  const isKnown = (part) => {
    const words = part.replace(/\s+/g, " ").trim();
    const found = known.find(({ line }) => line.includes(words));
    if (!found) return false;
    const start = found.line.indexOf(words);
    return saysOnlyPickup(found.plain.slice(start, start + words.length));
  };
  if (isKnown(text)) return "";
  const parts = [...text.matchAll(/.*?(?:[,.;!]+(?=\s|$)|$)/gu)].map(([part]) => part).filter(Boolean);
  const plain = (part) => part.replace(/[\s,.;!]+$/, "");
  while (parts.length > 0 && isKnown(plain(parts[0]))) parts.shift();
  while (parts.length > 0 && isKnown(plain(parts.at(-1)))) parts.pop();
  const rest = plain(parts.join("")).trim();
  return rest === plain(text).trim() ? text : rest;
}

function saysOnlyPickup(words) {
  const question = ASKED.exec(words)?.[1].toLowerCase();
  return tokenize(normalize(withoutPickup(withoutAsking(words)))).every((token) => {
    const word = token.text.toLowerCase();
    return (isFiller(token) && !REQUEST.test(word)) || AROUND.test(word) || word === question;
  });
}
