function rupiah(angka) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);
}

function tanggalIndo(str) {
  if (!str) return '-';
  const [y, m, d] = str.split('-');
  const bln = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d} ${bln[parseInt(m)]} ${y}`;
}

function toast(pesan, tipe = 'sukses') {
  const el = document.getElementById('toast');
  el.textContent = pesan;
  el.className = `toast show ${tipe}`;
  setTimeout(() => el.className = 'toast', 2500);
}

function getNamaBulan(bulan) {
  const nama = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return nama[parseInt(bulan)];
}

window.ui = { rupiah, tanggalIndo, toast, getNamaBulan };
