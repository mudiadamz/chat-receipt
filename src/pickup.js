// When an order is picked up or brought. Read from the chat only when it is clear, and kept as a real date:
// "besok" must not move along when the list is opened a day later. The time stays in the words of the chat,
// because "jam 9" does not say morning or evening.
import { COUNT_UNITS, SIZE_UNITS } from "./order-words.js";
import { isFiller, normalize, tokenize } from "./order-tokens.js";
import { readLines } from "./parse-order.js";

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS = ["januari|jan", "februari|pebruari|feb", "maret|mar", "april|apr", "mei", "juni|jun", "juli|jul", "agustus|agst|agt|ags|agu",
  "september|sept|sep", "oktober|okt", "november|nopember|nov|nop", "desember|des"];

const WEEKDAY = "senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad";
const PART = "(?:pagi|siang|sore|malam|malem)";
const ABOUT = "(?:sebelum|sblm|setelah|sesudah|habis|abis|sekitar|sekitaran|paling lambat|paling telat|maksimal)";
const HOUR = "\\d{1,2}(?:[.:]\\d{2})?";
const CLOCK = `(?:${ABOUT} )?(?:jam|pukul|pkl) ?${HOUR}(?: ?- ?${HOUR})?(?: ${PART})?`;
const TIME = `(?:${PART} )?${CLOCK}|${PART}`;
const DATE = `(?:(?:tgl|tanggal) )?(?:\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{1,2}-\\d{1,2}-\\d{4}|\\d{1,2} (?:${MONTHS.join("|")})(?: \\d{4})?)|(?:tgl|tanggal) \\d{1,2}`;
const DAY = `(?:hari )?(?:hari ini|besok|bsk|lusa|nanti(?= (?:${TIME}))|malam (?:${WEEKDAY})|(?:${WEEKDAY})(?: (?:ini|depan))?|${DATE})`;
const BETWEEN = "[ ,()]+";
const MARKER = "(?:(?:di)?(?:ambil|jemput|antar|anter|kirim)(?:nya)?|buat|untuk|utk)";
const POLITE = "(?:(?:pas|ya|aja|saja|sendiri|kak|bu|pak|mas|mba|mbak|bang) )*";
const START = "(^|[^\\p{L}\\p{N}/.:-])";
const END = "(?![\\p{L}\\p{N}/])";

const PHRASE = new RegExp(
  `${START}((${MARKER} ${POLITE})?(?:(?:${TIME})${BETWEEN})?(?:${DAY})(?:${BETWEEN}(?:${DAY}))*(?:${BETWEEN}(?:${TIME}))?)${END}`, "giu",
);
const ONE_DAY = new RegExp(`${START}(${DAY})${END}`, "giu");
const ONE_CLOCK = new RegExp(`${START}(${CLOCK})${END}`, "giu");
const ONE_TIME = new RegExp(`${START}(${TIME})${END}`, "iu");
const EVERY_TIME = new RegExp(`${START}(${TIME})${END}`, "giu");
const CLAUSE_END = /[,.;!]+(?= |$)/g;
const DOUBT = /\?|(?:^|[^\p{L}])(?:kalau|kalo|klo|atau|jangan|jgn|gak|ga|gk|nggak|ngga|enggak|tidak|tdk|belum|blm|mungkin|kayaknya|bisa|boleh|batal|gajadi|kapan)(?!\p{L})/iu;
const MONEY = /(?:^|[^\p{L}])(?:transfer|ditransfer|tf|trf|bayar|dibayar|bayarnya|uang|uangnya|dp|lunas|pelunasan|bukti|rekening|rek|sisanya)(?!\p{L})/iu;
const FRACTION = /^(?:1\/[2348]|3\/4)$/;

/**
 * @param {string} text the whole chat
 * @param {{sender?: string, now: Date}} options `now`: the day the chat was pasted, for messages without a date
 * @returns {{date: string, time: string, source: string}|null} `date` as 2026-12-24, `source` the words it was read from
 */
export const readPickup = (text, options) => studyPickup(text, options).pickup;

/**
 * The pickup, and the lines it is about.
 * @returns {{pickup: object|null, understood: string[], quotes: string[]}} `understood`: the lines that say this pickup and
 *   nothing against it. `quotes`: what the chat says about the pickup, in its own words, to show when it is not clear
 */
