# NOTES

## Status

v0.1.2, 2026-12-23. Live at https://nota.admuiux.com: the GitHub Pages site of this repository, shown by admuiux.com under that name, so a push to main updates it. `docs/demo.gif` is filmed from `docs/demo-steps.json`.

Tested with Node 22.24 and headless Chrome on Windows 11, at 360, 320 and 1280 px wide (v0.1.2 only at 360). Not yet tried on a real phone.

## The five checks

1. **One plain sentence**: "Tempel chat pesanan, langsung jadi nota yang bisa dikirim ke pembeli."
2. **A link that works on a phone in ten seconds**: one page, no sign-up, no install, and a "Coba contoh" button. HTML, CSS and scripts together are 132 KB, 44 KB when compressed.
3. **Ends in a picture to send**: a PNG receipt, 1200 px wide, through the phone's own share sheet.
4. **Many people meet it weekly**: sellers take orders in chat. Seen in real Threads posts, for example a sushi seller on 23 Dec 2026 whose pre-order chats got buried.
5. **One thing, done in a day, with a twist**: free receipt makers exist (read on 23 Dec 2026). lapaknota.com starts from a catalogue, strukkilat.com from name, quantity and price fields. Neither page describes pasting the chat itself. Here there is no form to fill first: one box, paste, receipt.

## Done

- Price rules ported from goceng to JavaScript, with the same test cases.
- Order parser: the usual ways to write an item, several items on one line, list numbers, copied WhatsApp lines, numbers as words, delivery, discount (also in percent), down payment, a stated total to compare with.
- Page: live rows, each/for-all choice, one-tap prices, remembered prices (visible, editable, clearable), remembered shop name, unread lines, a choice of person when a chat has several senders.
- Receipt as picture and as WhatsApp text, both made from the same data. An incomplete receipt says so on the picture itself.
- 149 `node --test` tests. 87 were written before any code (the first commit holds them, failing). 30 came later, for things that were read wrong or needlessly refused. 28 came with v0.1.1, all but one before the code, and 4 with v0.1.2.
- "beras 5kg 70rb", "1/2 kg ayam 40rb", "kain 3 meter 60rb": kilos, litres and metres with a bare price are asked, per kilo (or metre) or for all, and do not count until chosen. "@14rb", "14rb/kg", "14rb perkilo", "20rb/meter" and exactly one kilo or metre stay clear.
- "Risol mayo" on one line and "2 x 5.000" (or "2 pcs @5000", "5.000 x 2") on the next are one item, also in copied WhatsApp lines of the same person. Greetings, talk, people, addresses, lines with a quantity or price of their own, and amounts that come before their names are not joined.
- The last chat and every choice made in it are kept in `localStorage`, on this phone only, and are back when the page opens again. "Kosongkan" removes them, and the page says so. The example is never kept. Missing, blocked, full or damaged storage was tried in Chrome: the page works, it only forgets.
- "Bandung 40100", "Kota Bandung 40100" or "Bandung, Jawa Barat 40100" on a line of its own is shown as unread, not counted: only known cities and provinces (`src/place.js`, lists in `src/order-words.js`) and exactly five digits. One word more ("kopi aceh 40100"), a dot ("Bandung 40.100"), a unit or a quantity, and it is an item as before.
- The time to read a chat grows with its length, also when everything is on one line. 20,000 letters of "2 risol 5rb " took about 3.2 s and now 0.2 s; with commas in between, 84 s and now 0.7 s. The tests count the letters read, so a busy computer does not matter.

## Left

