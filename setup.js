// ============================================================
// setup.js — Mode Setup Otomatis Banner
// Dijalankan sekali saat BANNER_ID kosong di config
// ============================================================

const fs   = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, 'config.js');

/**
 * Cek apakah banner sudah di-setup
 */
function sudahSetup(config) {
  return config.TELEGRAM.BANNER_ID && config.TELEGRAM.BANNER_ID.length > 0;
}

/**
 * Simpan file_id banner ke config.js
 */
function simpanBannerId(fileId) {
  try {
    let isi = fs.readFileSync(CONFIG_PATH, 'utf8');
    isi = isi.replace(
      /BANNER_ID:\s*'[^']*'/,
      "BANNER_ID: '" + fileId + "'"
    );
    fs.writeFileSync(CONFIG_PATH, isi, 'utf8');
    console.log('[SETUP] Banner ID tersimpan:', fileId);
    return true;
  } catch (err) {
    console.error('[SETUP ERROR] Gagal simpan banner ID:', err.message);
    return false;
  }
}

/**
 * Mulai mode setup — minta admin kirim foto banner
 */
async function mulaiSetup(bot, adminId, onSelesai) {
  console.log('\n[SETUP] Banner belum di-setup. Masuk mode setup...');

  await bot.sendMessage(adminId,
    '👋 *Halo Admin\\!*\n\n' +
    'Bot butuh banner/logo toko kamu\\.\n\n' +
    '📸 *Kirim foto banner sekarang* untuk melanjutkan setup\\.\n\n' +
    '_Foto akan digunakan sebagai header pesan sambutan pelanggan\\_',
    { parse_mode: 'MarkdownV2' }
  );

  // Tunggu admin kirim foto
  const handler = async (msg) => {
    if (String(msg.chat.id) !== String(adminId)) return;
    if (!msg.photo) {
      await bot.sendMessage(adminId,
        '❌ Itu bukan foto\\. Kirim foto banner ya\\!',
        { parse_mode: 'MarkdownV2' }
      );
      return;
    }

    // Ambil foto kualitas terbaik (array foto, index terakhir = terbesar)
    const foto   = msg.photo[msg.photo.length - 1];
    const fileId = foto.file_id;

    // Simpan ke config.js
    const berhasil = simpanBannerId(fileId);

    if (berhasil) {
      await bot.sendMessage(adminId,
        '✅ *Setup banner selesai\\!*\n\n' +
        'File ID tersimpan di config\\.js\\.\n' +
        'Bot siap menerima pelanggan\\! 🚀',
        { parse_mode: 'MarkdownV2' }
      );

      // Hapus listener setup
      bot.removeListener('message', handler);

      // Callback: lanjutkan startup normal
      if (onSelesai) onSelesai(fileId);
    } else {
      await bot.sendMessage(adminId,
        '⚠️ Gagal simpan\\. Coba kirim foto lagi\\.',
        { parse_mode: 'MarkdownV2' }
      );
    }
  };

  bot.on('message', handler);
}

module.exports = { sudahSetup, mulaiSetup };
