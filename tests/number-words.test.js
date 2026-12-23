import { test } from "node:test";
import assert from "node:assert/strict";
import { digitsForWords } from "../src/number-words.js";

test("numbers written as words become digits", () => {
  const cases = {
    "dua risol": "2 risol",
    "kopi satu": "kopi 1",
    "sepuluh risol": "10 risol",
    "dua belas donat": "12 donat",
    "Dua puluh lima lemper": "25 lemper",
    "seratus risol": "100 risol",
    "setengah kg ayam": "0,5 kg ayam",
    "seperempat kilo cabe": "0,25 kilo cabe",
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(digitsForWords(text), expected);
});

test("prices written as words", () => {
  const cases = {
    "risol lima ribu": "risol Rp5000",
    "kopi seribu": "kopi Rp1000",
    "nasi dua puluh lima ribu": "nasi Rp25000",
    "kue tiga ribu lima ratus": "kue Rp3500",
    "tumpeng sejuta": "tumpeng Rp1000000",
    "catering dua juta lima ratus ribu": "catering Rp2500000",
    "kerupuk lima ratus": "kerupuk Rp500",
    "snack seratus lima puluh ribu": "snack Rp150000",
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(digitsForWords(text), expected);
});

test("what does not add up to one number stays as it is", () => {
  for (const text of ["dua tiga risol", "satuan", "kedua", "belasan", "puluh", "25 ribu 5 ratus",
    "lima belas puluh", "dua-duanya", "tigaan"]) {
    assert.equal(digitsForWords(text), text);
  }
});

test("one of something: seporsi, sebungkus", () => {
  assert.equal(digitsForWords("nasi goreng seporsi"), "nasi goreng 1 porsi");
  assert.equal(digitsForWords("sekotak donat"), "1 kotak donat");
  assert.equal(digitsForWords("sebentar ya"), "sebentar ya");
});
