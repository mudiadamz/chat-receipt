# Chat jadi Nota

**Tempel chat pesanan, langsung jadi nota yang bisa dikirim ke pembeli.**

<p align="center">
  <a href="https://nota.admuiux.com"><img src="docs/demo.gif" width="340" alt="Video: chat pesanan ditempel, barang dan harganya terhitung, lalu jadi nota Rp 45.000 yang siap dikirim"></a>
</p>

<h3 align="center"><a href="https://nota.admuiux.com">Coba sekarang, gratis</a></h3>
<p align="center">Langsung jalan di HP. Tanpa daftar, tanpa pasang aplikasi.</p>

## Pernah begini?

Pesanan masuk lewat chat. Kamu scroll ke atas, hitung satu-satu di kalkulator, ketik ulang totalnya. Baru terkirim, pembelinya tanya, "ongkirnya udah masuk belum, kak?"

Di sini chatnya tinggal ditempel. Barang, harga, ongkir, dan totalnya dihitung, lalu keluar sebagai nota yang rapi.

## Yang kamu dapat

- **Balasnya lebih cepat.** Dari chat ke nota cukup tiga langkah.
- **Hitungannya kelihatan.** Tiap barang bisa kamu cek dan ubah sebelum dikirim.
- **Jualanmu kelihatan niat.** Pembeli menerima nota dengan nama tokomu, bukan angka di tengah obrolan.
- **Tahu siapa pesan apa, dan siapa yang belum bayar.** Pesanan masuk ke satu daftar, lengkap dengan DP, sisa, dan kapan diambil.
- **Tahu apa yang harus disiapkan.** Barang yang sama dari semua pesanan dijumlahkan.
- **Chat dan daftar pesananmu tetap di HP kamu.** Tidak dikirim ke mana pun.

## Cara pakainya

| 1. Tempel chatnya | 2. Kirim notanya |
|---|---|
| <img src="docs/phone.png" width="300" alt="Chat pesanan yang ditempel, dengan total Rp 37.000 di bawahnya"> | <img src="docs/receipt.png" width="300" alt="Nota Dapur Sari untuk Ibu Rina, total Rp 37.000"> |

Di antaranya kamu cek dulu barang dan harganya. Sudah pas, ketuk **Kirim nota**, **Simpan gambar**, atau **Salin teks**.

### Pesanannya banyak? Masukkan ke daftar

<p align="center">
  <img src="docs/list.png" width="300" alt="Daftar pesanan: Ibu Rina sudah DP, Mbak Tuti lunas, Pak Budi belum bayar, dengan jumlah uang yang sudah dan belum masuk di atasnya">
</p>

1. Di bawah nota, ketuk **Masukkan ke daftar**. Kotaknya kosong lagi, siap untuk chat berikutnya.
2. Sudah dibayar? Ketuk **DP** atau **Lunas**. Uang yang sudah dan belum masuk langsung dihitung ulang.
3. Pembeli batal? Ketuk **Batal**. Pesanannya masih kelihatan, tapi tidak ikut dihitung.
4. Ketuk **Salin daftar** atau **Kirim daftar** untuk mengirim rekapnya lewat WhatsApp.

## Cocok buat siapa?

Masakan rumah, jajanan, kue pesanan, buka PO, jualan di grup. Siapa pun yang pesanannya masuk lewat chat.

## Yang sering ditanya

**Chatnya harus rapi?** Tidak. `5rb`, `goceng`, `noban`, `1,5jt`, `10k`, dan `Rp 5.000` semuanya kebaca.

**Pembeli tidak menulis harga?** Barangnya tetap masuk, harganya tinggal kamu isi. Lain kali terisi sendiri di HP yang sama.

**Kalau salah baca?** Yang meragukan ditanyakan, tidak ditebak. `cepek` itu 100 atau 100.000? Kamu yang pilih. Tulisan yang tidak kebaca juga ditunjukkan. Tetap cek totalnya sebelum dikirim, ya.

**Ongkir, diskon, DP?** Ikut dihitung, lengkap dengan sisanya. DP yang baru disebut di chat dipotong setelah kamu ketuk **Ya, sudah masuk**.

**Pembeli bilang "sudah lunas ya kak"?** Kata-katanya ditunjukkan, tapi uangnya baru dihitung setelah kamu cek dan ketuk **Lunas**.

**Waktu ambilnya ikut kebaca?** Kalau jelas, ya: `diambil besok jam 9` atau `Sabtu 26/12`. Kalau tidak jelas, dikosongkan dan kamu isi sendiri.

**Daftarnya tersimpan di mana?** Hanya di HP kamu, sampai kamu hapus. Ganti HP atau hapus data browser, daftarnya ikut hilang. Jadi salin daftarnya sesekali.

**Bisa baca foto atau pesan suara?** Belum.

## Pesanannya sudah terlalu banyak buat ditempel satu-satu?

Saya bisa pasangkan yang jalan sendiri untuk usahamu, misalnya pesanan yang langsung tercatat atau rekap penjualan yang sudah ada di WhatsApp sebelum toko buka.

Gratis sampai jalan: saya pasang dulu, kamu coba 3 hari dengan data sendiri. Cocok, baru bayar.

**[Lihat jasa otomatisasinya](https://admuiux.com/checkout/jasa-automation)**

---

## Buat developer

- Halaman statis: HTML, CSS, dan JavaScript biasa (ES modules). Tanpa build step, tanpa dependency.
- Tidak ada request ke host lain: tanpa CDN, web font, atau analytics. `Content-Security-Policy` di `index.html` juga memblokir pengiriman data (`connect-src 'none'`).
- `src/parse-order.js` membaca chat, `src/amounts.js` membaca harga. Keduanya pure function tanpa DOM, jadi bisa dipakai di project lain:

  ```js
  import { parseOrder } from "./src/parse-order.js";

  parseOrder("2 risol 5rb + ongkir 10rb").items[0];
  // { name: "risol", unit: "", qty: 2, price: 5000, basis: "each", basisIsClear: false, ... }
  ```

- `src/pickup.js` membaca waktu ambil, `src/order-list.js` menghitung daftar pesanan. Datanya di `localStorage`.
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

A static page for people in Indonesia who sell through chat. Paste the buyer's order message and get the total plus a receipt picture to send back. It reads prices the way people type them (`5rb`, `goceng`, `1,5jt`, `10k`), asks about anything that can mean two things instead of guessing, and lists every line with a number it could not read. Orders can be kept in a list on the phone, with who has paid, when it is picked up, and what has to be made. Vanilla JavaScript, no dependencies, no build step, no requests to other hosts. The parser modules are DOM-free and reusable. MIT licence.

## Pembuatnya

Dibuat oleh [Adam Mudianto](https://mudiadamz.github.io/speaking/), developer lead. Membuat software sejak 2015. Ada yang mau ditanyakan? Sapa saja di [Threads @adm.uiux](https://www.threads.com/@adm.uiux).
