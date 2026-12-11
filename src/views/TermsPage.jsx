import LegalPage from "../components/LegalPage.jsx";

const sections = [
  {
    heading: "1. Penerimaan Ketentuan",
    body: "Dengan mengakses atau menggunakan platform Rekap Baris (rekapbaris.com), Anda menyatakan telah membaca, memahami, dan menyetujui Syarat & Ketentuan ini. Jika Anda tidak menyetujui sebagian atau seluruh ketentuan, mohon untuk tidak menggunakan layanan kami."
  },
  {
    heading: "2. Definisi Layanan",
    body: "Rekap Baris adalah platform digital untuk penyelenggaraan event yang menyediakan rekapitulasi nilai lomba baris-berbaris (LKBB), electronic voting (E-Voting) pasukan, dan electronic ticketing (E-Tiketing) penonton. Layanan disediakan bagi penyelenggara event, peserta, juri, dan penonton."
  },
  {
    heading: "3. Akun Pengguna",
    body: [
      "Sebagian fitur dapat diakses tanpa akun; fitur lain (mis. pendaftaran peserta dan dashboard penyelenggara) memerlukan akun.",
      "Anda bertanggung jawab menjaga kerahasiaan kredensial akun dan seluruh aktivitas yang terjadi melalui akun Anda.",
      "Anda wajib memberikan informasi yang benar dan mutakhir serta tidak menggunakan identitas pihak lain tanpa izin."
    ]
  },
  {
    heading: "4. Transaksi Pembayaran",
    body: [
      "Transaksi E-Voting dan E-Tiketing diproses melalui payment gateway pihak ketiga yang resmi (Midtrans), termasuk pembayaran QRIS.",
      "Rekap Baris tidak menyimpan data kartu atau kredensial pembayaran Anda. Data pembayaran ditangani langsung oleh penyedia payment gateway sesuai kebijakan mereka.",
      "Tiket dan suara voting dianggap sah setelah pembayaran terkonfirmasi lunas oleh sistem pembayaran."
    ]
  },
  {
    heading: "5. Kewajiban Penyelenggara",
    list: [
      "Menyediakan informasi event yang akurat, termasuk jadwal, tingkatan, harga, dan kuota.",
      "Menetapkan tarif E-Voting dan E-Tiketing sesuai ketentuan yang berlaku.",
      "Bertanggung jawab atas isi event dan hubungan dengan peserta serta penonton."
    ]
  },
  {
    heading: "6. Larangan Penggunaan",
    body: "Anda dilarang menggunakan platform untuk kegiatan yang melanggar hukum, memanipulasi hasil voting atau penilaian, mengunggah konten yang melanggar hak pihak lain, atau mengganggu keamanan dan ketersediaan layanan."
  },
  {
    heading: "7. Hak Kekayaan Intelektual",
    body: "Seluruh hak atas platform, perangkat lunak, logo, dan materi Rekap Baris adalah milik pengelola atau pemberi lisensi. Anda tidak diperkenankan menyalin, memodifikasi, atau mendistribusikan tanpa izin tertulis."
  },
  {
    heading: "8. Batasan Tanggung Jawab",
    body: "Layanan disediakan \"sebagaimana adanya\". Pengelola berupaya menjaga ketersediaan dan keakuratan, namun tidak bertanggung jawab atas kerugian tidak langsung yang timbul dari gangguan teknis di luar kendali wajar kami."
  },
  {
    heading: "9. Perubahan Ketentuan",
    body: "Pengelola dapat memperbarui Syarat & Ketentuan ini dari waktu ke waktu. Versi terbaru akan dipublikasikan pada halaman ini beserta tanggal pembaruan."
  },
  {
    heading: "10. Kontak",
    body: "Pertanyaan mengenai Syarat & Ketentuan dapat disampaikan melalui email resmi pengelola pada halaman Kontak."
  }
];

export default function TermsPage({ onBack }) {
  return (
    <LegalPage
      eyebrow="SYARAT & KETENTUAN"
      title="Syarat & Ketentuan"
      intro="Ketentuan penggunaan platform Rekap Baris untuk penyelenggara, peserta, juri, dan penonton."
      sections={sections}
      onBack={onBack}
    />
  );
}
