# NOTES

## Status

v0.2.2: a pickup line is no longer shown as unread, and an unclear day gets a hint. On main and live since 2026-12-28, checked on the public page at 360 px. v0.2.1, 2026-12-23: what a buyer says about payment is shown, and counts only after the seller's tap. v0.2.0, the same day: the order list. Live at https://nota.admuiux.com: the GitHub Pages site of this repository, shown by admuiux.com under that name, so a push to main updates it. `docs/demo.gif` is filmed from `docs/demo-steps.json`.

Tested with Node 22.24 and headless Chrome on Windows 11, at 360 and 320 px wide, with a look at 1280. Not yet tried on a real phone.

## The five checks

1. **One plain sentence**: "Tempel chat pesanan, langsung jadi nota yang bisa dikirim ke pembeli."
2. **A link that works on a phone in ten seconds**: one page, no sign-up, no install, and a "Coba contoh" button. HTML, CSS and scripts together are 200 KB, 75 KB when compressed.
3. **Ends in a picture to send**: a PNG receipt, 1200 px wide, through the phone's own share sheet.
4. **Many people meet it weekly**: sellers take orders in chat. Seen in real Threads posts, for example a sushi seller on 23 Dec 2026 whose pre-order chats got buried.
5. **One thing, done in a day, with a twist** (v0.2.0 adds a second thing, the list, which stays out of sight until it is used): free receipt makers exist (read on 23 Dec 2026). lapaknota.com starts from a catalogue, strukkilat.com from name, quantity and price fields. Neither page describes pasting the chat itself. Here there is no form to fill first: one box, paste, receipt.

## Done

- Price rules ported from goceng to JavaScript, with the same test cases.
- Order parser: the usual ways to write an item, several items on one line, list numbers, copied WhatsApp lines, numbers as words, delivery, discount (also in percent), down payment, a stated total to compare with.
- Page: live rows, each/for-all choice, one-tap prices, remembered prices (visible, editable, clearable), remembered shop name, unread lines, a choice of person when a chat has several senders.
- Receipt as picture and as WhatsApp text, both made from the same data. An incomplete receipt says so on the picture itself.
- 211 `node --test` tests, 29 of them new in v0.2.1, all written before the code they test (19 at the start, 10 after trying chats). 33 came with v0.2.0: 32 before the code, one after. Of the first 149, 87 were written before any code (the first commit holds them, failing). 30 came later, for things that were read wrong or needlessly refused. 28 came with v0.1.1, all but one before the code, and 4 with v0.1.2.
- "beras 5kg 70rb", "1/2 kg ayam 40rb", "kain 3 meter 60rb": kilos, litres and metres with a bare price are asked, per kilo (or metre) or for all, and do not count until chosen. "@14rb", "14rb/kg", "14rb perkilo", "20rb/meter" and exactly one kilo or metre stay clear.
- "Risol mayo" on one line and "2 x 5.000" (or "2 pcs @5000", "5.000 x 2") on the next are one item, also in copied WhatsApp lines of the same person. Greetings, talk, people, addresses, lines with a quantity or price of their own, and amounts that come before their names are not joined.
- "nasi box 1500 @25rb", "nasi box 1.500 x 25.000": 1.000 or more behind the name is the quantity when "@" or "x" sets it apart from the price. Unread, as before: "25.000 x 1.500" (the larger number first), and a number without a dot that is no whole hundred ("kalender 2027 @25rb", "nokia 3310 @200rb", also "nasi box 1250 @25rb"), which may be a year or a model.
- The number behind "@" is always the price of one, never the quantity: "stiker 1000 @500", "1100 stiker @500", "stiker @500 x 1000" are 1.000 or 1.100 pieces, and the page asks whether 500 is 500 or 500.000, as for "200 stiker @500". Unread: "stiker @500 1000", "stiker 1000 @500 = 500.000", "kopi 25rb @2".
- "stiker 1.500 x 750" can be either way round, so the row has no quantity and no price yet and asks "harga satunya yang mana?". One tap fills in both. Only when the number behind "x" could be a price: 100 to 999, in steps of 25. So "es teh 5000 x 48" is read as before, but "kopi 5.000 x 100" is asked now too.
- Behind pulsa, token, voucher, kuota, paket data, top up, saldo and e-money (`DENOMINATED` in `src/order-words.js`) a number of 1.000 or more is what it is worth: "pulsa 10.000 @12.000" is unread, "pulsa 10.000 x 2" is two.
- The last chat and every choice made in it are kept in `localStorage`, on this phone only, and are back when the page opens again. "Kosongkan" removes them, and the page says so. The example is never kept. Missing, blocked, full or damaged storage was tried in Chrome: the page works, it only forgets.
- "Bandung 40100", "Kota Bandung 40100" or "Bandung, Jawa Barat 40100" on a line of its own is shown as unread, not counted: only known cities and provinces (`src/place.js`, lists in `src/order-words.js`) and exactly five digits. One word more ("kopi aceh 40100"), a dot ("Bandung 40.100"), a unit or a quantity, and it is an item as before.
- The time to read a chat grows with its length, also when everything is on one line. 20,000 letters of "2 risol 5rb " took about 3.2 s and now 0.2 s; with commas in between, 84 s and now 0.7 s. The tests count the letters read, so a busy computer does not matter.

