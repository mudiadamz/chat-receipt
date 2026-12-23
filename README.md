# Chat jadi Nota

**Tempel chat pesanan, langsung jadi nota yang bisa dikirim ke pembeli.**

### Coba di sini: https://mudiadamz.github.io/chat-receipt/

Buat kamu yang jualan lewat chat: masakan rumah, jajanan, PO. Pembeli kirim pesanan, kamu tempel chatnya, totalnya langsung kehitung dan notanya siap dikirim balik.

| Chat ditempel | Nota jadinya |
|---|---|
| <img src="docs/phone.png" width="300" alt="Halaman Chat jadi Nota di HP, dengan contoh pesanan dan total Rp 37.000"> | <img src="docs/receipt.png" width="300" alt="Nota Dapur Sari untuk Ibu Rina, total Rp 37.000"> |

## Cara pakainya

1. Tempel chat pembeli, misalnya `2 risol 5rb, 1 kopi goceng, ongkir 10rb`.
2. Cek barang dan harganya. Semua bisa diubah.
3. Ketuk **Kirim nota**, **Simpan gambar**, atau **Salin teks**.

- **Harga dibaca seperti orang mengetik**: `5rb`, `goceng`, `noban`, `1,5jt`, `10k`, `12.500`, `Rp 5.000`.
- **Pembeli tidak menulis harga?** Barangnya tetap masuk, harganya tinggal kamu isi. Lain kali terisi sendiri di HP yang sama.
- **Yang meragukan ditanyakan, tidak ditebak.** `cepek` itu 100 atau 100.000? Kamu yang pilih. Tulisan yang tidak kebaca tampil di "Belum kebaca".
- **`2 risol 5rb`** dihitung 2 x 5.000 = 10.000. Kalau 5.000 itu untuk semuanya, ketuk sekali.
- **Ongkir, diskon, dan DP** ikut dihitung, lengkap dengan sisanya.
- **Chat dan harga tidak dikirim ke mana pun.** Semuanya tetap di HP kamu. Gratis, tanpa daftar.

Yang belum bisa: membaca foto atau pesan suara, dan menyimpan daftar nota lama. Pembaca chat ini memakai aturan, jadi selalu cek totalnya sebelum dikirim.

## Cara dibuatnya

- Halaman statis: HTML, CSS, dan JavaScript biasa (ES modules). Tanpa build step, tanpa dependency.
- Tidak ada request ke host lain: tanpa CDN, web font, atau analytics. `Content-Security-Policy` di `index.html` juga memblokir pengiriman data (`connect-src 'none'`).
- `src/parse-order.js` membaca chat, `src/amounts.js` membaca harga. Keduanya pure function tanpa DOM, jadi bisa dipakai di project lain:

  ```js
  import { parseOrder } from "./src/parse-order.js";

  parseOrder("2 risol 5rb + ongkir 10rb").items[0];
  // { name: "risol", unit: "", qty: 2, price: 5000, basis: "each", basisIsClear: false, ... }
  ```

- Aturan harganya di-port dari [goceng](https://github.com/mudiadamz/goceng).
- Gambar nota digambar di canvas, lebar 1200 px. Kirimnya lewat Web Share API; kalau tidak ada, gambarnya disimpan.

Jalankan di komputer sendiri (ES modules butuh server, tidak bisa dibuka langsung dari file):

```sh
git clone https://github.com/mudiadamz/chat-receipt.git
cd chat-receipt
python -m http.server 8000   # lalu buka http://localhost:8000
node --test "tests/*.test.js" # Node 22
```

Catatan pengerjaan, keputusan tersulit, dan kesalahannya ada di [NOTES.md](NOTES.md).

## English summary

A static page for people in Indonesia who sell through chat. Paste the buyer's order message and get the total plus a receipt picture to send back. It reads prices the way people type them (`5rb`, `goceng`, `1,5jt`, `10k`), asks about anything that can mean two things instead of guessing, and lists every line with a number it could not read. Vanilla JavaScript, no dependencies, no build step, no requests to other hosts. The parser modules are DOM-free and reusable. MIT licence.
