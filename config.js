module.exports = {
  TELEGRAM: {
    TOKEN:     'ISI_TOKEN_BOTFATHER',
    BANNER_ID: '',   // ← otomatis diisi saat mode setup
  },
  PREMKU: {
    BASE_URL: 'https://premku.com/api/',
    API_KEY:  'ISI_API_KEY_PREMKU',
  },
  TOKO: {
    NAMA:          'Premiumin',
    ADMIN_CHAT_ID: 'ISI_CHAT_ID_ADMIN',
    MARKUP_TYPE:   'percent',
    MARKUP:        10,
  },
  DATABASE: {
    PATH: './data/orders.db',
  },
  POLLING: {
    INTERVAL_MS: 5000,
    TIMEOUT_MS:  600000,
  },
  SESSION: {
    TIMEOUT_MS: 600000,   // timeout session 10 menit
    CHECK_MS:   300000,   // cek session expired setiap 5 menit
  },
  FAQ: [
    {
      pertanyaan: 'Apa itu akun premium sharing?',
      jawaban:    'Akun premium sharing artinya 1 akun dipakai bersama beberapa orang, tapi tetap bisa menikmati semua fitur premium.',
    },
    {
      pertanyaan: 'Berapa lama proses pengiriman akun?',
      jawaban:    'Otomatis! Setelah pembayaran terkonfirmasi, akun langsung dikirim ke chat ini dalam hitungan detik.',
    },
    {
      pertanyaan: 'Bagaimana cara bayar?',
      jawaban:    'Bayar via QRIS — scan barcode yang dikirim bot menggunakan aplikasi dompet digital atau mobile banking apapun.',
    },
    {
      pertanyaan: 'Apakah ada garansi?',
      jawaban:    'Ada! Jika akun bermasalah sebelum masa aktif habis, hubungi admin untuk klaim garansi.',
    },
    {
      pertanyaan: 'Bagaimana cara cek pesanan saya?',
      jawaban:    'Tap menu "Cek Pesanan" di bawah lalu masukkan nomor invoice yang dikirim bot saat order.',
    },
  ],
};
