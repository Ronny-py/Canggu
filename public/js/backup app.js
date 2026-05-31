const KATEGORI = {
  masuk:  ['Iuran Bulanan', 'Iuran Keamanan', 'Denda', 'Donasi', 'Lainnya'],
  keluar: ['Kebersihan', 'Keamanan', 'Perbaikan', 'Listrik/Air', 'ATK', 'Konsumsi', 'Lainnya']
};

let state = { bulan: '', tahun: '', filterJenis: '' };

function getFilterNow() {
  const now = new Date();
  state.bulan = String(now.getMonth() + 1).padStart(2, '0');
  state.tahun = String(now.getFullYear());
}

async function renderSaldo() {
  const data = await api.fetchRingkasan(state.bulan, state.tahun);
  document.getElementById('total-masuk').textContent  = ui.rupiah(data.masuk);
  document.getElementById('total-keluar').textContent = ui.rupiah(data.keluar);
  document.getElementById('total-saldo').textContent  = ui.rupiah(data.saldo);
}

async function renderTabel() {
  const rows  = await api.fetchTransaksi(state.bulan, state.tahun, state.filterJenis);
  const tbody = document.getElementById('tbody');

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="kosong">📋 Belum ada transaksi</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    let blokVal = r.blok     || '';
    let noVal   = r.no_rumah || '';
    let namaVal = r.nama     || '';
    let waVal   = r.wa       || '';
    let ketVal  = r.keterangan || '';

    // Fallback parse data lama: "Blok D/25/38 - Ronny WA: 08159959605"
    if (!blokVal && ketVal) {
      const m = ketVal.match(/Blok\s+([A-Z])\/([^\s]+)\s*-\s*([^W(]+?)(?:\s*(?:WA:|WA\s*:)\s*(\S+))?(?:\s*\(([^)]+)\))?/i);
      if (m) {
        blokVal = m[1] || '';
        noVal   = m[2] || '';
        namaVal = namaVal || (m[3] || '').trim();
        waVal   = waVal   || (m[4] || '').trim();
        ketVal  = (m[5]  || '').trim();
      }
    }

    const labelBlok = (blokVal || noVal)
      ? `<span class="badge-blok">${blokVal}${noVal ? '/' + noVal : ''}</span>`
      : '<span style="color:#bbb">—</span>';

    const labelWA = waVal
      ? `<a href="https://wa.me/${waVal.replace(/\D/g,'')}" target="_blank"
            style="color:#25D366;text-decoration:none;white-space:nowrap;">📱 ${waVal}</a>`
      : '<span style="color:#bbb">—</span>';

    // Tombol bukti — pakai data-* supaya tidak butuh fungsi global
    const labelBukti = r.bukti_url
      ? `<button class="btn-bukti" data-bukti='${JSON.stringify(r)}'>🖼 Lihat</button>`
      : '<span style="color:#bbb;font-size:12px">—</span>';

    return `<tr>
      <td>${ui.tanggalIndo(r.tanggal)}</td>
      <td><span class="badge ${r.jenis}">${r.jenis === 'masuk' ? '↑ Masuk' : '↓ Keluar'}</span></td>
      <td>${r.kategori}</td>
      <td>${labelBlok}</td>
      <td>${namaVal || '<span style="color:#bbb">—</span>'}</td>
      <td>${labelWA}</td>
      <td class="ket-cell">${ketVal || '<span style="color:#bbb">—</span>'}</td>
      <td class="nominal-${r.jenis}">${r.jenis === 'masuk' ? '+' : '-'} ${ui.rupiah(r.jumlah)}</td>
      <td>${labelBukti}</td>
      <td><button class="btn btn-merah" data-hapus-id="${r.id}">Hapus</button></td>
    </tr>`;
  }).join('');
}

async function refresh() {
  await renderSaldo();
  await renderTabel();
  document.getElementById('judul-periode').textContent =
    `${ui.getNamaBulan(state.bulan)} ${state.tahun}`;
}

function updateKategori() {
  const jenis = document.getElementById('f-jenis').value;
  const sel   = document.getElementById('f-kategori');
  sel.innerHTML = KATEGORI[jenis].map(k => `<option>${k}</option>`).join('');
}

async function submitForm(e) {
  e.preventDefault();
  const data = {
    tanggal:    document.getElementById('f-tanggal').value,
    jenis:      document.getElementById('f-jenis').value,
    kategori:   document.getElementById('f-kategori').value,
    keterangan: document.getElementById('f-keterangan').value,
    jumlah:     document.getElementById('f-jumlah').value
  };
  const res = await api.tambahTransaksi(data);
  if (res.success) {
    ui.toast('Transaksi berhasil disimpan ✔');
    e.target.reset();
    document.getElementById('f-tanggal').value = new Date().toISOString().split('T')[0];
    updateKategori();
    refresh();
  } else {
    ui.toast(res.error || 'Gagal menyimpan', 'error');
  }
}

