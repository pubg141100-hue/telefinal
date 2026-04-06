// ============================================================
// admin.js v6 — Panel Admin + Kelola Produk Manual
// ============================================================

const cron   = require('node-cron');
const db     = require('./db');
const config = require('./config');

const ADMIN_ID = String(config.TOKO.ADMIN_CHAT_ID);

function esc(t) {
  return String(t || '').replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
}

function rp(n) {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

function isAdmin(chatId) {
  return String(chatId) === ADMIN_ID;
}

// ── Menu Admin ───────────────────────────────────────────────
function menuAdmin() {
  return {
    teks:
      '🔧 *PANEL ADMIN*\n' +
      '━━━━━━━━━━━━━━━━━━━━\n' +
      'Selamat datang, Admin\\!\n\nPilih menu 👇',
    keyboard: {
      inline_keyboard: [
        [{ text: '📊 Rekap Hari Ini',  callback_data: 'admin:rekap'     }],
        [{ text: '⏳ Order Pending',    callback_data: 'admin:pending'   }],
        [{ text: '🗂️ Produk Manual',   callback_data: 'admin:produk'    }],
        [{ text: '📢 Broadcast',        callback_data: 'admin:broadcast' }],
        [{ text: '🚫 Blacklist',        callback_data: 'admin:blacklist' }],
      ],
    },
  };
}

// ── Rekap ────────────────────────────────────────────────────
function pesanRekap() {
  const r = db.rekapHarian();
  return (
    '📊 *REKAP HARI INI*\n' +
    '━━━━━━━━━━━━━━━━━━━━\n' +
    '📥 Total Order  : ' + esc(r.total) + '\n' +
    '✅ Lunas        : ' + esc(r.lunas) + '\n' +
    '⏳ Pending      : ' + esc(r.pending) + '\n' +
    '❌ Expired      : ' + esc(r.expired) + '\n' +
    '━━━━━━━━━━━━━━━━━━━━\n' +
    '💰 Total Omzet  : *' + esc(rp(r.omzet)) + '*\n' +
    '   \\- Premku   : ' + esc(rp(r.omzet_premku)) + '\n' +
    '   \\- Manual   : ' + esc(rp(r.omzet_manual))
  );
}

// ── Pending ──────────────────────────────────────────────────
function pesanPending() {
  const list = db.orderPending();
  if (list.length === 0) return '✅ Tidak ada order pending\\.';
  let teks = '⏳ *ORDER PENDING*\n━━━━━━━━━━━━━━━━━━━━\n\n';
  list.forEach((o, i) => {
    const tgl = new Date(o.created_at).toLocaleString('id-ID');
    teks +=
      (i + 1) + '\\. `' + esc(o.invoice) + '`\n' +
      '   📦 ' + esc(o.product_name) + '\n' +
      '   💰 ' + esc(rp(o.amount)) + ' \\| ' + esc(o.product_tipe) + '\n' +
      '   🕐 ' + esc(tgl) + '\n\n';
  });
  return teks;
}

// ── Panel Produk Manual ──────────────────────────────────────
function pesanProdukManual() {
  const list = db.semuaProdukManual();
  let teks = '🗂️ *PRODUK MANUAL*\n━━━━━━━━━━━━━━━━━━━━\n\n';

  if (list.length === 0) {
    teks += '_Belum ada produk manual\\._\n';
  } else {
    list.forEach((p, i) => {
      const stok  = db.stokTersedia(p.id);
      const aktif = p.aktif ? '✅' : '❌';
      teks +=
        (i + 1) + '\\. ' + aktif + ' *' + esc(p.nama) + '*\n' +
        '   💰 ' + esc(rp(p.harga)) + ' \\| Stok: ' + esc(stok) + '\n' +
        '   ID: `M' + esc(p.id) + '`\n\n';
    });
  }

  return {
    teks,
    keyboard: {
      inline_keyboard: [
        [{ text: '➕ Tambah Produk',    callback_data: 'admin:pm_tambah'  }],
        [{ text: '📦 Kelola Stok',      callback_data: 'admin:pm_stok'    }],
        [{ text: '👁️ Aktif/Nonaktif',  callback_data: 'admin:pm_toggle'  }],
        [{ text: '🗑️ Hapus Produk',    callback_data: 'admin:pm_hapus'   }],
        [{ text: '🔙 Panel Admin',      callback_data: 'admin:panel'      }],
      ],
    },
  };
}

// ── Detail stok produk manual ────────────────────────────────
function pesanStokProduk(produkId) {
  const p    = db.getProdukManual(produkId);
  if (!p) return { teks: '❌ Produk tidak ditemukan\\.', keyboard: null };

  const info = db.infoStokManual(produkId);
  const teks =
    '📦 *STOK PRODUK*\n' +
    '━━━━━━━━━━━━━━━━━━━━\n' +
    '📦 Produk   : *' + esc(p.nama) + '*\n' +
    '✅ Tersedia : ' + esc(info.tersedia) + '\n' +
    '🔒 Reserved : ' + esc(info.reserved) + '\n' +
    '📤 Terpakai : ' + esc(info.terpakai) + '\n' +
    '📊 Total    : ' + esc(info.total) + '\n' +
    '━━━━━━━━━━━━━━━━━━━━\n\n' +
    'Untuk tambah akun, ketik:\n' +
    '`/tambahakun ' + p.id + '`\n\n' +
    '_Lalu kirim data akun satu per baris_';

  return {
    teks,
    keyboard: {
      inline_keyboard: [
        [{ text: '🔙 Produk Manual', callback_data: 'admin:produk' }],
      ],
    },
  };
}

// ── Blacklist ────────────────────────────────────────────────
function pesanBlacklist() {
  const list = db.daftarBlacklist();
  if (list.length === 0) {
    return {
      teks: '✅ Blacklist kosong\\.',
      keyboard: { inline_keyboard: [[{ text: '🔙 Panel Admin', callback_data: 'admin:panel' }]] },
    };
  }
  let teks = '🚫 *DAFTAR BLACKLIST*\n━━━━━━━━━━━━━━━━━━━━\n\n';
  list.forEach((b, i) => {
    teks += (i + 1) + '\\. `' + esc(b.chat_id) + '`\n   ' + esc(b.reason) + '\n\n';
  });
  return {
    teks,
    keyboard: {
      inline_keyboard: [
        [{ text: '➕ Tambah', callback_data: 'admin:bl_tambah' }],
        [{ text: '➖ Hapus',  callback_data: 'admin:bl_hapus'  }],
        [{ text: '🔙 Panel Admin', callback_data: 'admin:panel' }],
      ],
    },
  };
}

// ============================================================
// HANDLER TEKS ADMIN
// ============================================================
async function handleAdminTeks(chatId, teks, s, fn) {
  const input = teks.trim();

  // /tambahakun [produkId]
  if (input.startsWith('/tambahakun ')) {
    const produkId = parseInt(input.split(' ')[1]);
    const produk   = db.getProdukManual(produkId);
    if (!produk) return fn.kirim(chatId, '❌ Produk ID `' + esc(produkId) + '` tidak ditemukan\\.', null);

    s.state             = 'admin_input_akun';
    s.adminInput.produkId = produkId;
    s.adminInput.produkNama = produk.nama;

    return fn.kirim(chatId,
      '📦 *Tambah Akun ke: ' + esc(produk.nama) + '*\n\n' +
      'Kirim data akun satu per baris\\.\n' +
      'Format bebas, contoh:\n\n' +
      '`user1@gmail.com:pass123`\n' +
      '`user2@gmail.com:pass456`\n\n' +
      '_Kirim sekarang:_', null
    );
  }

  // /blokir [chatId] [alasan]
  if (input.startsWith('/blokir ')) {
    const parts  = input.split(' ');
    const target = parts[1];
    const alasan = parts.slice(2).join(' ') || 'Tidak ada alasan';
    if (!target) return fn.kirim(chatId, 'Format: `/blokir chatId alasan`', null);
    db.tambahBlacklist(target, alasan);
    return fn.kirim(chatId, '✅ `' + esc(target) + '` berhasil diblokir\\.', null);
  }

  // /unblokir [chatId]
  if (input.startsWith('/unblokir ')) {
    const target = input.split(' ')[1];
    if (!target) return fn.kirim(chatId, 'Format: `/unblokir chatId`', null);
    db.hapusBlacklist(target);
    return fn.kirim(chatId, '✅ `' + esc(target) + '` berhasil dihapus dari blacklist\\.', null);
  }

  // /broadcast [pesan]
  if (input.startsWith('/broadcast ')) {
    const pesan     = input.slice('/broadcast '.length).trim();
    const pelanggan = db.semuaPelanggan();
    if (pelanggan.length === 0) return fn.kirim(chatId, '😔 Belum ada pelanggan terdaftar\\.', null);

    await fn.kirim(chatId, '📢 Mengirim ke *' + esc(pelanggan.length) + '* pelanggan\\.\\.\\.', null);

    let berhasil = 0, gagal = 0;
    for (const p of pelanggan) {
      try {
        await fn.kirimRaw(p.chat_id,
          '📢 *Pengumuman dari ' + esc(config.TOKO.NAMA) + '*\n\n' + esc(pesan)
        );
        berhasil++;
        await new Promise(r => setTimeout(r, 100));
      } catch { gagal++; }
    }
    return fn.kirim(chatId,
      '✅ Selesai\\!\n✅ Berhasil: ' + esc(berhasil) + '\n❌ Gagal: ' + esc(gagal), null
    );
  }

  // State: input nama produk manual
  if (s.state === 'admin_input_nama') {
    s.adminInput.nama  = input;
    s.state            = 'admin_input_deskripsi';
    return fn.kirim(chatId,
      '📝 Masukkan deskripsi produk\\:\n_\\(atau ketik "skip" jika tidak ada\\)_', null
    );
  }

  // State: input deskripsi
  if (s.state === 'admin_input_deskripsi') {
    s.adminInput.deskripsi = input === 'skip' ? '' : input;
    s.state                = 'admin_input_harga';
    return fn.kirim(chatId, '💰 Masukkan harga jual \\(angka saja\\)\\:', null);
  }

  // State: input harga
  if (s.state === 'admin_input_harga') {
    const harga = parseInt(input.replace(/\D/g, ''));
    if (isNaN(harga) || harga <= 0) {
      return fn.kirim(chatId, '❌ Harga tidak valid\\. Masukkan angka saja:', null);
    }

    const id = db.tambahProdukManual({
      nama:      s.adminInput.nama,
      deskripsi: s.adminInput.deskripsi,
      harga,
    });

    s.state      = 'menu';
    s.adminInput = {};

    return fn.kirim(chatId,
      '✅ *Produk berhasil dibuat\\!*\n\n' +
      '📦 ' + esc(s.adminInput.nama || 'Produk') + '\n' +
      '💰 ' + esc(rp(harga)) + '\n' +
      '🆔 ID: `M' + esc(id) + '`\n\n' +
      'Tambah akun dengan:\n`/tambahakun ' + esc(id) + '`', null
    );
  }

  // State: input data akun
  if (s.state === 'admin_input_akun') {
    const baris    = input.split('\n').filter(b => b.trim());
    const produkId = s.adminInput.produkId;
    const nama     = s.adminInput.produkNama;

    db.tambahAkunManual(produkId, baris);

    const stok   = db.stokTersedia(produkId);
    s.state      = 'menu';
    s.adminInput = {};

    return fn.kirim(chatId,
      '✅ *' + esc(baris.length) + ' akun berhasil ditambahkan\\!*\n\n' +
      '📦 Produk: ' + esc(nama) + '\n' +
      '📊 Stok sekarang: *' + esc(stok) + '* tersedia', null
    );
  }

  // State: input toggle produk
  if (s.state === 'admin_pm_toggle') {
    const id     = parseInt(input.replace(/\D/g, ''));
    const produk = db.getProdukManual(id);
    if (!produk) return fn.kirim(chatId, '❌ ID tidak valid\\.', null);

    const aktifBaru = produk.aktif ? 0 : 1;
    db.updateAktifProdukManual(id, aktifBaru);
    s.state = 'menu';

    return fn.kirim(chatId,
      '✅ Produk *' + esc(produk.nama) + '* ' +
      (aktifBaru ? 'diaktifkan ✅' : 'dinonaktifkan ❌') + '\\.', null
    );
  }

  // State: input hapus produk
  if (s.state === 'admin_pm_hapus') {
    const id     = parseInt(input.replace(/\D/g, ''));
    const produk = db.getProdukManual(id);
    if (!produk) return fn.kirim(chatId, '❌ ID tidak valid\\.', null);

    db.hapusProdukManual(id);
    s.state = 'menu';
    return fn.kirim(chatId, '✅ Produk *' + esc(produk.nama) + '* berhasil dihapus\\.', null);
  }

  // State: input stok produk
  if (s.state === 'admin_pm_stok') {
    const id = parseInt(input.replace(/[^0-9]/g, ''));
    s.state  = 'menu';
    const r  = pesanStokProduk(id);
    return fn.kirim(chatId, r.teks, r.keyboard);
  }

  // State: bl_tambah
  if (s.state === 'admin_bl_tambah') {
    const parts  = input.split(' ');
    const target = parts[0];
    const alasan = parts.slice(1).join(' ') || 'Tidak ada alasan';
    db.tambahBlacklist(target, alasan);
    s.state = 'menu';
    return fn.kirim(chatId, '✅ `' + esc(target) + '` diblokir\\.', null);
  }

  // State: bl_hapus
  if (s.state === 'admin_bl_hapus') {
    db.hapusBlacklist(input);
    s.state = 'menu';
    return fn.kirim(chatId, '✅ `' + esc(input) + '` dihapus dari blacklist\\.', null);
  }

  return false;
}

// ============================================================
// HANDLER CALLBACK ADMIN
// ============================================================
async function handleAdminCallback(chatId, nilai, msgId, s, fn) {

  if (nilai === 'panel') {
    const m = menuAdmin();
    return fn.edit(chatId, msgId, m.teks, m.keyboard);
  }

  if (nilai === 'rekap') {
    return fn.edit(chatId, msgId, pesanRekap(), {
      inline_keyboard: [[{ text: '🔙 Panel Admin', callback_data: 'admin:panel' }]],
    });
  }

  if (nilai === 'pending') {
    return fn.edit(chatId, msgId, pesanPending(), {
      inline_keyboard: [[{ text: '🔙 Panel Admin', callback_data: 'admin:panel' }]],
    });
  }

  if (nilai === 'produk') {
    const m = pesanProdukManual();
    return fn.edit(chatId, msgId, m.teks, m.keyboard);
  }

  if (nilai === 'pm_tambah') {
    s.state      = 'admin_input_nama';
    s.adminInput = {};
    return fn.edit(chatId, msgId,
      '➕ *Tambah Produk Manual*\n\nMasukkan nama produk:', {
        inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:produk' }]],
      }
    );
  }

  if (nilai === 'pm_stok') {
    const list = db.semuaProdukManual();
    if (list.length === 0) {
      return fn.edit(chatId, msgId, '😔 Belum ada produk manual\\.', {
        inline_keyboard: [[{ text: '🔙 Produk Manual', callback_data: 'admin:produk' }]],
      });
    }
    s.state = 'admin_pm_stok';
    let teks = '📦 *Pilih Produk*\n\nKetik ID produk\\:\n\n';
    list.forEach(p => {
      teks += '`' + esc(p.id) + '` \\- ' + esc(p.nama) + ' \\(Stok: ' + esc(db.stokTersedia(p.id)) + '\\)\n';
    });
    return fn.edit(chatId, msgId, teks, {
      inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:produk' }]],
    });
  }

  if (nilai === 'pm_toggle') {
    const list = db.semuaProdukManual();
    if (list.length === 0) {
      return fn.edit(chatId, msgId, '😔 Belum ada produk manual\\.', {
        inline_keyboard: [[{ text: '🔙 Produk Manual', callback_data: 'admin:produk' }]],
      });
    }
    s.state = 'admin_pm_toggle';
    let teks = '👁️ *Aktif/Nonaktif Produk*\n\nKetik ID produk\\:\n\n';
    list.forEach(p => {
      teks += (p.aktif ? '✅' : '❌') + ' `' + esc(p.id) + '` \\- ' + esc(p.nama) + '\n';
    });
    return fn.edit(chatId, msgId, teks, {
      inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:produk' }]],
    });
  }

  if (nilai === 'pm_hapus') {
    const list = db.semuaProdukManual();
    if (list.length === 0) {
      return fn.edit(chatId, msgId, '😔 Belum ada produk manual\\.', {
        inline_keyboard: [[{ text: '🔙 Produk Manual', callback_data: 'admin:produk' }]],
      });
    }
    s.state = 'admin_pm_hapus';
    let teks = '🗑️ *Hapus Produk*\n\n⚠️ Semua akun terkait ikut terhapus\\!\n\nKetik ID produk\\:\n\n';
    list.forEach(p => {
      teks += '`' + esc(p.id) + '` \\- ' + esc(p.nama) + '\n';
    });
    return fn.edit(chatId, msgId, teks, {
      inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:produk' }]],
    });
  }

  if (nilai === 'broadcast') {
    return fn.edit(chatId, msgId,
      '📢 *Broadcast Pesan*\n\nKetik:\n`/broadcast pesan kamu di sini`', {
        inline_keyboard: [[{ text: '🔙 Panel Admin', callback_data: 'admin:panel' }]],
      }
    );
  }

  if (nilai === 'blacklist') {
    const bl = pesanBlacklist();
    return fn.edit(chatId, msgId, bl.teks, bl.keyboard);
  }

  if (nilai === 'bl_tambah') {
    s.state = 'admin_bl_tambah';
    return fn.edit(chatId, msgId,
      '➕ Ketik ChatID dan alasan:\n`chatId alasan`', {
        inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:blacklist' }]],
      }
    );
  }

  if (nilai === 'bl_hapus') {
    s.state = 'admin_bl_hapus';
    return fn.edit(chatId, msgId,
      '➖ Ketik ChatID yang mau dihapus:', {
        inline_keyboard: [[{ text: '❌ Batal', callback_data: 'admin:blacklist' }]],
      }
    );
  }

  return false;
}

// ── Laporan harian ───────────────────────────────────────────
function mulaiLaporanHarian(kirimAdmin) {
  cron.schedule('0 0 * * *', async () => {
    console.log('[CRON] Laporan harian...');
    await kirimAdmin(
      '📊 *LAPORAN HARIAN*\n' +
      esc(new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })) + '\n' +
      '━━━━━━━━━━━━━━━━━━━━\n' +
      pesanRekap()
    );
  }, { timezone: 'Asia/Jakarta' });
  console.log('[CRON] Laporan harian dijadwalkan 00:00 WIB');
}

module.exports = {
  isAdmin, menuAdmin, pesanRekap,
  handleAdminTeks, handleAdminCallback,
  mulaiLaporanHarian,
};
