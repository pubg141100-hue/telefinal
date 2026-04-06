// ============================================================
// polling.js v6 — Handle produk Premku & Manual
// ============================================================

const config  = require('./config');
const api     = require('./api');
const db      = require('./db');
const session = require('./session');

function esc(t) {
  return String(t || '').replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
}

function rp(n) {
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}

function mulai(chatId, invoice, info, kirim, kirimAdmin) {
  console.log('[POLLING] Mulai:', invoice, '| tipe:', info.tipe);
  const start = Date.now();

  const timer = setInterval(async () => {
    try {
      if (Date.now() - start >= config.POLLING.TIMEOUT_MS) {
        clearInterval(timer);

        if (info.tipe === 'manual') {
          db.lepasReservasi(invoice);
          console.log('[POLLING] Reservasi dilepas:', invoice);
        }

        db.updateOrder(invoice, 'expired', null);
        session.reset(chatId);

        await kirim(chatId,
          '⏰ *Waktu pembayaran habis*\n\n' +
          'Invoice `' + esc(invoice) + '` sudah kadaluarsa\\.\n\n' +
          'Ketik /start untuk order lagi ya 😊'
        );
        return;
      }

      const res    = await api.cekStatus(invoice);
      const status = (res && (res.status || (res.data && res.data.status)) || '').toLowerCase();
      console.log('[POLLING]', invoice, '->', status || 'pending');

      if (!['paid', 'success', 'completed'].includes(status)) return;

      clearInterval(timer);
      console.log('[POLLING] ✅ Lunas:', invoice, '| tipe:', info.tipe);

      let akunTeks = '';

      if (info.tipe === 'manual') {
        const akun = db.konfirmasiAkun(invoice);
        if (akun) {
          akunTeks = akun.data_akun;
        } else {
          akunTeks = 'Akun sedang diproses\\. Admin akan menghubungi kamu segera\\.';
          await kirimAdmin(
            '🚨 *DARURAT \\- AKUN TIDAK TERSEDIA\\!*\n\n' +
            '📦 Produk  : ' + esc(info.produk) + '\n' +
            '🔖 Invoice : `' + esc(invoice) + '`\n' +
            '💰 Total   : ' + esc(rp(info.total)) + '\n' +
            '🆔 ChatID  : `' + esc(chatId) + '`\n\n' +
            '⚠️ Pelanggan sudah bayar tapi akun tidak tersedia\\!\n' +
            'Segera hubungi pelanggan dan kirim akun manual\\!'
          );
        }
      } else {
        const akun = res.data && (res.data.account || res.data.account_data || res.data.detail) || null;
        akunTeks = akun
          ? (typeof akun === 'object'
              ? Object.entries(akun).map(([k, v]) => k + ': ' + v).join('\n')
              : String(akun))
          : 'Cek panel Premku untuk data akun\\.';
      }

      db.updateOrder(invoice, 'success', akunTeks);
      session.reset(chatId);

      await kirim(chatId,
        '✅ *PEMBAYARAN BERHASIL\\!*\n' +
        '━━━━━━━━━━━━━━━━━━━━\n' +
        '📦 Produk  : ' + esc(info.produk) + '\n' +
        '🔖 Invoice : `' + esc(invoice) + '`\n' +
        '━━━━━━━━━━━━━━━━━━━━\n\n' +
        '🎉 *Data Akun kamu:*\n' +
        '```\n' + akunTeks + '\n```\n\n' +
        'Makasih udah order di *' + esc(info.toko) + '* 🙏\n' +
        'Ada masalah\\? Hubungi admin ya\\!'
      );

      await kirimAdmin(
        '✅ *ORDER LUNAS\\!*\n' +
        '━━━━━━━━━━━━━━━━━━━━\n' +
        '📦 Produk  : ' + esc(info.produk) + '\n' +
        '🔖 Invoice : `' + esc(invoice) + '`\n' +
        '💰 Total   : ' + esc(rp(info.total)) + '\n' +
        '📦 Tipe    : ' + (info.tipe === 'manual' ? 'Produk Manual' : 'Premku')
      );

    } catch (err) {
      console.error('[POLLING ERROR]', err.message);
    }
  }, config.POLLING.INTERVAL_MS);

  const s = session.get(chatId);
  s.timer = timer;
}

module.exports = { mulai };