- v0.2.0, the order list ("Daftar pesanan"). "Masukkan ke daftar" under the receipt keeps the order with its buyer, items, total and pickup time, and empties the box. Per order: "Belum bayar", "DP" or "Lunas", correct, cancel, remove with undo. Above it the money that is in and still to come, below it the same items added up. Copy and send use the same functions as the screen (`src/list-text.js`).
- An order is kept as it was when it was saved, not only its chat, so a later version of the parser cannot change an old total. Any open question ("Belum lengkap", "Cek dulu") goes along into the list, its total and the text.
- A pickup time is read only next to a word like "diambil" or "buat", or alone on a line with a date or time. A question, a doubt ("kalau", "atau"), money words, two different days, "Sabtu" said on a Saturday, "malam Minggu" and a weekday that does not fit the date all leave it empty. In a copied chat "besok" counts from the day of that message. The time stays in the words of the chat.
- Every change starts from what is on the phone at that moment, so two open pages keep each other's orders. Blocked or full storage: the order stays in the box and the page says so. A damaged order is left out as a whole, reported, and its raw text set aside until the seller has seen the message.
- Checked in Chrome at both widths: three buyers (DP, paid, open price question), the same chat twice, reload, cancel, correction with a reload in between, remove and undo, the copied text, 40 orders, damaged, blocked and full storage, the example. No sideways scroll, no console errors, no other host.
- v0.2.1, payment (`src/payment-claim.js`): a chat never decides that money came in.
  - "sudah lunas ya kak", "udah transfer", "sdh tf", "udah aku transfer 30rb", "sudah dp 50rb": the order stays "Belum bayar", with "Pembeli bilang sudah lunas. Uangnya sudah masuk? Ketuk Lunas." under the buttons, and the same words in the copied list. After the tap the line is gone, taking the tap back brings it back. A tap on DP fills in the amount the buyer named.
  - The same is shown under the receipt before saving. A DP has the button "Ya, sudah masuk" there, which does the same as typing it.
  - It asks for Lunas when the words say everything ("lunas", "sisanya") or when nothing says otherwise. An amount below the total, "setengah", "ongkir", or a DP named anywhere in the chat asks for DP.
  - Not a claim: questions, plans, conditions, denials, a failed transfer, "yang kemarin udah lunas". "dp dulu 50rb ya", "bisa dp 50rb?" and a bare "DP 50rb" are a DP that is named but not marked as received: "DP 50.000 belum ditandai masuk. Sudah masuk? Ketuk DP." In v0.2.0 the bare "DP 50rb" and "sudah dp 50rb" counted at once.
  - With several senders only the chosen one counts. When nobody is chosen, the line names who said it: "Dapur Sari bilang sudah lunas".
  - The line is read from the chat that was kept, so orders saved by v0.2.0 show it too. Their amounts and payment stay as they were, tested with orders that the code of v0.2.0 stored (`tests/fixtures`).
  - Tried with 160 made-up chats. Checked in Chrome at both widths: both chats, tap, take back, reload, copied texts, a v0.2.0 list. No sideways scroll, no console errors.