- Real phones: the share sheet, saving inside the browsers of other apps, and the keyboard were only simulated.
- "kain 3m 60rb" is shown as unread, because "3m" can also be 3 million. Grams ("ayam 500 gr 40rb") are part of the name, so the price is for that pack. "1/2 lusin donat 60rb" counts as the price of a dozen, with the other reading one tap away.
- A name and its price on the next line are not joined when the name has a comma or a question mark, starts with "Kak" or "Bu", or when there is an empty line in between. A person or a shop just above a price ("Catering Sari", then "2 x 5.000") cannot be told from a product. "Risol dan lemper", then "2 x 5.000", is one item, as on one line.
- A name in a bulleted list loses a last "mas" or bracket: "- ikan mas" becomes "ikan", "- nasi goreng (pedas)" becomes "nasi goreng (pedas". Found while trying chats for v0.1.1, not changed.
- A name without a number ("risol mayo") is shown as unread. Small talk with unusual words is sometimes shown there too.
- A place that is not in the lists ("Coblong 40100", "Bandung Wetan 40100") is still an item, because "risol 40000" looks the same. The other way round, goods named only after a city with a price in five bare digits ("Bali 45000") are shown as unread; "Bali 45rb" is an item.
- One chat is kept, not a list of them. Two open tabs share it: the last change wins. The github.io and admuiux.com addresses each keep their own.
- `docs/demo.gif`, `docs/demo.mp4` and `docs/og.png` still show the shorter privacy sentence of v0.1.0.
- Next project: a daily stock recap that reuses `parseOrder`.

## Differences from goceng

- "kopi 18k" is a clear price in an order. goceng flags 4k, 8k, 18k, 22k and 24k because of screens and gold; here that only happens when the line mentions gold or a screen.
- "hampers 2 250rb" is two of 250.000. goceng refuses "2 250rb", which alone could be one number.
- Bare numbers can be prices here ("risol 5000"), because a line has a place for one.

## Hardest decision

What to do with "2 risol 5rb". Both readings are common, and asking every time would make the page useless for ordinary orders. So it does choose (each), but never quietly: the row shows both readings next to each other, "2 x 5.000 = 10.000" and "5.000 total semua", and one tap switches. Asking is kept for prices where neither reading is the usual one, like "cepek" or "2M", and "beras 5kg 70rb", which at first was multiplied to 350.000 like the risol.

In v0.1.1: when a name and the price line below it belong together. "Risol mayo" and "Bekasi Timur" look the same to a program. So they are only joined when both lines are clear, and a doubtful name leaves two unread lines. In a bulleted or numbered list the name alone was already an item without a price; it is joined too, because the price below it can only be its own.

## The mistakes

- The parser had all its tests green and was still wrong. Trying 341 made-up but realistic messages showed clear-looking wrong totals: "gorengan 10rb dapat 5" gave 50.000 instead of 10.000, "cashback 5rb" was added instead of subtracted, "donat 6 pcs 25rb/box" was multiplied by the pieces, and "Bandung 40100" became an item of Rp 40.100. All are tests now, in `tests/found-by-trying.test.js`.
- The port of the price rules broke something the Python version does right. To load on older iPhones it avoids lookbehind in regular expressions, and the replacement swallowed the price after any word ending in "rp": "TV Sharp 1,5jt" had no price. The copied tests did not catch it. A receipt with 30 items did, because one invented name happened to end in "p" after "r".
- The bar with the total could stay on top of the last button after a jump down the page. It showed up as a browser check that failed once in three runs, and looked like a flaky test at first.
- v0.1.1, joining two lines: the first version put them together as one text, and "Tahu isi" with "10 x 2.000" was read as "isi 10". Now each line is read alone. It also left every pair after one doubtful name unread. Both showed up when trying 54 made-up chats, not in the tests written first.
- At 320 px the amount stuck out of the row after choosing "total semua", in v0.1.0 too: that check never tapped it. The row wraps now.
- "Bandung 40100" was in this list as solved, but alone on a line it was not. The test used "Bandung 40123", which was already refused for not being a round price. Postcodes that end in 00 went through until v0.1.2.
- The speed test that sometimes failed on a busy computer looked like a limit that was too tight. The parser really was quadratic: every item looked through the whole line again. The test only had the mildest case. A comma between the items was more than twenty times slower, and 20,000 letters of "total 5rb " on one line ended in a stack overflow.
