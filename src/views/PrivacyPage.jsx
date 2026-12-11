import LegalPage from "../components/LegalPage.jsx";

const sections = [
  {
    heading: "1. Pendahuluan",
    body: "Kebijakan Privasi ini menjelaskan bagaimana Rekap Baris mengumpulkan, menggunakan, menyimpan, dan melindungi data pribadi Anda saat menggunakan platform rekapbaris.com."
  },
  {
    heading: "2. Data yang Kami Kumpulkan",
    list: [
      "Data identitas: nama, alamat email, dan foto profil (mis. melalui Google OAuth).",
      "Data kontak: nomor WhatsApp untuk notifikasi transaksi dan pemulihan kata sandi.",
      "Data event: informasi peserta, pasukan, dan berkas pendaftaran yang Anda unggah.",
      "Data transaksi: riwayat pembayaran E-Voting dan E-Tiketing (tanpa data kartu/kredensial pembayaran).",
      "Data teknis: alamat IP, jenis perangkat, dan log penggunaan untuk keamanan dan pemeliharaan."
    ]
  },
  {
    heading: "3. Dasar dan Tujuan Pemrosesan",
    body: "Kami memproses data untuk menyediakan layanan, memproses pendaftaran dan pembayaran, mengirim notifikasi transaksi, menjaga keamanan platform, serta memenuhi kewajiban hukum yang berlaku."
  },
  {
    heading: "4. Pembagian Data kepada Pihak Ketiga",
    body: "Kami hanya membagikan data seperlunya kepada penyedia layanan yang mendukung operasional, antara lain:",
    list: [
      "Midtrans — pemrosesan pembayaran QRIS dan gateway pembayaran lainnya.",
      "Fonnte — pengiriman notifikasi WhatsApp.",
      "Hostinger — layanan email resmi domain.",
      "Cloudflare — keamanan, DNS, dan CDN.",
      "Google — autentikasi masuk melalui akun Google."
    ]
  },
  {
    heading: "5. Penyimpanan dan Keamanan",
    body: "Data disimpan pada server yang kami kelola dengan pembatasan akses, enkripsi koneksi (HTTPS), serta pencadangan berkala. Kami menerapkan langkah teknis dan organisasi yang wajar untuk melindungi data dari akses tidak sah."
  },
  {
    heading: "6. Retensi Data",
    body: "Data disimpan selama diperlukan untuk menyediakan layanan dan memenuhi kewajiban hukum. Data yang tidak lagi diperlukan akan dihapus atau dianonimkan sesuai kebijakan retensi kami."
  },
  {
    heading: "7. Hak Anda",
    list: [
      "Mengakses dan memperbarui data pribadi melalui pengaturan akun.",
      "Meminta penghapusan akun dan data terkait, sepanjang tidak bertentangan dengan kewajiban hukum.",
      "Menarik persetujuan atau mengajukan pertanyaan mengenai pemrosesan data melalui kanal kontak resmi."
    ]
  },
  {
    heading: "8. Cookie dan Teknologi Serupa",
    body: "Kami menggunakan cookie sesi untuk autentikasi dan menjaga keamanan sesi login. Anda dapat mengatur cookie melalui pengaturan peramban, namun menonaktifkannya dapat memengaruhi fungsi layanan."
  },
  {
    heading: "9. Perubahan Kebijakan",
    body: "Kebijakan ini dapat diperbarui sewaktu-waktu. Perubahan akan dipublikasikan pada halaman ini beserta tanggal pembaruan."
  },
  {
    heading: "10. Kontak",
    body: "Untuk pertanyaan mengenai privasi dan data pribadi, hubungi pengelola melalui email resmi pada halaman Kontak."
  }
];

export default function PrivacyPage({ onBack }) {
  return (
    <LegalPage
      eyebrow="KEBIJAKAN PRIVASI"
      title="Kebijakan Privasi"
      intro="Bagaimana Rekap Baris mengumpulkan, menggunakan, dan melindungi data pribadi Anda."
      sections={sections}
      onBack={onBack}
    />
  );
}