- v0.2.2, the pickup hints (`src/pickup-hint.js`, `src/pickup-phrase.js`):
  - **What was wrong.** "diambil Rabu jam 9 ya kak" filled in the pickup date and time, and was still shown in red as "Belum kebaca". "diambil minggu depan ya kak" left the date empty, and the page only said "Siap dikirim".
  - **Cause of the first.** Two readers go over the chat. `parse-order.js` looks for goods and puts every line with a number and "jam" among the unread ones. `pickup.js` reads the day. Only the list compared the two (`coversLine`), the receipt never did.
  - **Cause of the second.** `readPickup` gave the same `null` for "nothing about a pickup" and "about a pickup, but not clear", so the page could not know that there was something to say.
  - **Now.** `studyPickup` also gives the lines it understood and the words that were not clear. `src/pickup-hint.js` takes the understood part out of the unread lines, and makes the hint "Tanggalnya belum jelas: “diambil minggu depan ya kak”." under the empty date. The receipt and the list use the same functions, also for orders kept by v0.2.1.
  - A line that says more keeps the rest: of "diambil Rabu jam 9, sama tambah lemper ya" the page shows "sama tambah lemper ya". Without a comma the whole line stays. So do "batal" and "ga jadi", and another day that is written after the seller filled one in.
  - The hint is there for a question, "kalau", "atau", two days or two times, "Sabtu" on a Saturday, "malam Minggu", a weekday that does not fit the date, and "besok" under a chat of an earlier day. It goes when the date is filled in and does not block sending. With several senders it waits until one is chosen.
  - It is only on the page: not in the picture, the text for the buyer, or the copied list.
  - A chat with only a pickup line now opens the page with the date filled in and "Belum ada barangnya".
  - **A date with the name of a month is no item.** "diambil 26 Desember" was read twice: `pickup.js` filled in the date, and `parse-order.js` saw 26 pieces of "diambil Desember". The patterns for days are now in `src/pickup-phrase.js`, for both. A day behind "diambil" or "buat" is taken out of the line before the goods are read, so "10 risol buat 26 Desember 5rb" is 10 risol. Any other "26 Desember" that would become an item is shown as unread instead ("acara 26 Desember").
  - **A request in a line about a pickup is shown**: tambah, nambah, minta, ganti, batal, ga jadi, kurangin. The parser drops lines without a number that look like talk, so "tambah ya" behind "diambil Rabu jam 9" was lost without a trace once the pickup was no longer red. "minta diantar besok" is only the pickup.
  - **A time without a day** ("diambil jam 9 ya kak") is filled in, with "Harinya belum disebut: “diambil jam 9 ya kak”." under the empty date. A question or two times are quoted, not filled in. "diambil Rabu" and "diambil jam 9" on two lines belong together.
  - "akhir bulan", "bulan depan", "2 minggu lagi", "3 hari lagi", "minggu ke 2" behind such a word get the hint "Tanggalnya belum jelas". "minggu ke 2" used to be read as next Sunday.
  - An order that v0.2.1 put in the list with "26 diambil Desember" loses that row when the list is read, if it has no price and the pickup day is known. The total stays the same.
  - 239 tests, 28 more than v0.2.1. Six older tests used "kirim jam 10" as a line that is not read; it is now, so they say "buka jam 10".
  - Also checked in Chrome: a list and a box filled by the real v0.2.1, then opened by this version at the same address.
  - Checked in Chrome at 360 and 320 px, served from the branch: both chats, the partly understood one, an ordinary order, HTML in the chat, only a pickup line, a very long word; for the unclear ones also reload, copied texts, the list, correcting it there. No sideways scroll, no console errors, no other host.
  - The line under the list also says that an iPhone may remove it by itself. The advice to copy the list is in that sentence, once.
  - Looked at again on 27 Dec 2026, at 360 and 320 px: "diambil 26 Desember" (a day too late) is quoted with the hint and not filled in, "28 Desember" is filled in as "besok".
