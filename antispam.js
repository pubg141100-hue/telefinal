// ============================================================
// antispam.js — Anti Spam & Rate Limiter
// Membatasi jumlah pesan per pelanggan per menit
// ============================================================

// Simpan riwayat pesan per chatId di memori
// Format: { chatId: { count: N, resetAt: timestamp, warned: bool } }
const riwayat = new Map();

const BATAS_PESAN    = 10;   // maksimal pesan per jendela waktu
const JENDELA_MS     = 60000; // jendela waktu 1 menit (60.000 ms)
const COOLDOWN_MS    = 30000; // cooldown 30 detik setelah kena spam

/**
 * Cek apakah pesan dari chatId ini dianggap spam
 * Return: { spam: false } atau { spam: true, alasan: '...' }
 */
function cek(chatId) {
  const sekarang = Date.now();
  const id       = String(chatId);

  if (!riwayat.has(id)) {
    riwayat.set(id, { count: 0, resetAt: sekarang + JENDELA_MS, warned: false, cooldownUntil: 0 });
  }

  const r = riwayat.get(id);

  // Cek apakah sedang dalam cooldown
  if (r.cooldownUntil > sekarang) {
    const sisaDetik = Math.ceil((r.cooldownUntil - sekarang) / 1000);
    return {
      spam:   true,
      tipe:   'cooldown',
      alasan: `Kamu terlalu banyak kirim pesan\\. Tunggu *${sisaDetik} detik* lagi ya 😅`,
    };
  }

  // Reset jendela waktu jika sudah lewat
  if (sekarang > r.resetAt) {
    r.count    = 0;
    r.resetAt  = sekarang + JENDELA_MS;
    r.warned   = false;
  }

  // Tambah counter
  r.count++;

  // Cek apakah melebihi batas
  if (r.count > BATAS_PESAN) {
    // Set cooldown
    r.cooldownUntil = sekarang + COOLDOWN_MS;
    r.count         = 0;
    return {
      spam:   true,
      tipe:   'limit',
      alasan: `Wah kebanyakan pesan nih\\! Tunggu *${COOLDOWN_MS / 1000} detik* ya 😅`,
    };
  }

  // Warning jika mendekati batas (80%)
  if (r.count >= Math.floor(BATAS_PESAN * 0.8) && !r.warned) {
    r.warned = true;
    return {
      spam:    false,
      warning: true,
      pesan:   `⚠️ Kamu udah kirim banyak pesan nih\\. Pelan\\-pelan aja ya 😊`,
    };
  }

  return { spam: false };
}

/**
 * Reset counter untuk chatId tertentu (misal setelah selesai transaksi)
 */
function reset(chatId) {
  riwayat.delete(String(chatId));
}

/**
 * Bersihkan data lama dari memori setiap 5 menit
 * Mencegah memory leak jika ada banyak user
 */
setInterval(() => {
  const sekarang = Date.now();
  for (const [id, r] of riwayat.entries()) {
    if (sekarang > r.resetAt && r.cooldownUntil < sekarang) {
      riwayat.delete(id);
    }
  }
}, 5 * 60 * 1000);

module.exports = { cek, reset };
