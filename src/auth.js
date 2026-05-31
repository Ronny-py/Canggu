const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { getDB, saveDB } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'kas-canggu-secret-2024';
const SALT_ROUNDS = 10;

// Buat tabel users jika belum ada + buat admin default
async function initUsers() {
  const db = await getDB();

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);

  // Cek apakah admin sudah ada
  const stmt = db.prepare(`SELECT id FROM users WHERE username = 'admin'`);
  stmt.step();
  const existing = stmt.getAsObject();
  stmt.free();

  if (!existing.id) {
    // Buat admin default: username=admin, password=admin123
    const hashed = await bcrypt.hash('admin123', SALT_ROUNDS);
    db.run(`INSERT INTO users (username, password) VALUES ('admin', ?)`, [hashed]);
    saveDB();
    console.log('✅ Admin default dibuat: username=admin, password=admin123');
  }
}

initUsers();

// Middleware: verifikasi token JWT
function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ message: 'Token tidak ditemukan' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Token tidak valid atau sudah expired' });
  }
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Username dan password wajib diisi' });
  }

  try {
    const db = await getDB();
    const stmt = db.prepare(`SELECT * FROM users WHERE username = ?`);
    stmt.bind([username]);
    stmt.step();
    const user = stmt.getAsObject();
    stmt.free();

    if (!user.id) {
      return res.status(401).json({ message: 'Username atau password salah' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: 'Username atau password salah' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({ token, username: user.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Terjadi kesalahan server' });
  }
});

// POST /api/auth/verify
router.post('/verify', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.json({ valid: false });

  try {
    jwt.verify(token, JWT_SECRET);
    res.json({ valid: true });
  } catch {
    res.json({ valid: false });
  }
});

// POST /api/auth/ganti-password (butuh login)
router.post('/ganti-password', authMiddleware, async (req, res) => {
  const { passwordLama, passwordBaru } = req.body;

  if (!passwordLama || !passwordBaru) {
    return res.status(400).json({ message: 'Password lama dan baru wajib diisi' });
  }

  if (passwordBaru.length < 6) {
    return res.status(400).json({ message: 'Password baru minimal 6 karakter' });
  }

  try {
    const db = await getDB();
    const stmt = db.prepare(`SELECT * FROM users WHERE id = ?`);
    stmt.bind([req.user.id]);
    stmt.step();
    const user = stmt.getAsObject();
    stmt.free();

    const match = await bcrypt.compare(passwordLama, user.password);
    if (!match) {
      return res.status(401).json({ message: 'Password lama salah' });
    }

    const hashed = await bcrypt.hash(passwordBaru, SALT_ROUNDS);
    db.run(`UPDATE users SET password = ? WHERE id = ?`, [hashed, req.user.id]);
    saveDB();

    res.json({ success: true, message: 'Password berhasil diubah' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Terjadi kesalahan server' });
  }
});

module.exports = { router, authMiddleware };
