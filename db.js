// ============================================================
// db.js v6 — Database dengan sistem produk manual & reservasi
// ============================================================

const Database = require('better-sqlite3');
const fs       = require('fs');
const path     = require('path');
const config   = require('./config');

const dir = path.dirname(config.DATABASE.PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const db = new Database(config.DATABASE.PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice      TEXT UNIQUE NOT NULL,
    product_name TEXT,
    product_tipe TEXT DEFAULT 'premku',
    customer     TEXT,
    chat_id      TEXT,
    amount       INTEGER,
    status       TEXT DEFAULT 'pending',
    account_data TEXT,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS blacklist (
    chat_id    TEXT PRIMARY KEY,
    reason     TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS pelanggan (
    chat_id    TEXT PRIMARY KEY,
    username   TEXT,
    first_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS produk_manual (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nama        TEXT NOT NULL,
    deskripsi   TEXT,
    harga       INTEGER NOT NULL,
    aktif       INTEGER DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS akun_manual (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    produk_id        INTEGER NOT NULL,
    data_akun        TEXT NOT NULL,
    status           TEXT DEFAULT 'tersedia',
    invoice_reserved TEXT,
    reserved_at      DATETIME,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (produk_id) REFERENCES produk_manual(id)
  );
`);

// ============================================================
// ORDERS
// ============================================================
function simpanOrder(data) {
  db.prepare(`
    INSERT INTO orders (invoice, product_name, product_tipe, customer, chat_id, amount)
    VALUES (@invoice, @product_name, @product_tipe, @customer, @chat_id, @amount)
  `).run(data);
}

function updateOrder(invoice, status, account_data) {
  db.prepare(`
    UPDATE orders SET status = ?, account_data = ? WHERE invoice = ?
  `).run(status, account_data || null, invoice);
}

function cariOrder(invoice) {
  return db.prepare(`SELECT * FROM orders WHERE invoice = ?`).get(invoice);
}

function riwayatOrder(chatId, limit = 5) {
  return db.prepare(`
    SELECT * FROM orders WHERE chat_id = ? ORDER BY created_at DESC LIMIT ?
  `).all(String(chatId), limit);
}

function rekapHarian() {
  return db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as lunas,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired,
      SUM(CASE WHEN status = 'success' THEN amount ELSE 0 END) as omzet,
      SUM(CASE WHEN status = 'success' AND product_tipe = 'premku'  THEN amount ELSE 0 END) as omzet_premku,
      SUM(CASE WHEN status = 'success' AND product_tipe = 'manual'  THEN amount ELSE 0 END) as omzet_manual
    FROM orders
    WHERE date(created_at) = date('now', 'localtime')
  `).get();
}

function orderPending() {
  return db.prepare(`
    SELECT * FROM orders WHERE status = 'pending' ORDER BY created_at DESC LIMIT 10
  `).all();
}

// ============================================================
// BLACKLIST
// ============================================================
function tambahBlacklist(chatId, reason) {
  db.prepare(`INSERT OR REPLACE INTO blacklist (chat_id, reason) VALUES (?, ?)`)
    .run(String(chatId), reason || 'Tidak ada alasan');
}

function hapusBlacklist(chatId) {
  db.prepare(`DELETE FROM blacklist WHERE chat_id = ?`).run(String(chatId));
}

function cekBlacklist(chatId) {
  return db.prepare(`SELECT * FROM blacklist WHERE chat_id = ?`).get(String(chatId));
}

function daftarBlacklist() {
  return db.prepare(`SELECT * FROM blacklist ORDER BY created_at DESC`).all();
}

// ============================================================
// PELANGGAN
// ============================================================
function simpanPelanggan(chatId, username, firstName) {
  db.prepare(`INSERT OR REPLACE INTO pelanggan (chat_id, username, first_name) VALUES (?, ?, ?)`)
    .run(String(chatId), username || '', firstName || '');
}

function semuaPelanggan() {
  return db.prepare(`SELECT * FROM pelanggan`).all();
}

// ============================================================
// PRODUK MANUAL
// ============================================================
function tambahProdukManual({ nama, deskripsi, harga }) {
  const result = db.prepare(`
    INSERT INTO produk_manual (nama, deskripsi, harga) VALUES (?, ?, ?)
  `).run(nama, deskripsi || '', harga);
  return result.lastInsertRowid;
}

function semuaProdukManual(hanyaAktif = false) {
  const query = hanyaAktif
    ? `SELECT * FROM produk_manual WHERE aktif = 1 ORDER BY nama`
    : `SELECT * FROM produk_manual ORDER BY nama`;
  return db.prepare(query).all();
}

function getProdukManual(id) {
  return db.prepare(`SELECT * FROM produk_manual WHERE id = ?`).get(id);
}

function updateAktifProdukManual(id, aktif) {
  db.prepare(`UPDATE produk_manual SET aktif = ? WHERE id = ?`).run(aktif ? 1 : 0, id);
}

function hapusProdukManual(id) {
  // Hapus semua akun terkait dulu
  db.prepare(`DELETE FROM akun_manual WHERE produk_id = ?`).run(id);
  db.prepare(`DELETE FROM produk_manual WHERE id = ?`).run(id);
}

// Stok tersedia (tidak reserved, tidak terpakai)
function stokTersedia(produkId) {
  return db.prepare(`
    SELECT COUNT(*) as total FROM akun_manual
    WHERE produk_id = ? AND status = 'tersedia'
  `).get(produkId).total;
}

// Semua produk manual dengan info stok
function produkManualDenganStok() {
  const list = semuaProdukManual(true);
  return list.map(p => ({
    ...p,
    stock:      stokTersedia(p.id),
    harga_jual: p.harga,
    tipe:       'manual',
    // Buat ID unik agar tidak konflik dengan ID produk Premku
    id_display: 'M' + p.id,
  }));
}

// ============================================================
// AKUN MANUAL
// ============================================================

// Tambah akun baru ke produk
function tambahAkunManual(produkId, dataAkunList) {
  const stmt = db.prepare(`
    INSERT INTO akun_manual (produk_id, data_akun) VALUES (?, ?)
  `);
  const insert = db.transaction((list) => {
    for (const data of list) {
      if (data.trim()) stmt.run(produkId, data.trim());
    }
  });
  insert(dataAkunList);
}

// Reservasi akun untuk invoice tertentu (atomic dengan transaction)
function reservasiAkun(produkId, invoice) {
  const reservasi = db.transaction(() => {
    // Cari akun tersedia
    const akun = db.prepare(`
      SELECT * FROM akun_manual
      WHERE produk_id = ? AND status = 'tersedia'
      ORDER BY created_at ASC
      LIMIT 1
    `).get(produkId);

    if (!akun) return null;

    // Tandai sebagai reserved
    db.prepare(`
      UPDATE akun_manual
      SET status = 'reserved', invoice_reserved = ?, reserved_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(invoice, akun.id);

    return akun;
  });

  return reservasi();
}

// Konfirmasi akun setelah bayar (ubah reserved → terpakai)
function konfirmasiAkun(invoice) {
  const akun = db.prepare(`
    SELECT * FROM akun_manual WHERE invoice_reserved = ? AND status = 'reserved'
  `).get(invoice);

  if (akun) {
    db.prepare(`
      UPDATE akun_manual SET status = 'terpakai' WHERE id = ?
    `).run(akun.id);
  }

  return akun;
}

// Lepas reservasi (jika batal atau timeout)
function lepasReservasi(invoice) {
  db.prepare(`
    UPDATE akun_manual
    SET status = 'tersedia', invoice_reserved = NULL, reserved_at = NULL
    WHERE invoice_reserved = ? AND status = 'reserved'
  `).run(invoice);
}

// Auto-release reservasi yang sudah lebih dari 15 menit
function autoLepasReservasi() {
  const result = db.prepare(`
    UPDATE akun_manual
    SET status = 'tersedia', invoice_reserved = NULL, reserved_at = NULL
    WHERE status = 'reserved'
    AND reserved_at < datetime('now', '-15 minutes')
  `).run();

  if (result.changes > 0) {
    console.log('[DB] Auto-release', result.changes, 'reservasi expired');
  }
}

// Info stok lengkap per produk
function infoStokManual(produkId) {
  return db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'tersedia'  THEN 1 ELSE 0 END) as tersedia,
      SUM(CASE WHEN status = 'reserved'  THEN 1 ELSE 0 END) as reserved,
      SUM(CASE WHEN status = 'terpakai'  THEN 1 ELSE 0 END) as terpakai
    FROM akun_manual WHERE produk_id = ?
  `).get(produkId);
}

// Daftar akun per produk (untuk admin)
function daftarAkunManual(produkId) {
  return db.prepare(`
    SELECT * FROM akun_manual WHERE produk_id = ? ORDER BY created_at DESC
  `).all(produkId);
}

module.exports = {
  // Orders
  simpanOrder, updateOrder, cariOrder, riwayatOrder,
  rekapHarian, orderPending,
  // Blacklist
  tambahBlacklist, hapusBlacklist, cekBlacklist, daftarBlacklist,
  // Pelanggan
  simpanPelanggan, semuaPelanggan,
  // Produk manual
  tambahProdukManual, semuaProdukManual, getProdukManual,
  updateAktifProdukManual, hapusProdukManual,
  stokTersedia, produkManualDenganStok,
  // Akun manual
  tambahAkunManual, reservasiAkun, konfirmasiAkun,
  lepasReservasi, autoLepasReservasi,
  infoStokManual, daftarAkunManual,
};
