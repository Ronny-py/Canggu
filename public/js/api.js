// api.js — semua request ke backend, token JWT disertakan otomatis

const BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + getToken()
  };
}

// Jika token tidak valid / expired, redirect ke login
async function handleRes(res) {
  if (res.status === 401) {
    localStorage.removeItem('token');
    window.location.href = '/login';
    return null;
  }
  return res.json();
}

const api = {
  async fetchTransaksi(bulan, tahun, jenis = '') {
    const params = new URLSearchParams({ bulan, tahun });
    if (jenis) params.append('jenis', jenis);
    const res = await fetch(`${BASE}/transaksi?${params}`, {
      headers: authHeaders()
    });
    return handleRes(res);
  },

  async fetchRingkasan(bulan, tahun) {
    const params = new URLSearchParams({ bulan, tahun });
    const res = await fetch(`${BASE}/transaksi/ringkasan?${params}`, {
      headers: authHeaders()
    });
    return handleRes(res);
  },

  async tambahTransaksi(data) {
    const res = await fetch(`${BASE}/transaksi`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(data)
    });
    return handleRes(res);
  },

  async hapusTransaksi(id) {
    const res = await fetch(`${BASE}/transaksi/${id}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    return handleRes(res);
  }
};
