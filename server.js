const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const fs         = require('fs');
const bcrypt     = require('bcryptjs');
const initSqlJs  = require('sql.js');

// ── Route keuangan (existing) ──────────────────────────────
const transaksiRouter              = require('./src/routes');
const { router: authRouter, authMiddleware } = require('./src/auth');
const publikRouter                 = require('./src/routes_publik');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ============================================================
   DATABASE PENGHUNI (SQLite via sql.js)
   File tersimpan di: canggu/data/warga.db
============================================================ */
const DB_PATH = path.join(__dirname, 'data', 'warga.db');
let wargaDB;

async function initWargaDB() {
  const SQL = await initSqlJs();
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    wargaDB = new SQL.Database(fs.readFileSync(DB_PATH));
    console.log('✅ warga.db loaded.');
  } else {
    wargaDB = new SQL.Database();
    console.log('✅ warga.db baru dibuat.');
  }

  wargaDB.run(`
    CREATE TABLE IF NOT EXISTS penghuni (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      blok        TEXT NOT NULL,
      nomor_rumah TEXT NOT NULL,
      nama        TEXT NOT NULL,
      wa          TEXT DEFAULT '',
      password    TEXT NOT NULL,
      aktif       INTEGER DEFAULT 1,
      created_at  TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(blok, nomor_rumah)
    )
  `);

  // Seed contoh jika kosong
  const count = wargaDB.exec("SELECT COUNT(*) FROM penghuni")[0]?.values[0][0] || 0;
  if (count === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    wargaDB.run(
      "INSERT INTO penghuni (blok, nomor_rumah, nama, wa, password) VALUES (?,?,?,?,?)",
      ['A', '1', 'Admin RT (contoh)', '08123456789', hash]
    );
    console.log('🌱 Akun contoh: Blok A / No.1 / password: admin123');
  }
  saveWargaDB();
}

function saveWargaDB() {
  fs.writeFileSync(DB_PATH, Buffer.from(wargaDB.export()));
}

/* ── Helper query ── */
function wdbAll(sql, params = []) {
  try {
    const stmt = wargaDB.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  } catch (e) { console.error('wdbAll:', e.message); return []; }
}

function wdbRun(sql, params = []) {
  try {
    const stmt = wargaDB.prepare(sql);
    stmt.run(params);
    stmt.free();
    saveWargaDB();
    return { success: true };
  } catch (e) { console.error('wdbRun:', e.message); return { success: false, error: e.message }; }
}

function wdbGet(sql, params = []) {
  return wdbAll(sql, params)[0] || null;
}

/* ============================================================
   ROUTE — KEUANGAN (existing, tidak diubah)
============================================================ */
app.use('/api/auth',       authRouter);
app.use('/api/publik',     publikRouter);
app.use('/api/transaksi',  authMiddleware, transaksiRouter);

/* ============================================================
   ROUTE — PORTAL PENGHUNI (baru, prefix /api/warga/*)
============================================================ */

// Login penghuni
app.post('/api/warga/login', async (req, res) => {
  const { blok, nomor_rumah, password } = req.body;
  if (!blok || !nomor_rumah || !password)
    return res.status(400).json({ error: 'Semua field wajib diisi.' });

  const user = wdbGet(
    'SELECT * FROM penghuni WHERE blok=? AND nomor_rumah=? AND aktif=1',
    [blok.toUpperCase(), nomor_rumah]
  );

  if (!user) return res.status(401).json({ error: 'Blok/nomor rumah atau password salah.' });

  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.status(401).json({ error: 'Blok/nomor rumah atau password salah.' });

  res.json({
    success: true,
    user: { blok: user.blok, nomor_rumah: user.nomor_rumah, nama: user.nama, wa: user.wa }
  });
});

// GET semua penghuni
app.get('/api/warga/penghuni', (req, res) => {
  res.json(wdbAll(
    'SELECT id, blok, nomor_rumah, nama, wa, aktif, created_at FROM penghuni ORDER BY blok, nomor_rumah'
  ));
});

// Tambah penghuni
app.post('/api/warga/penghuni', async (req, res) => {
  const { blok, nomor_rumah, nama, wa, password } = req.body;
  if (!blok || !nomor_rumah || !nama || !password)
    return res.status(400).json({ error: 'Blok, nomor rumah, nama, dan password wajib diisi.' });

  const exist = wdbGet('SELECT id FROM penghuni WHERE blok=? AND nomor_rumah=?', [blok.toUpperCase(), nomor_rumah]);
  if (exist) return res.status(409).json({ error: `Blok ${blok.toUpperCase()} / No.${nomor_rumah} sudah terdaftar.` });

  const hash   = await bcrypt.hash(password, 10);
  const result = wdbRun(
    'INSERT INTO penghuni (blok, nomor_rumah, nama, wa, password) VALUES (?,?,?,?,?)',
    [blok.toUpperCase(), nomor_rumah, nama, wa || '', hash]
  );
  if (result.success) res.json({ success: true, message: 'Penghuni berhasil ditambahkan.' });
  else res.status(500).json({ error: result.error });
});

// Edit penghuni / reset password
app.put('/api/warga/penghuni/:id', async (req, res) => {
  const { id }                  = req.params;
  const { nama, wa, password, aktif } = req.body;

  let sql    = 'UPDATE penghuni SET nama=?, wa=?, aktif=?';
  let params = [nama, wa || '', aktif ?? 1];

  if (password && password.trim()) {
    sql += ', password=?';
    params.push(await bcrypt.hash(password, 10));
  }
  sql += ' WHERE id=?';
  params.push(id);

  const result = wdbRun(sql, params);
  if (result.success) res.json({ success: true, message: 'Data berhasil diperbarui.' });
  else res.status(500).json({ error: result.error });
});

// Hapus penghuni
app.delete('/api/warga/penghuni/:id', (req, res) => {
  const result = wdbRun('DELETE FROM penghuni WHERE id=?', [req.params.id]);
  if (result.success) res.json({ success: true, message: 'Penghuni berhasil dihapus.' });
  else res.status(500).json({ error: result.error });
});

/* ============================================================
   HALAMAN
============================================================ */
app.get('/login',  (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/',       (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

/* ============================================================
   START — inisialisasi warga DB lalu jalankan server
============================================================ */
initWargaDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n✅  Server Kas Canggu Citra Maja  →  http://localhost:${PORT}`);
    console.log(`🔐  Login admin keuangan          →  username=admin  password=admin123`);
    console.log(`🏠  Portal Penghuni               →  http://localhost:${PORT}/dashboard_penghuni.html`);
    console.log(`⚙️   Admin Password Penghuni       →  http://localhost:${PORT}/admin_password.html`);
    console.log(`💳  Form Pembayaran               →  http://localhost:${PORT}/form_pembayaran_warga.html\n`);
  });
});
