const axios  = require('axios');
const config = require('./config');

async function premkuApi(endpoint, data) {
  try {
    const res = await axios.post(config.PREMKU.BASE_URL + endpoint, {
      api_key: config.PREMKU.API_KEY,
      ...data,
    }, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 15000,
    });
    return res.data;
  } catch (err) {
    console.error('[API ERROR]', endpoint, err.message);
    return { success: false, message: 'Gagal konek ke server.' };
  }
}

function hitungHargaJual(hargaModal) {
  const { MARKUP_TYPE, MARKUP } = config.TOKO;
  const harga = MARKUP_TYPE === 'percent'
    ? hargaModal + (hargaModal * MARKUP / 100)
    : hargaModal + MARKUP;
  return Math.ceil(harga / 100) * 100;
}

async function getProduk() {
  const res = await premkuApi('products', {});
  if (!res || !res.success) return null;
  return res.products.map(p => ({
    ...p,
    harga_jual: hitungHargaJual(p.price),
  }));
}

async function buatTagihan(amount) {
  return await premkuApi('pay', { amount });
}

async function cekStatus(invoice) {
  return await premkuApi('status', { invoice });
}

module.exports = { getProduk, buatTagihan, cekStatus };