- After v0.2.2, on main since 2 January 2027: "apa" directly between two days ("sabtu apa minggu") is read as "atau", and nowhere else. A day that is just past gets "Tanggalnya sudah lewat" instead of "belum jelas", when every day named for the pickup is past; it is still not filled in. Without a year, more than 180 days past is next year, as before, and a day that was at most 60 days back last year is past: "28 Desember" on 2 January. "17 Agustus" on that day is still ahead. Checked in Chrome at 360 and 320 px. 253 tests.
- On main since 2 January 2027, two things the page no longer decides by itself. 267 tests, 14 of them new, written before the code.
  - **A price behind a number of parts is asked** (`PART_UNITS` in `src/order-words.js`, `mayBeForAllParts` in `src/order-item.js`). "buket mawar 20 tangkai 350rb" was 7.000.000 without a question. Now the row asks "350rb total atau per tangkai?", with "Total 350.000" and "Per tangkai, jadi 7.000.000", and does not count until one is tapped. It is the question of "beras 5kg 70rb" (`basis: null`), so the total, the receipt, the list and a reload needed nothing new.
  - The rule, all of it together: the order is name, quantity, unit, price; the unit is a part of one thing (tangkai, kuntum, lembar, helai, potong, slice, batang, butir, tusuk, keping); there is more than one; the price is 15.000 or more, which is much for one part; and no "@", "x", "per", "/", "satuan", "total", "semua", "jadi" or "=" says it already. So "sate 10 tusuk 25rb" is asked, "sate 10 tusuk 3rb" and "ayam bakar 5 potong 12rb" are not. Kuntum and helai are new units.
  - **A question about a DP is no DP** (`asksDeposit` in `src/payment-claim.js`). "dp dulu 20rb boleh?" gives no DP line and no "Sisa" on the receipt. Under it stands "Ditanya: DP 20.000 boleh?" with "Boleh, jadikan DP". That tap only agrees: the receipt then says "DP (belum dikonfirmasi)", and the page asks whether the money came in, as for "dp dulu 50rb ya". Money still counts only after "Ya, sudah masuk".
  - It is a question when "boleh", "bisa", "gapapa" and the like, or only a question mark, belong to the DP itself: in the same part of the sentence, or as the whole next part or message of the same person. "dp 50rb, diambil jam berapa?" and "dp 50rb bisa diambil besok?" stay a plan. A claim ("sudah dp 50rb") goes first.
  - Old and new code compared on 3,844 chats from the tests: only "bisa dp 20rb?" and "bisa dp 50rb?" changed. Checked in Chrome at 360 and 320 px, also with the phone set to dark (the page has no dark look): both chats, each option, reload, list, copied text. No sideways scroll, nothing clipped, no console errors.

## Left

