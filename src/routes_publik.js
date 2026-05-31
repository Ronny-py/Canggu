// routes_publik.js — endpoint publik untuk form pembayaran warga (tanpa JWT)
const express = require('express');
const router = express.Router();
const { getDB, saveDB } = require('./db');

const IURAN_MAP = {
  rt:        'Iuran Bulanan',
  bulanan:   'Iuran Bulanan',
  keamanan:  'Iuran Keamanan',
  kebersihan:'Iuran Bulanan',
  sosial:    'Donasi',
  lainnya:   'Lainnya',
};

const BULAN_MAP = {
  Januari:'01', Februari:'02', Maret:'03', April:'04',
  Mei:'05', Juni:'06', Juli:'07', Agustus:'08',
  September:'09', Oktober:'10', November:'11', Desember:'12',
};

router.post('/pembayaran', async (req, res) => {
  const {
    nama, blok, norumah, wa,
    iuran, bulan, tahun, jumlah, keterangan,
    bukti_url = '', bukti_path = ''
  } = req.body;

  if (!blok || !norumah || !iuran || !bulan || !jumlah)
    return res.status(400).json({ error: 'Field blok, norumah, iuran, bulan, dan jumlah wajib diisi.' });

  const jumlahNum = parseFloat(jumlah);
  if (isNaN(jumlahNum) || jumlahNum < 1000)
    return res.status(400).json({ error: 'Jumlah pembayaran tidak valid.' });

  const bulanNum = BULAN_MAP[bulan];
  if (!bulanNum) return res.status(400).json({ error: 'Bulan tidak valid.' });

  // ✅ Tanggal = hari ini (bukan hari 01)
  const today  = new Date();
  const tgl    = String(today.getDate()).padStart(2, '0');
  const bln    = String(today.getMonth() + 1).padStart(2, '0');
  const thn    = String(today.getFullYear());
  const tanggal = `${thn}-${bln}-${tgl}`;

  const kategori = IURAN_MAP[iuran] || 'Lainnya';

  try {
    const db = await getDB();
    console.log(`[publik] Insert: ${tanggal} | ${kategori} | Blok ${blok}/${norumah} | ${nama} | Rp ${jumlahNum}`);

    db.run(
      `INSERT INTO transaksi
        (tanggal, jenis, kategori, blok, no_rumah, nama, wa, keterangan, jumlah, bukti_url, bukti_path, terkonfirmasi)
       VALUES (?, 'masuk', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [tanggal, kategori, blok, norumah, nama || '', wa || '', keterangan || '', jumlahNum, bukti_url, bukti_path]
    );
    saveDB();
    console.log('[publik] saveDB() selesai — data tersimpan.');

    res.json({ success: true, message: `Pembayaran ${kategori} dari ${nama} (Blok ${blok}/${norumah}) berhasil disimpan.` });
  } catch (err) {
    console.error('Error simpan pembayaran warga:', err);
    res.status(500).json({ error: 'Terjadi kesalahan server. Silakan coba lagi.' });
  }
});

module.exports = router;
