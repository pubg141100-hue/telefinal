const TelegramBot = require('node-telegram-bot-api');
const config      = require('./config');
const handler     = require('./handler');
const db          = require('./db');
const admin       = require('./admin');
const antispam    = require('./antispam');
const session     = require('./session');
const setup       = require('./setup');

const bot      = new TelegramBot(config.TELEGRAM.TOKEN, { polling: true });
const ADMIN_ID = String(config.TOKO.ADMIN_CHAT_ID);

console.log('\n=== BOT TELEGRAM PREMKU V6 STARTING ===');
console.log('Toko  :', config.TOKO.NAMA);
console.log('Markup:', config.TOKO.MARKUP + (config.TOKO.MARKUP_TYPE === 'percent' ? '%' : ' (fixed)'));
console.log('Admin :', ADMIN_ID);
console.log('=======================================\n');

function esc(t) {
  return String(t || '').replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
}

async function kirim(chatId, teks, keyboard) {
  try {
    const opt = { parse_mode: 'MarkdownV2' };
    if (keyboard) opt.reply_markup = keyboard;
    await bot.sendMessage(chatId, teks, opt);
  } catch (err) {
    console.error('[KIRIM ERROR]', chatId, err.message);
  }
}

async function kirimRaw(chatId, teks) {
  try {
    await bot.sendMessage(chatId, teks, { parse_mode: 'MarkdownV2' });
  } catch (err) { throw err; }
}

async function edit(chatId, msgId, teks, keyboard) {
  try {
    const opt = { chat_id: chatId, message_id: msgId, parse_mode: 'MarkdownV2' };
    if (keyboard) opt.reply_markup = keyboard;
    await bot.editMessageText(teks, opt);
  } catch (err) {
    await kirim(chatId, teks, keyboard);
  }
}

async function kirimFoto(chatId, base64Str, caption) {
  try {
    const data   = base64Str.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(data, 'base64');
    await bot.sendPhoto(chatId, buffer, { caption, parse_mode: 'MarkdownV2' });
  } catch (err) {
    console.error('[FOTO ERROR]', chatId, err.message);
    await kirim(chatId, caption);
  }
}

async function kirimBanner(chatId, teks, keyboard) {
  try {
    const opt = { caption: teks, parse_mode: 'MarkdownV2' };
    if (keyboard) opt.reply_markup = keyboard;
    await bot.sendPhoto(chatId, config.TELEGRAM.BANNER_ID, opt);
  } catch (err) {
    console.error('[BANNER ERROR]', chatId, err.message);
    await kirim(chatId, teks, keyboard);
  }
}

async function setReplyKeyboard(chatId) {
  try {
    await bot.sendMessage(chatId, '👇', {
      reply_markup: {
        keyboard: [
          [{ text: '🔍 Cek Pesanan' }, { text: '📋 Riwayat Order' }],
          [{ text: '❓ FAQ / Bantuan' }],
        ],
        resize_keyboard:   true,
        one_time_keyboard: false,
        persistent:        true,
      },
    });
  } catch (err) {
    console.error('[REPLY KB ERROR]', chatId, err.message);
  }
}

async function kirimAdmin(teks) {
  if (!ADMIN_ID || ADMIN_ID === 'ISI_CHAT_ID_ADMIN') return;
  await kirim(ADMIN_ID, teks);
}

const fn = { kirim, kirimRaw, edit, kirimFoto, kirimBanner, setReplyKeyboard, kirimAdmin };

function startNormal() {
  console.log('[BOT] Mode normal aktif\n');

  // Auto-release reservasi expired setiap 5 menit
  setInterval(() => {
    db.autoLepasReservasi();
  }, 5 * 60 * 1000);

  // Session timeout
  session.mulaiAutoTimeout(() => {});

  // Laporan harian
  admin.mulaiLaporanHarian(kirimAdmin);

  bot.on('message', async (msg) => {
    if (!msg.text) return;
    const chatId    = msg.chat.id;
    const firstName = (msg.from && msg.from.first_name) || '';

    if (db.cekBlacklist(chatId)) {
      return bot.sendMessage(chatId,
        '🚫 Akun kamu diblokir\\. Hubungi admin jika ada pertanyaan\\.', {
          parse_mode: 'MarkdownV2',
        }
      );
    }

    if (!admin.isAdmin(chatId)) {
      const spam = antispam.cek(chatId);
      if (spam.spam) {
        console.log('[SPAM]', chatId, spam.tipe);
        return kirim(chatId, '🚫 ' + spam.alasan);
      }
      if (spam.warning) await kirim(chatId, spam.pesan);
    }

    db.simpanPelanggan(chatId, msg.from.username, firstName);
    console.log('[MSG]', chatId, '(' + (msg.from.username || firstName || 'user') + '):', msg.text);
    bot.sendChatAction(chatId, 'typing').catch(() => {});

    try {
      await handler.onTeks(chatId, msg.text, firstName, fn);
    } catch (err) {
      console.error('[MSG ERROR]', chatId, err.message);
      await kirim(chatId, '⚠️ Ada error\\. Ketik /start untuk mulai lagi\\.');
    }
  });

  bot.on('callback_query', async (q) => {
    const chatId = q.message.chat.id;
    const msgId  = q.message.message_id;

    if (db.cekBlacklist(chatId)) {
      return bot.answerCallbackQuery(q.id, { text: '🚫 Akun kamu diblokir.' });
    }

    if (!admin.isAdmin(chatId)) {
      const spam = antispam.cek(chatId);
      if (spam.spam) {
        return bot.answerCallbackQuery(q.id, {
          text: 'Terlalu cepat! Tunggu sebentar ya 😅', show_alert: false,
        });
      }
    }

    bot.answerCallbackQuery(q.id).catch(() => {});
    console.log('[BTN]', chatId, ':', q.data);

    try {
      await handler.onCallback(chatId, q.data, msgId, fn);
    } catch (err) {
      console.error('[BTN ERROR]', chatId, err.message);
    }
  });

  bot.on('polling_error', (err) => {
    console.error('[POLLING ERROR]', err.message);
    if (err.message.includes('401')) {
      console.error('[FATAL] Token tidak valid!');
      process.exit(1);
    }
  });
}

// ── Startup ───────────────────────────────────────────────────
bot.getMe().then(async (me) => {
  console.log('✅ Bot terhubung sebagai @' + me.username + '\n');

  if (!setup.sudahSetup(config)) {
    await setup.mulaiSetup(bot, ADMIN_ID, (fileId) => {
      config.TELEGRAM.BANNER_ID = fileId;
      startNormal();
      kirimAdmin('✅ *Bot ' + esc(config.TOKO.NAMA) + ' V6 Online\\!*\n\nBot siap menerima pelanggan 🚀');
    });
  } else {
    startNormal();
    kirimAdmin(
      '✅ *Bot ' + esc(config.TOKO.NAMA) + ' V6 Online\\!*\n\n' +
      'Fitur baru:\n' +
      '\\- Produk manual dengan sistem reservasi\n' +
      '\\- Notif stok habis ke admin\n' +
      '\\- Auto\\-release reservasi expired\n' +
      '\\- Rekap omzet Premku vs Manual'
    );
  }
}).catch(err => {
  console.error('[STARTUP ERROR]', err.message);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('\nBot dihentikan. Sampai jumpa!');
  bot.stopPolling();
  process.exit(0);
});
