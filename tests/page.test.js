// Promises of the page that can be checked in its files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const scripts = readdirSync(new URL("../src/", import.meta.url)).map((name) => [name, read(`src/${name}`)]);

test("nothing is loaded from or sent to another host", () => {
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /connect-src 'none'/);
  for (const [, url] of html.matchAll(/<(?:script|link|img)\b[^>]*?(?:src|href)="([^"]+)"/g)) {
    assert.ok(url.startsWith("./") || url === "https://nota.admuiux.com/", url);
  }
  assert.doesNotMatch(read("styles.css"), /url\(\s*["']?(?:https?:)?\/\//);
  for (const [name, code] of scripts) {
    assert.doesNotMatch(code, /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b/, name);
  }
});

test("the page says that the chat is kept on this phone, and which button removes it", () => {
  const [, sentence] = html.match(/<p class="privacy">([^<]+)<\/p>\s*<noscript>/);
  assert.match(sentence, /tidak dikirim ke mana pun/);
  assert.match(sentence, /tersimpan di HP ini sampai kamu ketuk Kosongkan/);
  assert.match(html, /<button[^>]*id="clear-all"[^>]*>Kosongkan<\/button>/);
  assert.match(sentence, /Nama dan pesanan yang kamu masukkan ke daftar tersimpan sampai kamu hapus/);
  assert.match(html, /<button[^>]*id="clear-list"[^>]*>Hapus semua pesanan<\/button>/);
});

test("the list says that it is only on this phone, and that an iPhone may lose it", () => {
  const [list] = html.match(/^( *)<section\b[^>]*\bid="list"[\s\S]*?^\1<\/section>/m);
  const [, sentence] = list.match(/<p class="note">([^<]+)<\/p>\s*<button[^>]*id="clear-list"/);
  assert.equal(sentence, "Daftar ini hanya ada di HP ini. Tapi di iPhone bisa hilang sendiri kalau lama tidak dibuka, jadi salin sesekali.");
  assert.equal(html.match(/salin sesekali/gi).length, 1); // the advice is there once
  assert.match(list, /<button[^>]*id="copy-list"[^>]*>Salin daftar<\/button>/);
});

test("a new visitor sees no list", () => {
  assert.match(html, /<section[^>]*id="list"[^>]* hidden>/);
  assert.match(html, /<a[^>]*id="to-list"[^>]* hidden>/);
});

test("the place for what the buyer says is there, empty and hidden", () => {
  assert.match(html, /<div[^>]*id="claim"[^>]* hidden>/);
  assert.match(html, /<button[^>]*id="claim-confirm"[^>]*>Ya, sudah masuk<\/button>/);
});

test("the place for the pickup hint is there, empty and hidden, right under the date", () => {
  assert.match(html, /<p id="pickup-hint"[^>]* hidden><\/p>/);
  assert.match(html, /<input id="pickup-date"[^>]*aria-describedby="pickup-hint"/);
  assert.ok(html.indexOf('id="pickup-hint"') > html.indexOf('id="pickup-time"') && html.indexOf('id="pickup-hint"') < html.indexOf('id="add-to-list"'));
});

test("typed text never becomes HTML", () => {
  for (const [name, code] of scripts) {
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/, name);
  }
});

test("the parser and list modules know nothing about the page", () => {
  for (const name of ["amounts.js", "number-words.js", "order-words.js", "order-tokens.js", "two-lines.js", "split-line.js", "place.js",
    "parse-order.js", "pickup.js", "pickup-phrase.js", "pickup-hint.js", "payment-claim.js", "order-list.js", "list-text.js", "list-store.js"]) {
    assert.doesNotMatch(read(`src/${name}`), /\b(?:document|window|localStorage)\b/, name);
  }
});

test("no lookbehind in regular expressions: iPhones before iOS 16.4 cannot load it", () => {
  for (const [name, code] of scripts) assert.doesNotMatch(code, /\(\?<[=!]/, name);
});

test("description, link preview and icons are there", () => {
  assert.match(html, /<html lang="id">/);
  assert.match(html, /<meta name="description" content="[^"]{40,}"/);
  for (const property of ["og:title", "og:description", "og:url", "og:image"]) {
    assert.match(html, new RegExp(`<meta property="${property}" content="[^"]+"`), property);
  }
  const image = html.match(/property="og:image" content="https:\/\/nota\.admuiux\.com\/([^"]+)"/)[1];
  const png = readFileSync(new URL(`../${image}`, import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  for (const [, icon] of html.matchAll(/rel="(?:icon|apple-touch-icon)"[^>]*href="\.\/([^"]+)"/g)) {
    assert.ok(statSync(new URL(`../${icon}`, import.meta.url)).size > 0, icon);
  }
});

test("every field has a label", () => {
  const labelled = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((match) => match[1]));
  for (const [tag] of html.matchAll(/<(?:input|textarea)\b[^>]*>/g)) {
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    assert.ok(labelled.has(id) || /aria-label/.test(tag), tag);
  }
});