- Parts: "20 tangkai mawar 350rb" (the quantity in front) and "buket mawar 350rb 20 tangkai" are still multiplied without a question, with the other reading one tap away. So are prices below 15.000 ("telur 10 butir 14rb") and units that are not parts ("donat 6 biji 45rb"). The other way round, "kain 3 lembar 75rb" is asked although it is usually per piece. An order that was already in the box or the list keeps its old reading.
- DP questions: with other words in between ("dp 20rb, diambil jumat, boleh?") it is still a plan. "dp 20rb boleh", without a question mark, counts as a question, also when it is the seller who allows it. In the list the question reads "DP 20.000 belum ditandai masuk", as tests from v0.2.1 want it.
- "aqua 1500 @6rb" is read as 1.500 pieces, 9.000.000, without a warning, though 1500 is the size in ml. It is written exactly like "nasi box 1500 @25rb", and only a list of brands could tell them apart. With "1500ml" it is read right.
- "10.000 pulsa @12.000", the number in front, is still 10.000 pieces. "stiker 1000 500", without "@" or "x", is still read as 500 of 1.000, with the question whether the price is for all.
- A DP that v0.2.0 counted on the buyer's word stays counted: nothing in the stored order tells it from a DP the seller confirmed.
- Not read as a claim: "sudah kak" as the answer to "sudah transfer?", "bayar lunas ya", "udah lunas kan", "aku transfer 30rb ya" (that one is shown as unread), and a transfer that is only a picture.
- With two transfers in one chat the last one is quoted. The other stays in the list of unread lines.
- The receipt does not say "Lunas", also not after the tap in the list.
- The list lives in `localStorage` only: clearing the browser's data removes it, and iPhones may do that by themselves after a week without a visit. The page says so and advises to copy it now and then. There is no way to read a copied list back in.
- "besok diambil jam 9", with the day in front, is quoted with the hint, not filled in. "jam 9" without "diambil" stays unread. "diambil sore ini", "malam ini" and "weekend" get no hint.
- "10 risol 5rb 26 Desember", without "diambil" or "buat", shows the date as unread and does not fill it in. "kue 17 agustus 5 box 50rb" is still read wrong, as 17 "kue" and 5 box "agustus".
- Unless the day is past, the hint says that the day is not clear, also when it was only the time ("jam 9", later "jam 10"), or when another line names another day ("diambil lusa", "besok aku transfer"). A time in an unclear line is quoted, not filled in.
- Other talk behind a pickup is not shown, as on every line: "diambil Rabu ya, yang pedas". A request on a line of its own ("tambah ya") is not shown either.
- The same chat with one line more is a new order for the list. Only the same text is recognised.
- Two spellings ("es teh", "esteh"), and "box" next to "dus", are not added up.
- An order without a day comes after those with one. Orders on the same day are in the order they were saved, not by time.
- Real phones: the share sheet, saving inside the browsers of other apps, and the keyboard were only simulated.
- "kain 3m 60rb" is shown as unread, because "3m" can also be 3 million. Grams ("ayam 500 gr 40rb") are part of the name, so the price is for that pack. "1/2 lusin donat 60rb" counts as the price of a dozen, with the other reading one tap away.
- A name and its price on the next line are not joined when the name has a comma or a question mark, starts with "Kak" or "Bu", or when there is an empty line in between. A person or a shop just above a price ("Catering Sari", then "2 x 5.000") cannot be told from a product. "Risol dan lemper", then "2 x 5.000", is one item, as on one line.
- A name in a bulleted list loses a last "mas" or bracket: "- ikan mas" becomes "ikan", "- nasi goreng (pedas)" becomes "nasi goreng (pedas". Found while trying chats for v0.1.1, not changed.
- A name without a number ("risol mayo") is shown as unread. Small talk with unusual words is sometimes shown there too.
- A place that is not in the lists ("Coblong 40100", "Bandung Wetan 40100") is still an item, because "risol 40000" looks the same. The other way round, goods named only after a city with a price in five bare digits ("Bali 45000") are shown as unread; "Bali 45rb" is an item.
- The box keeps one chat. Two open tabs share it: the last change wins. The github.io and admuiux.com addresses each keep their own.
- `docs/demo.gif` and `docs/demo.mp4` show the page of v0.1.2, without the list. `docs/og.png` still shows the shorter privacy sentence of v0.1.0.
- Next project: a daily stock recap that reuses `parseOrder`.

## Differences from goceng

- "kopi 18k" is a clear price in an order. goceng flags 4k, 8k, 18k, 22k and 24k because of screens and gold; here that only happens when the line mentions gold or a screen.
- "hampers 2 250rb" is two of 250.000. goceng refuses "2 250rb", which alone could be one number.
- Bare numbers can be prices here ("risol 5000"), because a line has a place for one.

## Hardest decision

What to do with "2 risol 5rb". Both readings are common, and asking every time would make the page useless for ordinary orders. So it does choose (each), but never quietly: the row shows both readings next to each other, "2 x 5.000 = 10.000" and "5.000 total semua", and one tap switches. Asking is kept for prices where neither reading is the usual one, like "cepek" or "2M", and "beras 5kg 70rb", which at first was multiplied to 350.000 like the risol.

In v0.1.1: when a name and the price line below it belong together. "Risol mayo" and "Bekasi Timur" look the same to a program. So they are only joined when both lines are clear, and a doubtful name leaves two unread lines. In a bulleted or numbered list the name alone was already an item without a price; it is joined too, because the price below it can only be its own.

