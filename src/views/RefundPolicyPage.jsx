import LegalPage from "../components/LegalPage.jsx";

const sections = [
  {
    heading: "1. Ruang Lingkup",
    body: "Kebijakan Pengembalian Dana ini berlaku untuk transaksi E-Voting (suara voting) dan E-Tiketing (tiket penonton) yang diproses melalui platform Rekap Baris dengan payment gateway Midtrans."
  },
  {
    heading: "2. Prinsip Umum",
    list: [
      "E-Voting bersifat final dan tidak dapat dibatalkan setelah suara tercatat, karena suara langsung dihitung dalam hasil.",
      "E-Tiketing dapat diajukan pengembalian dana sesuai ketentuan di bawah ini.",
      "Semua pengajuan diperiksa berdasarkan bukti transaksi dan status event."
    ]
  },
  {
    heading: "3. Kondisi yang Dapat Dikembalikan",
    list: [
      "Pembayaran ganda (dobel) untuk transaksi yang sama.",
      "Pembayaran berhasil namun tiket atau suara tidak diterbitkan oleh sistem.",
      "Event dibatalkan sepenuhnya oleh penyelenggara dan tiket tidak dialihkan ke jadwal pengganti.",
      "Kesalahan teknis lain yang terbukti menyebabkan transaksi tidak sesuai."
    ]
  },
  {
    heading: "4. Kondisi yang Tidak Dapat Dikembalikan",
    list: [
      "Suara E-Voting yang sudah tercatat dan dihitung.",
      "Perubahan keputusan atau ketidakhadiran penonton atas kehendak sendiri.",
      "Event yang tetap berlangsung sesuai jadwal meskipun sebagian isi berubah.",
      "Pelanggaran ketentuan oleh pembeli (mis. penyalahgunaan tiket)."
    ]
  },
  {
    heading: "5. Cara Mengajukan",
    body: [
      "Ajukan permohonan melalui kanal kontak resmi dengan menyertakan kode transaksi, bukti pembayaran, dan alasan pengajuan.",
      "Sertakan detail yang cukup agar tim dapat memverifikasi transaksi dengan cepat."
    ]
  },
  {
    heading: "6. Waktu Proses",
    body: "Pengajuan diverifikasi maksimal 7 hari kerja sejak diterima. Jika disetujui, dana dikembalikan melalui metode pembayaran asal atau transfer bank, dengan waktu penyelesaian mengikuti proses payment gateway dan bank terkait (umumnya 3–14 hari kerja)."
  },
  {
    heading: "7. Biaya",
    body: "Biaya administrasi atau biaya gateway yang tidak dapat ditarik kembali dapat dikurangkan dari jumlah pengembalian, sepanjang diizinkan oleh ketentuan penyedia pembayaran."
  },
  {
    heading: "8. Kontak",
    body: "Untuk pengajuan atau pertanyaan mengenai pengembalian dana, hubungi pengelola melalui email resmi pada halaman Kontak."
  }
];

export default function RefundPolicyPage({ onBack }) {
  return (
    <LegalPage
      eyebrow="KEBIJAKAN PENGEMBALIAN DANA"
      title="Kebijakan Pengembalian Dana"
      intro="Ketentuan pengembalian dana untuk transaksi E-Voting dan E-Tiketing di platform Rekap Baris."
      sections={sections}
      onBack={onBack}
    />
  );
}
