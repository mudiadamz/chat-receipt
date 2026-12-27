// When an order is picked up or brought. Read from the chat only when it is clear, and kept as a real date:
// "besok" must not move along when the list is opened a day later. The time stays in the words of the chat,
// because "jam 9" does not say morning or evening.
import { readLines } from "./parse-order.js";
import { DOUBT, MONTHS, ONE_CLOCK, ONE_DAY, ONE_TIME, blankDayChoice, findMarkedTimes, findPhrases, judge } from "./pickup-phrase.js";

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
/**
 * @param {string} text the whole chat
 * @param {{sender?: string, now: Date}} options `now`: the day the chat was pasted, for messages without a date
 * @returns {{date: string, time: string, source: string}|null} `date` as 2026-12-24, or empty
 *   when only a time was named. `source` the words it was read from
 */
export const readPickup = (text, options) => studyPickup(text, options).pickup;

/**
 * The pickup, and the lines it is about.
 * @returns {{pickup: object|null, understood: string[], quotes: string[], isDayNamed: boolean, isPast: boolean}} `understood`: the lines that say this pickup and
 *   nothing against it. `quotes`: what the chat says about the pickup, in its own words, to show when it is not clear.
 *   `isPast`: every day it names is before the day of the message
 */
export function studyPickup(text, { sender, now }) {
  const found = [];
  const times = [];
  const clocks = new Set();
  const lines = [];
  for (const line of readLines(String(text ?? ""), [])) {
    if (sender && line.sender && line.sender !== sender) continue;
    const words = line.text.replace(/\s+/g, " ").trim();
    const base = line.stamp === null ? now : readStamp(line.stamp, now);
    const inLine = [];
    const clocksInLine = [...words.matchAll(ONE_CLOCK)].map((match) => ({ start: match.index + match[1].length, phrase: match[2] }));
    for (const { phrase } of clocksInLine) clocks.add(phrase.toLowerCase());
    const phrases = findPhrases(words);
    const hasDoubt = DOUBT.test(words) || blankDayChoice(words) !== words;
    for (const { start, phrase, marker, isVague } of phrases) {
      const day = isVague ? null : resolve(phrase, base, now);
      const isPast = day !== null && day < toIso(base ?? now);
      const date = isPast && !WITH_YEAR.test(phrase) ? null : day; // a year that was written is not doubted
      const time = ONE_TIME.exec(phrase.replace(ONE_DAY, (whole, edge) => `${edge} `))?.[2] ?? "";
      const { isAbout, isAlone, isMoney } = judge({ words, start, phrase, marker, time });
      inLine.push({ date, isPast, time, source: phrase, start, phrase, isAbout, isAlone, isMoney, isClear: isAbout && date !== null && !hasDoubt });
    }
    const timesInLine = findMarkedTimes(words, phrases).map((time) => {
      const { isAbout } = judge({ words, ...time });
      return { ...time, source: time.phrase, isAbout, isClear: isAbout && !hasDoubt };
    });
    found.push(...inLine);
    times.push(...timesInLine);
    lines.push({ words, inLine, clocksInLine, timesInLine });
  }
  return {
    pickup: found.length > 0 ? settle(found, times, clocks) : settleTime(times, clocks),
    understood: lines.filter(({ inLine, timesInLine }) => [...inLine, ...timesInLine].some(({ isClear }) => isClear)).map(({ words }) => words),
    isDayNamed: found.length > 0,
    isPast: found.some(({ isAbout }) => isAbout) && found.every(({ isPast, isMoney }) => isPast || isMoney),
    quotes: [...found, ...times].some(({ isAbout }) => isAbout) ? [...new Set(lines.map((line) => quoteLine(line, clocks.size > 1)).filter(Boolean))] : [],
  };
}

function settle(found, times, clocks) {
  const [pickup] = found.filter(({ isClear }) => isClear);
  // Another day anywhere in the chat, or another time: maybe it was changed, so nobody knows.
  if (!pickup || clocks.size > 1 || found.some(({ date }) => date !== pickup.date)) return null;
  const time = [...found, ...times].find((other) => other.isClear && other.time)?.time ?? "";
  if (clocks.size === 1 && !time.toLowerCase().includes([...clocks][0])) return null;
  return { date: pickup.date, time, source: pickup.source };
}

// "diambil jam 9 ya", and no day anywhere.
function settleTime(times, clocks) {
  const [pickup] = times.filter(({ isClear }) => isClear);
  if (!pickup || clocks.size > 1 || times.some(({ time }) => time.toLowerCase() !== pickup.time.toLowerCase())) return null;
  if (clocks.size === 1 && !pickup.time.toLowerCase().includes([...clocks][0])) return null;
  return { date: "", time: pickup.time, source: pickup.source };
}

const WITH_YEAR = /\d{4}|\d\/\d{1,2}\/\d/;
const CLAUSE_END = /[,.;!]+(?= |$)/g;
const MOST_LETTERS = 120; // of one quote

// The part of a line that is about the pickup, up to a comma or the end of a sentence: "diambil minggu depan ya kak".
function quoteLine({ words, inLine, clocksInLine, timesInLine }, hasOtherTime) {
  const isLineAbout = inLine.some(({ isAbout }) => isAbout);
  const parts = inLine.filter(({ isAbout, isAlone, isMoney }) => isAbout || isAlone || (isLineAbout && !isMoney));
  parts.push(...timesInLine.filter(({ isAbout }) => isAbout));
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
  // Just past stays past, for the hint. Long past is next year: "5 Januari", said in December.
  // Last year's day is meant when it is at most 60 days back: "28 Desember", said in January. "17 Agustus" is an order far ahead.
  const [lastYear, date, nextYear] = [-1, 0, 1].map((ahead) => makeDate(base.getFullYear() + ahead, month, day));
  if (date && date < addDays(base, -180)) return nextYear;
  return lastYear >= addDays(base, -60) ? lastYear : date;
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