In v0.2.0: when is a total in the list final? The receipt already asks its questions, and a seller may save without answering them. The list could have refused such an order, or shown its number like any other. It takes the order, because losing it is worse, but the total reads "baru terhitung", the reason is under it, and the sums above say that they can still change. The same for "Lunas": it keeps the amount that was paid. When the order is corrected afterwards, the difference is shown ("kurang 10.000") instead of the new total quietly counting as paid.

In v0.2.1: what the receipt says about a DP that only the buyer named. Leaving it out is safe, but then the buyer who did pay asks where it went. Printing "DP" and "Sisa", as before, makes the seller confirm money they never saw. It says "DP (belum dikonfirmasi): 50.000" with the full total and no "Sisa", in the picture and in the text. After the tap, or when the seller types the DP, it is "DP" and "Sisa" as before. "Sudah lunas" is not on the receipt at all, only on the page. The price is one tap more for a seller who types "DP 50rb" into the chat box, because it looks the same as a buyer's words.

## The mistakes

- "stiker 1000 @500" became 500 pieces of 1.000. The total was right, so nothing looked wrong, and no test had a price below 1.000 next to a quantity above it. Making "nasi box 1500 @25rb" readable also turned "pulsa 10.000 @12.000" into 120 million: that change was tried on goods only.
- Pickup hints: the first version read a whole line again for every day in it. 20,000 letters on one line went from 0.3 to 9 seconds, with all tests green, because the speed test had commas. In the list a very long word in the quote made the page scroll sideways; only the browser check with such a word showed it.
- v0.2.1: payment words could become goods. "udah dilunasin 30rb" and "sudah melakukan pembayaran sebesar Rp 30.000" were added to the total as an item, and "10 risol 3rb udah lunas" without a comma was not read at all. All three were already so in v0.2.0, and only showed up when trying chats.
- v0.2.1: "udah transfer setengah dulu ya" first asked for Lunas, which would have counted all of it with one tap.
- v0.2.0: the check for impossible dates let month 13 through, so "diambil 26/13" became 26 January. It also made every copied message from the 13th of the month or later look unclear, because 23/12 could then "also" be month 23. The tests written first caught both.
- v0.2.0: a list that could not be read at all was first reported as "1 pesanan", a number nobody knew. Seen on a screenshot, not in a test. The bar with "Kembalikan" also stayed on top of the total while the next chat was already in the box.
- The parser had all its tests green and was still wrong. Trying 341 made-up but realistic messages showed clear-looking wrong totals: "gorengan 10rb dapat 5" gave 50.000 instead of 10.000, "cashback 5rb" was added instead of subtracted, "donat 6 pcs 25rb/box" was multiplied by the pieces, and "Bandung 40100" became an item of Rp 40.100. All are tests now, in `tests/found-by-trying.test.js`.
- The port of the price rules broke something the Python version does right. To load on older iPhones it avoids lookbehind in regular expressions, and the replacement swallowed the price after any word ending in "rp": "TV Sharp 1,5jt" had no price. The copied tests did not catch it. A receipt with 30 items did, because one invented name happened to end in "p" after "r".
- The bar with the total could stay on top of the last button after a jump down the page. It showed up as a browser check that failed once in three runs, and looked like a flaky test at first.
- v0.1.1, joining two lines: the first version put them together as one text, and "Tahu isi" with "10 x 2.000" was read as "isi 10". Now each line is read alone. It also left every pair after one doubtful name unread. Both showed up when trying 54 made-up chats, not in the tests written first.
- At 320 px the amount stuck out of the row after choosing "total semua", in v0.1.0 too: that check never tapped it. The row wraps now.
- "Bandung 40100" was in this list as solved, but alone on a line it was not. The test used "Bandung 40123", which was already refused for not being a round price. Postcodes that end in 00 went through until v0.1.2.
- The speed test that sometimes failed on a busy computer looked like a limit that was too tight. The parser really was quadratic: every item looked through the whole line again. The test only had the mildest case. A comma between the items was more than twenty times slower, and 20,000 letters of "total 5rb " on one line ended in a stack overflow.
