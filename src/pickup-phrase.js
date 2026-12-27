// The words for a day and a time in a chat: "diambil Rabu jam 9", "buat 26 Desember". Which date that is, is read in pickup.js.
import { COUNT_UNITS, SIZE_UNITS } from "./order-words.js";
import { isFiller, normalize, tokenize } from "./order-tokens.js";

export const MONTHS = ["januari|jan", "februari|pebruari|feb", "maret|mar", "april|apr", "mei", "juni|jun", "juli|jul", "agustus|agst|agt|ags|agu",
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
// Days without a date: "akhir bulan", "2 minggu lagi". Only read behind a word like "diambil".
const VAGUE = "(?:(?:awal|pertengahan|tengah|akhir) (?:bulan|minggu|tahun)|(?:bulan|tahun) depan"
  + "|(?:\\d{1,2} ?|se|satu |dua |tiga |empat |lima |enam |beberapa )(?:hari|minggu|bulan) lagi|minggu ke[ -]?(?:\\d|dua|tiga|empat))(?: (?:ini|depan))?";

const PHRASE = new RegExp(
  `${START}((${MARKER} ${POLITE})?(?:(?:${TIME})${BETWEEN})?(?:${DAY})(?:${BETWEEN}(?:${DAY}))*(?:${BETWEEN}(?:${TIME}))?)${END}`, "giu",
);
const VAGUE_PHRASE = new RegExp(`${START}((${MARKER} ${POLITE})(?:(?:${TIME})${BETWEEN})?${VAGUE}(?:${BETWEEN}(?:${TIME}))?)${END}`, "giu");
const MARKED_TIME = new RegExp(`${START}((${MARKER}) ${POLITE}(${TIME}))${END}`, "giu");
const WITH_MONTH = new RegExp(`(?:^|\\D)\\d{1,2} (?:${MONTHS.join("|")})${END}`, "iu");
export const ONE_DAY = new RegExp(`${START}(${DAY})${END}`, "giu");
export const ONE_CLOCK = new RegExp(`${START}(${CLOCK})${END}`, "giu");
export const ONE_TIME = new RegExp(`${START}(${TIME})${END}`, "iu");
const EVERY_TIME = new RegExp(`${START}(${TIME})${END}`, "giu");
export const DOUBT = /\?|(?:^|[^\p{L}])(?:kalau|kalo|klo|atau|jangan|jgn|gak|ga|gk|nggak|ngga|enggak|tidak|tdk|belum|blm|mungkin|kayaknya|bisa|boleh|batal|gajadi|kapan)(?!\p{L})/iu;
const MONEY = /(?:^|[^\p{L}])(?:transfer|ditransfer|tf|trf|bayar|dibayar|bayarnya|uang|uangnya|dp|lunas|pelunasan|bukti|rekening|rek|sisanya)(?!\p{L})/iu;
const FRACTION = /^(?:1\/[2348]|3\/4)$/;

/** The days named in a text, with what stands around them: "diambil besok jam 9". `isVague`: a day without a date. */
export function findPhrases(words) {
  const vague = [...words.matchAll(VAGUE_PHRASE)].map((match) => ({ ...readMatch(match), isVague: true }));
  const phrases = [...words.matchAll(PHRASE)].map(readMatch)
    .filter(({ start, phrase }) => !isAmount(phrase, words.slice(start + phrase.length)));
  if (vague.length === 0) return phrases;
  // In "diambil 2 minggu lagi" the "minggu" is no Sunday.
  return [...withoutOverlap(phrases, vague), ...vague].sort((a, b) => a.start - b.start);
}

const readMatch = (match) => ({ start: match.index + match[1].length, phrase: match[2], marker: match[3], isVague: false });
const endOf = ({ start, phrase }) => start + phrase.length;

// What does not touch any of the others. Both are in the order of the text, so each is looked at once.
function withoutOverlap(phrases, others) {
  let next = 0;
  return phrases.filter((phrase) => {
    while (next < others.length && endOf(others[next]) <= phrase.start) next++;
    return next === others.length || others[next].start >= endOf(phrase);
  });
}

/** "sabtu apa minggu": here "apa" is "atau". It is left blank, at the same length, only between two days that are next to it. */
export function blankDayChoice(words) {
  if (!/ apa /i.test(words)) return words;
  let text = words;
  const phrases = findPhrases(words);
  for (const [i, next] of phrases.entries()) {
    const start = i > 0 ? endOf(phrases[i - 1]) : next.start;
    const between = words.slice(start, next.start);
    if (/^,? apa $/i.test(between)) text = text.slice(0, start) + " ".repeat(between.length) + text.slice(next.start);
  }
  return text;
}

/** Times behind a word like "diambil", without a day: "diambil jam 9 ya". Not "jam 9 malam ini", which is today. */
export function findMarkedTimes(words, phrases) {
  const times = [...words.matchAll(MARKED_TIME)]
    .map((match) => ({ ...readMatch(match), time: match[4] }))
    // "2 box buat siang" is lunch.
    .filter((found) => !/^ ini(?!\p{L})/iu.test(words.slice(endOf(found), endOf(found) + 5)) && (/\d/.test(found.time) || !/^(?:buat|untuk|utk)$/i.test(found.marker)));
  return withoutOverlap(times, phrases);
}

/** Whether a line says something about a pickup. */
export function mentionsPickup(words) {
  const phrases = findPhrases(words);
  const isAbout = (found) => judge({ words, time: ONE_TIME.exec(found.phrase)?.[2] ?? "", ...found }).isAbout;
  return phrases.some(isAbout) || findMarkedTimes(words, phrases).some(isAbout);
}

/**
 * Take the days that look like goods out of a line: "26 Desember" in "10 risol 5rb diambil 26 Desember" is not 26 of something.
 * @returns {{text: string, days: string[]}} `text`: as long as the line, with a comma where a day was
 */
export function takeOutDays(line) {
  const days = [];
  let text = line;
  if (!/\d/.test(line) && !/lagi|minggu/i.test(line)) return { text, days };
  const found = findPhrases(line).filter(({ phrase, marker, isVague }) => marker && (isVague ? /\d|(?:dua|tiga|empat|lima|enam) /i.test(phrase) : WITH_MONTH.test(phrase)));
  if (found.length === 0) return { text, days };
  text = "";
  for (const { start, phrase } of found) {
    days.push(phrase);
    text += `${line.slice(text.length, start)},${" ".repeat(phrase.length - 1)}`;
  }
  return { text: text + line.slice(text.length), days };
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
export function judge({ words, start, phrase, marker, time }) {
  const before = words.slice(0, start).split(/[,.;!]/).at(-1);
  const after = words.slice(start + phrase.length).split(/[,.;!]/)[0];
  if (MONEY.test(before) || MONEY.test(after)) return { isMoney: true, isAlone: false, isAbout: false };
  if (marker) return { isMoney: false, isAlone: false, isAbout: true };
  // Without "diambil" the words must say nothing else, and more than only "besok" or "Sabtu".
  // Nobody writes this many polite words, and a long line must not be read again for each of its days.
  const isAlone = before.length + after.length <= MOST_AROUND && tokenize(normalize(`${before} ${after}`)).every(isFiller);
  return { isMoney: false, isAlone, isAbout: isAlone && (/\d/.test(phrase) || time !== "") };
}

/** "minta diantar besok" asks for nothing else than the pickup. */
export const withoutAsking = (text) => text.replace(/(^|[^\p{L}])(?:minta|mnta) (?:tolong )?(?=(?:di)?(?:ambil|jemput|antar|anter|kirim))/giu, "$1");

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