export function studyPickup(text, { sender, now }) {
  const found = [];
  const clocks = new Set();
  const lines = [];
  for (const line of readLines(String(text ?? ""), [])) {
    if (sender && line.sender && line.sender !== sender) continue;
    const words = line.text.replace(/\s+/g, " ").trim();
    const base = line.stamp === null ? now : readStamp(line.stamp, now);
    const inLine = [];
    const clocksInLine = [...words.matchAll(ONE_CLOCK)].map((match) => ({ start: match.index + match[1].length, phrase: match[2] }));
    for (const { phrase } of clocksInLine) clocks.add(phrase.toLowerCase());
    for (const { start, phrase, marker } of findPhrases(words)) {
      const date = resolve(phrase, base, now);
      const time = ONE_TIME.exec(phrase.replace(ONE_DAY, (whole, edge) => `${edge} `))?.[2] ?? "";
      const { isAbout, isAlone, isMoney } = judge({ words, start, phrase, marker, time });
      inLine.push({ date, time, source: phrase, start, phrase, isAbout, isAlone, isMoney, isClear: isAbout && date !== null && !DOUBT.test(words) });
    }
    found.push(...inLine);
    lines.push({ words, inLine, clocksInLine });
  }
  return {
    pickup: settle(found, clocks),
    understood: lines.filter(({ inLine }) => inLine.some(({ isClear }) => isClear)).map(({ words }) => words),
    quotes: found.some(({ isAbout }) => isAbout) ? [...new Set(lines.map((line) => quoteLine(line, clocks.size > 1)).filter(Boolean))] : [],
  };
}

function settle(found, clocks) {
  const [pickup] = found.filter(({ isClear }) => isClear);
  // Another day anywhere in the chat, or another time: maybe it was changed, so nobody knows.
  if (!pickup || clocks.size > 1 || found.some(({ date }) => date !== pickup.date)) return null;
  const time = found.find((other) => other.isClear && other.time)?.time ?? "";
  if (clocks.size === 1 && !time.toLowerCase().includes([...clocks][0])) return null;
  return { date: pickup.date, time, source: pickup.source };
}

function findPhrases(words) {
  return [...words.matchAll(PHRASE)]
    .map((match) => ({ start: match.index + match[1].length, phrase: match[2], marker: match[3] }))
    .filter(({ start, phrase }) => !isAmount(phrase, words.slice(start + phrase.length)));
}

const MOST_LETTERS = 120; // of one quote

// The part of a line that is about the pickup, up to a comma or the end of a sentence: "diambil minggu depan ya kak".
function quoteLine({ words, inLine, clocksInLine }, hasOtherTime) {
  const isLineAbout = inLine.some(({ isAbout }) => isAbout);
  const parts = inLine.filter(({ isAbout, isAlone, isMoney }) => isAbout || isAlone || (isLineAbout && !isMoney));
  // "eh jam 10 aja", after "diambil besok jam 9"
  if (hasOtherTime) parts.push(...clocksInLine.filter(({ start, phrase }) => judge({ words, start, phrase, time: phrase }).isAlone));
  if (parts.length === 0) return "";
  const first = Math.min(...parts.map(({ start }) => start));
  const last = Math.max(...parts.map(({ start, phrase }) => start + phrase.length));
  const from = Math.max(0, ...[...words.slice(0, first).matchAll(CLAUSE_END)].map((match) => match.index + match[0].length));
  const next = words.slice(last).search(CLAUSE_END);
  let quote = words.slice(from, next < 0 ? words.length : last + next).trim();
  // The doubt can be in another part of the line: "kalau tidak hujan, diambil besok".
  if (DOUBT.test(words) && !DOUBT.test(quote) && words.length <= MOST_LETTERS) quote = words;
  return quote.length > MOST_LETTERS ? `${quote.slice(0, MOST_LETTERS).trim()}…` : quote;
}

/** What is left of a text without the days and times of a pickup. */
export function withoutPickup(text) {
  let rest = "";
  let end = 0;
  for (const { start, phrase } of findPhrases(text)) {
    rest += `${text.slice(end, start)} `;
    end = start + phrase.length;
  }
  return (rest + text.slice(end)).replace(EVERY_TIME, (whole, edge) => `${edge} `);
}

// "1/2 kg ayam" and "sabtu 1/2 kg": a quantity, not the first of February.
function isAmount(phrase, after) {
  const [last] = phrase.split(" ").slice(-1);
  const next = /^ ?(\p{L}+)/u.exec(after)?.[1].toLowerCase();
  if (!/^\d+\/\d+$/.test(last)) return false;
  return COUNT_UNITS.has(next) || SIZE_UNITS.has(next) || (FRACTION.test(last) && next !== undefined && !/tgl|tanggal/i.test(phrase));
}

const MOST_AROUND = 200; // letters

// `isAbout`: the words are about a pickup. `isAlone`: without "diambil", but they say nothing else, like "eh lusa aja ya".
function judge({ words, start, phrase, marker, time }) {
  const before = words.slice(0, start).split(/[,.;!]/).at(-1);
  const after = words.slice(start + phrase.length).split(/[,.;!]/)[0];
  if (MONEY.test(before) || MONEY.test(after)) return { isMoney: true, isAlone: false, isAbout: false };
  if (marker) return { isMoney: false, isAlone: false, isAbout: true };
  // Without "diambil" the words must say nothing else, and more than only "besok" or "Sabtu".
  // Nobody writes this many polite words, and a long line must not be read again for each of its days.
  const isAlone = before.length + after.length <= MOST_AROUND && tokenize(normalize(`${before} ${after}`)).every(isFiller);
  return { isMoney: false, isAlone, isAbout: isAlone && (/\d/.test(phrase) || time !== "") };
}

