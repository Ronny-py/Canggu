const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const DB_PATH = path.join(__dirname, '../data/kas.db');
let db;

async function getDB() {
  if (db) return db;
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new SQL.Database();
    saveDB();
  }
  createTables();
  migrateColumns();
  return db;
}

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS transaksi (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      tanggal    TEXT NOT NULL,
      jenis      TEXT NOT NULL CHECK(jenis IN ('masuk','keluar')),
      kategori   TEXT NOT NULL,
      blok       TEXT DEFAULT '',
      no_rumah   TEXT DEFAULT '',
      nama       TEXT DEFAULT '',
      wa         TEXT DEFAULT '',
      keterangan TEXT NOT NULL DEFAULT '',
      jumlah     REAL NOT NULL,
      bukti_url     TEXT DEFAULT '',
      bukti_path    TEXT DEFAULT '',
      terkonfirmasi  INTEGER DEFAULT 0,
      dikonfirmasi_at TEXT DEFAULT NULL,
      created_at    TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
}

// Tambah kolom baru ke tabel lama (aman dijalankan berkali-kali)
function migrateColumns() {
  const existing = db.exec("PRAGMA table_info(transaksi)")[0];
  const cols = existing ? existing.values.map(r => r[1]) : [];
  const toAdd = {
    blok:          "TEXT DEFAULT ''",
    no_rumah:      "TEXT DEFAULT ''",
    nama:          "TEXT DEFAULT ''",
    wa:            "TEXT DEFAULT ''",
    bukti_url:     "TEXT DEFAULT ''",
    bukti_path:    "TEXT DEFAULT ''",
    terkonfirmasi:    "INTEGER DEFAULT 0",
    dikonfirmasi_at: "TEXT DEFAULT NULL",
  };
  for (const [col, def] of Object.entries(toAdd)) {
    if (!cols.includes(col)) {
      db.run(`ALTER TABLE transaksi ADD COLUMN ${col} ${def}`);
      console.log(`✅ Kolom ${col} ditambahkan ke transaksi`);
    }
  }
}

function saveDB() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

module.exports = { getDB, saveDB };
