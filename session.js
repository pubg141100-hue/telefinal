const config   = require('./config');
const sessions = new Map();

function get(chatId) {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, {
      state:        'menu',
      grouped:      null,
      grupList:     [],
      varianList:   [],
      grupDipilih:  null,
      produk:       null,
      invoice:      null,
      timer:        null,
      lastActivity: Date.now(),
      // State tambah produk manual (admin)
      adminInput:   {},
    });
  }
  return sessions.get(chatId);
}

function touch(chatId) {
  const s = sessions.get(chatId);
  if (s) s.lastActivity = Date.now();
}

function reset(chatId) {
  const s = sessions.get(chatId);
  if (s && s.timer) clearInterval(s.timer);
  sessions.delete(chatId);
}

function mulaiAutoTimeout(onTimeout) {
  setInterval(() => {
    const sekarang = Date.now();
    for (const [chatId, s] of sessions.entries()) {
      if (s.state === 'waiting_payment') continue;
      if (sekarang - s.lastActivity > config.SESSION.TIMEOUT_MS) {
        console.log('[SESSION] Timeout:', chatId, '| state:', s.state);
        reset(chatId);
        if (onTimeout) onTimeout(chatId);
      }
    }
  }, config.SESSION.CHECK_MS);
  console.log('[SESSION] Auto-timeout aktif:', config.SESSION.TIMEOUT_MS / 60000, 'menit');
}

module.exports = { get, touch, reset, mulaiAutoTimeout };