function initFilter() {
  const selBulan = document.getElementById('sel-bulan');
  const selTahun = document.getElementById('sel-tahun');
  const selJenis = document.getElementById('sel-jenis');

  const namaBulan = ['Januari','Februari','Maret','April','Mei','Juni',
                     'Juli','Agustus','September','Oktober','November','Desember'];
  namaBulan.forEach((n, i) => {
    const v = String(i + 1).padStart(2, '0');
    selBulan.innerHTML += `<option value="${v}" ${v === state.bulan ? 'selected' : ''}>${n}</option>`;
  });

  const tahunNow = parseInt(state.tahun);
  for (let t = tahunNow - 2; t <= tahunNow + 1; t++) {
    selTahun.innerHTML += `<option value="${t}" ${t == tahunNow ? 'selected' : ''}>${t}</option>`;
  }

  selBulan.addEventListener('change', () => { state.bulan = selBulan.value; refresh(); });
  selTahun.addEventListener('change', () => { state.tahun = selTahun.value; refresh(); });
  selJenis.addEventListener('change', () => { state.filterJenis = selJenis.value; refresh(); });
}

// ── Event delegation — satu listener untuk semua tombol di tabel ──
document.addEventListener('click', async (e) => {

  // Tombol HAPUS
  const btnHapus = e.target.closest('[data-hapus-id]');
  if (btnHapus) {
    if (!confirm('Hapus transaksi ini?')) return;
    await api.hapusTransaksi(btnHapus.dataset.hapusId);
    ui.toast('Transaksi dihapus');
    refresh();
    return;
  }

  // Tombol LIHAT BUKTI
  const btnBukti = e.target.closest('[data-bukti]');
  if (btnBukti) {
    try {
      const r   = JSON.parse(btnBukti.dataset.bukti);
      const url = r.bukti_url || '';

      const blok  = r.blok     || '—';
      const no    = r.no_rumah || '—';
      const nama  = r.nama     || '—';
      const wa    = r.wa       || '—';
      const ket   = r.keterangan || '—';

      document.getElementById('modal-judul').textContent = `Bukti Transfer – Blok ${blok}/${no}`;
      document.getElementById('modal-sub').textContent   = `${r.kategori} · ${r.tanggal}`;
      document.getElementById('modal-detail').innerHTML  = `
        <div class="modal-detail-item"><div class="modal-detail-label">📍 Blok / No Rumah</div><div class="modal-detail-val">Blok ${blok} / No. ${no}</div></div>
        <div class="modal-detail-item"><div class="modal-detail-label">👤 Nama</div><div class="modal-detail-val">${nama}</div></div>
        <div class="modal-detail-item"><div class="modal-detail-label">📱 No. WhatsApp</div><div class="modal-detail-val">${wa}</div></div>
        <div class="modal-detail-item"><div class="modal-detail-label">📝 Keterangan</div><div class="modal-detail-val">${ket}</div></div>
      `;

      const img    = document.getElementById('modal-bukti-img');
      const pdfDiv = document.getElementById('modal-bukti-pdf');
      const link   = document.getElementById('modal-bukti-link');

      if (url && url.toLowerCase().endsWith('.pdf')) {
        img.style.display = 'none'; pdfDiv.style.display = 'block';
        document.getElementById('modal-pdf-name').textContent = url.split('/').pop();
        document.getElementById('modal-pdf-link').href = url;
      } else if (url) {
        pdfDiv.style.display = 'none'; img.style.display = 'block';
        img.src = url;
      } else {
        pdfDiv.style.display = 'none'; img.style.display = 'block';
        img.src = ''; img.alt = 'Bukti tidak tersedia';
      }

      link.href = url || '#';
      link.style.display = url ? 'block' : 'none';
      document.getElementById('modal-bukti').style.display = 'flex';
    } catch(err) {
      console.error('Error buka bukti:', err);
    }
    return;
  }
});

// Tutup modal klik di luar
document.addEventListener('click', (e) => {
  const modal = document.getElementById('modal-bukti');
  if (modal && e.target === modal) modal.style.display = 'none';
});

window.addEventListener('DOMContentLoaded', () => {
  getFilterNow();
  initFilter();
  document.getElementById('f-tanggal').value = new Date().toISOString().split('T')[0];
  updateKategori();
  document.getElementById('f-jenis').addEventListener('change', updateKategori);
  document.getElementById('form-transaksi').addEventListener('submit', submitForm);
  refresh();
});