// All days named in the phrase must be the same day: "besok, Kamis 24/12".
function resolve(phrase, base, now) {
  const dates = [];
  const weekdays = [];
  for (const [, , named] of phrase.matchAll(ONE_DAY)) {
    const name = named.toLowerCase().replace(/^hari (?!ini)/, "");
    const weekday = weekdayOf(name);
    if (name.startsWith("malam ")) return null; // "malam Minggu" is Saturday evening
    if (weekday >= 0) weekdays.push({ weekday, isPlain: !/ (?:ini|depan)$/.test(name) || (weekday > 0 && name.endsWith(" ini")) });
    else if (/^\D*$/.test(name)) dates.push(base && addDays(base, name === "lusa" ? 2 : /^(?:besok|bsk)$/.test(name) ? 1 : 0));
    else dates.push(readDate(name, base ?? now));
  }
  if (dates.length === 0) {
    const [{ weekday, isPlain }] = weekdays;
    const ahead = base ? (weekday - base.getDay() + 7) % 7 : 0;
    // On a Saturday, "Sabtu" can be today or next week.
    if (weekdays.length > 1 || !isPlain || ahead === 0) return null;
    return toIso(addDays(base, ahead));
  }
  const [first] = dates;
  if (!first || dates.some((date) => !date || toIso(date) !== toIso(first))) return null;
  return weekdays.every(({ weekday }) => weekday === first.getDay()) ? toIso(first) : null;
}

function weekdayOf(name) {
  const [word] = name.split(" ");
  if (word === "ahad") return 0;
  return DAY_NAMES.findIndex((day) => day.toLowerCase() === word.replace("'", ""));
}

function readDate(name, base) {
  const text = name.replace(/^(?:tgl|tanggal) /, "");
  const written = new RegExp(`^(\\d{1,2}) (${MONTHS.join("|")})(?: (\\d{4}))?$`).exec(text);
  const [day, month, year] = written
    ? [Number(written[1]), MONTHS.findIndex((names) => names.split("|").includes(written[2])) + 1, Number(written[3] ?? 0)]
    : text.split(/[/-]/).map(Number);
  const today = startOfDay(base);
  if (month === undefined) { // "tgl 26": this month or the next one, when it is near
    const candidates = [0, 1].map((ahead) => {
      const first = new Date(base.getFullYear(), base.getMonth() + ahead, 1);
      return makeDate(first.getFullYear(), first.getMonth() + 1, day);
    });
    const next = candidates.find((date) => date && date >= today);
    return next && next <= addDays(base, 21) ? next : null;
  }
  if (year) return makeDate(year < 100 ? 2000 + year : year, month, day);
  // Just past is unclear. Long past is next year: "5 Januari", said in December.
  const date = makeDate(base.getFullYear(), month, day);
  if (!date || date >= today) return date;
  return date < addDays(base, -180) ? makeDate(base.getFullYear() + 1, month, day) : null;
}

// The day in "[23/12 14.05] ", or null when it is not clear. Some phones write 12/23.
function readStamp(stamp, now) {
  const parts = /(\d{1,4})([/-])(\d{1,2})(?:\2(\d{2,4}))?/.exec(stamp);
  if (!parts) return null;
  const [a, b, c] = [Number(parts[1]), Number(parts[3]), parts[4] === undefined ? null : Number(parts[4])];
  if (a > 31) return c === null ? null : makeDate(a, b, c);
  const years = c === null ? [now.getFullYear(), now.getFullYear() - 1] : [c < 100 ? 2000 + c : c];
  const possible = (day, month) => years.map((year) => makeDate(year, month, day)).find((date) => date && date <= addDays(now, 1));
  const candidates = [possible(a, b), possible(b, a)].filter((date) => date && date >= addDays(now, c === null ? -60 : -400));
  return new Set(candidates.map(toIso)).size === 1 ? candidates[0] : null;
}

function makeDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** A date as 2026-12-24, in the time zone of the phone. */
export function toIso(date) {
  const pad = (value, length = 2) => String(value).padStart(length, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 2026-12-24 as a date, or null when it is not one. */
export function fromIso(text) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return parts && makeDate(Number(parts[1]), Number(parts[2]), Number(parts[3]));
}

const NEAR = new Map([[-1, "kemarin"], [0, "hari ini"], [1, "besok"]]);

/** The day in words. With `now` also "besok", which is only right today, so a text to send goes without it. */
export function formatPickup(pickup, now = null) {
  if (!pickup || (!pickup.date && !pickup.time)) return "";
  const date = fromIso(pickup.date);
  if (!date) return `${pickup.time}, tanggalnya belum diisi`;
  const near = now ? NEAR.get(Math.round((date - startOfDay(now)) / 86_400_000)) : "";
  const year = now?.getFullYear() === date.getFullYear() ? "" : ` ${date.getFullYear()}`;
  const day = `${DAY_NAMES[date.getDay()]} ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}${year}`;
  return [near, day, pickup.time].filter(Boolean).join(", ");
}

export function isPickup(value) {
  return typeof value?.date === "string" && typeof value.time === "string" && (value.source === null || typeof value.source === "string")
    && (value.date === "" || Boolean(fromIso(value.date)));
}
