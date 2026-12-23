# NOTES

## Status

v0.1.0, 2026-12-23. Live at https://chat-jadi-nota.vercel.app (Vercel, deployed on every push to main; the GitHub Pages address still works). `docs/demo.gif` is filmed from `docs/demo-steps.json`.

Tested with Node 22.24 and headless Chrome on Windows 11, at 360, 320 and 1280 px wide. Not yet tried on a real phone.

## The five checks

1. **One plain sentence**: "Tempel chat pesanan, langsung jadi nota yang bisa dikirim ke pembeli."
2. **A link that works on a phone in ten seconds**: one page, no sign-up, no install, and a "Coba contoh" button. HTML, CSS and scripts together are 116 KB, 38 KB when compressed.
3. **Ends in a picture to send**: a PNG receipt, 1200 px wide, through the phone's own share sheet.
4. **Many people meet it weekly**: sellers take orders in chat. Seen in real Threads posts, for example a sushi seller on 23 Dec 2026 whose pre-order chats got buried.
5. **One thing, done in a day, with a twist**: free receipt makers exist (read on 23 Dec 2026). lapaknota.com starts from a catalogue, strukkilat.com from name, quantity and price fields. Neither page describes pasting the chat itself. Here there is no form to fill first: one box, paste, receipt.

## Done

- Price rules ported from goceng to JavaScript, with the same test cases.
- Order parser: the usual ways to write an item, several items on one line, list numbers, copied WhatsApp lines, numbers as words, delivery, discount (also in percent), down payment, a stated total to compare with.
- Page: live rows, each/for-all choice, one-tap prices, remembered prices (visible, editable, clearable), remembered shop name, unread lines, a choice of person when a chat has several senders.
- Receipt as picture and as WhatsApp text, both made from the same data. An incomplete receipt says so on the picture itself.
- 117 `node --test` tests. 87 were written before any code (the first commit holds them, failing). 30 came later, for things that were read wrong or needlessly refused.
- "beras 5kg 70rb", "1/2 kg ayam 40rb", "kain 3 meter 60rb": kilos, litres and metres with a bare price are asked, per kilo (or metre) or for all, and do not count until chosen. "@14rb", "14rb/kg", "14rb perkilo", "20rb/meter" and exactly one kilo or metre stay clear.
- "Risol mayo" on one line and "2 x 5.000" (or "2 pcs @5000", "5.000 x 2") on the next are one item, also in copied WhatsApp lines of the same person. Greetings, talk, people, addresses, lines with a quantity or price of their own, and amounts that come before their names are not joined.

## Left

- Real phones: the share sheet, saving inside the browsers of other apps, and the keyboard were only simulated.
- "kain 3m 60rb" is shown as unread, because "3m" can also be 3 million. Grams ("ayam 500 gr 40rb") are part of the name, so the price is for that pack. "1/2 lusin donat 60rb" counts as the price of a dozen, with the other reading one tap away.
- A name and its price on the next line are not joined when the name has a comma or a question mark, starts with "Kak" or "Bu", or when there is an empty line in between. A person or a shop just above a price ("Catering Sari", then "2 x 5.000") cannot be told from a product. "Risol dan lemper", then "2 x 5.000", is one item, as on one line.
- A name in a bulleted list loses a last "mas" or bracket: "- ikan mas" becomes "ikan", "- nasi goreng (pedas)" becomes "nasi goreng (pedas". Found while trying chats for v0.1.1, not changed.
- A name without a number ("risol mayo") is shown as unread. Small talk with unusual words is sometimes shown there too.
- The text is gone when the phone closes the page in the background.
- Next project: a daily stock recap that reuses `parseOrder`.

## Differences from goceng

- "kopi 18k" is a clear price in an order. goceng flags 4k, 8k, 18k, 22k and 24k because of screens and gold; here that only happens when the line mentions gold or a screen.
- "hampers 2 250rb" is two of 250.000. goceng refuses "2 250rb", which alone could be one number.
- Bare numbers can be prices here ("risol 5000"), because a line has a place for one.

## Hardest decision

What to do with "2 risol 5rb". Both readings are common, and asking every time would make the page useless for ordinary orders. So it does choose (each), but never quietly: the row shows both readings next to each other, "2 x 5.000 = 10.000" and "5.000 total semua", and one tap switches. Asking is kept for prices where neither reading is the usual one, like "cepek" or "2M", and "beras 5kg 70rb", which at first was multiplied to 350.000 like the risol.

## The mistakes

- The parser had all its tests green and was still wrong. Trying 341 made-up but realistic messages showed clear-looking wrong totals: "gorengan 10rb dapat 5" gave 50.000 instead of 10.000, "cashback 5rb" was added instead of subtracted, "donat 6 pcs 25rb/box" was multiplied by the pieces, and "Bandung 40100" became an item of Rp 40.100. All are tests now, in `tests/found-by-trying.test.js`.
- The port of the price rules broke something the Python version does right. To load on older iPhones it avoids lookbehind in regular expressions, and the replacement swallowed the price after any word ending in "rp": "TV Sharp 1,5jt" had no price. The copied tests did not catch it. A receipt with 30 items did, because one invented name happened to end in "p" after "r".
- The bar with the total could stay on top of the last button after a jump down the page. It showed up as a browser check that failed once in three runs, and looked like a flaky test at first.
