const express = require('express');
const router = express.Router();
const { getDB, saveDB } = require('./db');

// GET semua transaksi + filter
router.get('/', async (req, res) => {
  const db = await getDB();
  const { bulan, tahun, jenis } = req.query;

  let query = `SELECT id, tanggal, jenis, kategori,
                      blok, no_rumah, nama, wa,
                      keterangan, jumlah, bukti_url, bukti_path,
                      terkonfirmasi, dikonfirmasi_at, created_at
               FROM transaksi WHERE 1=1`;
  const params = [];

  if (bulan && tahun) {
    query += ` AND strftime('%m', tanggal) = ? AND strftime('%Y', tanggal) = ?`;
    params.push(String(bulan).padStart(2, '0'), tahun);
  }
  if (jenis) {
    query += ` AND jenis = ?`;
    params.push(jenis);
  }

  query += ' ORDER BY tanggal DESC, id DESC';

  const stmt = db.prepare(query);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();

  res.json(rows);
});


// GET summary — dipakai dashboard (total masuk/keluar hanya yang terkonfirmasi, pending terpisah)
router.get('/summary', async (req, res) => {
  const db = await getDB();

  const q = (sql, params=[]) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    const r = stmt.getAsObject();
    stmt.free();
    return r;
  };

  const masuk   = q(`SELECT COALESCE(SUM(jumlah),0) as total FROM transaksi WHERE jenis='masuk'  AND terkonfirmasi=1`).total;
  const keluar  = q(`SELECT COALESCE(SUM(jumlah),0) as total FROM transaksi WHERE jenis='keluar' AND terkonfirmasi=1`).total;
  const pending = q(`SELECT COALESCE(SUM(jumlah),0) as total, COUNT(*) as cnt FROM transaksi WHERE terkonfirmasi=0`);
  const awal    = q(`SELECT MIN(tanggal) as tgl FROM transaksi WHERE terkonfirmasi=1`);

  res.json({
    total_masuk    : masuk,
    total_keluar   : keluar,
    saldo          : masuk - keluar,
    total_pending  : pending.total,
    count_pending  : pending.cnt,
    tanggal_awal   : awal.tgl || null,
  });
});

// GET ringkasan saldo
router.get('/ringkasan', async (req, res) => {
  const db = await getDB();
  const { bulan, tahun } = req.query;

  let where = '1=1';
  const params = [];
  if (bulan && tahun) {
    where = `strftime('%m', tanggal) = ? AND strftime('%Y', tanggal) = ?`;
    params.push(String(bulan).padStart(2, '0'), tahun);
  }

  const q = (jenis) => {
    const stmt = db.prepare(`SELECT COALESCE(SUM(jumlah),0) as total FROM transaksi WHERE ${where} AND jenis = ?`);
    stmt.bind([...params, jenis]);
    stmt.step();
    const r = stmt.getAsObject();
    stmt.free();
    return r.total;
  };

  const masuk = q('masuk');
  const keluar = q('keluar');
  res.json({ masuk, keluar, saldo: masuk - keluar });
});

// POST tambah transaksi (dari form admin)
router.post('/', async (req, res) => {
  const db = await getDB();
  const {
    tanggal, jenis, kategori, keterangan, jumlah,
    blok = '', no_rumah = '', nama = '', wa = '',
    bukti_url = '', bukti_path = ''
  } = req.body;

  if (!tanggal || !jenis || !kategori || !keterangan || !jumlah) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }

  db.run(
    `INSERT INTO transaksi
      (tanggal, jenis, kategori, blok, no_rumah, nama, wa, keterangan, jumlah, bukti_url, bukti_path, terkonfirmasi)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [tanggal, jenis, kategori, blok, no_rumah, nama, wa, keterangan, parseFloat(jumlah), bukti_url, bukti_path]
  );
  saveDB();

  res.json({ success: true, message: 'Transaksi berhasil disimpan' });
});

// DELETE transaksi
router.delete('/:id', async (req, res) => {
  const db = await getDB();
  db.run(`DELETE FROM transaksi WHERE id = ?`, [req.params.id]);
  saveDB();
  res.json({ success: true });
});

// Hapus baris module.exports lama dulu — akan ditambahkan di bawah

// PATCH konfirmasi pembayaran — set terkonfirmasi=1 + simpan waktu konfirmasi
router.patch('/:id/konfirmasi', async (req, res) => {
  const db  = await getDB();
  const now = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false
  }).replace(/\//g, '-');

  db.run(
    `UPDATE transaksi SET terkonfirmasi=1, dikonfirmasi_at=? WHERE id=?`,
    [now, req.params.id]
  );
  saveDB();
  res.json({ success: true, dikonfirmasi_at: now });
});

// PATCH batal konfirmasi — kembalikan ke pending
router.patch('/:id/batal-konfirmasi', async (req, res) => {
  const db = await getDB();
  db.run(
    `UPDATE transaksi SET terkonfirmasi=0, dikonfirmasi_at=NULL WHERE id=?`,
    [req.params.id]
  );
  saveDB();
  res.json({ success: true });
});

// PATCH update bukti transfer
router.patch('/:id/bukti', async (req, res) => {
  const db = await getDB();
  const { bukti_url = '', bukti_path = '' } = req.body;
  db.run(
    `UPDATE transaksi SET bukti_url=?, bukti_path=? WHERE id=?`,
    [bukti_url, bukti_path, req.params.id]
  );
  saveDB();
  res.json({ success: true });
});

module.exports = router;
