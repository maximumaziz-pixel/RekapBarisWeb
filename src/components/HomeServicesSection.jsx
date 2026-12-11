import { ClipboardList, Vote, TicketCheck, Check } from "lucide-react";

const services = [
  {
    id: "rekap-nilai",
    icon: ClipboardList,
    tag: "Rekapitulasi Nilai LKBB",
    tone: "blue",
    summary: "Input nilai juri real-time, rekap otomatis, dan live leaderboard untuk lomba baris-berbaris.",
    price: "Gratis",
    priceNote: "untuk penyelenggara, tanpa biaya per event",
    includes: [
      "Input nilai juri real-time",
      "Live leaderboard per tingkatan",
      "Kunci & fase penilaian (penyisihan hingga grand final)",
      "Konfigurasi kriteria, bobot, dan penalti"
    ]
  },
  {
    id: "e-voting",
    icon: Vote,
    tag: "E-Voting Pasukan",
    tone: "gold",
    summary: "Voting digital untuk pasukan favorit dengan pembayaran QRIS; penghitungan suara otomatis dan aman.",
    price: "Mulai Rp1.000",
    priceNote: "per suara (ditentukan penyelenggara per event)",
    includes: [
      "Pembayaran QRIS instan (Midtrans)",
      "Voting per pasukan dengan batas waktu",
      "Rekap suara real-time & transparan",
      "Notifikasi konfirmasi via WhatsApp"
    ]
  },
  {
    id: "e-ticketing",
    icon: TicketCheck,
    tag: "E-Tiketing Penonton",
    tone: "cyan",
    summary: "Penjualan tiket penonton online dengan QR code masuk dan pencatatan transaksi yang rapi.",
    price: "Mulai Rp10.000",
    priceNote: "per tiket (kategori & harga diatur penyelenggara)",
    includes: [
      "Checkout publik tanpa akun",
      "QR code tiket untuk check-in",
      "Beberapa kategori tiket & kuota",
      "Riwayat transaksi per event"
    ]
  }
];

const packages = [
  {
    id: "starter",
    name: "Starter",
    tagline: "Untuk komunitas & event mandiri",
    price: "Rp0",
    unit: "gratis",
    tone: "blue",
    featured: false,
    features: [
      "Rekapitulasi Nilai LKBB penuh",
      "1 event aktif",
      "Live leaderboard",
      "E-Voting & E-Tiketing opsional (tarif platform)"
    ]
  },
  {
    id: "event-pro",
    name: "Event Pro",
    tagline: "Paling populer untuk penyelenggara rutin",
    price: "Rp0",
    unit: "biaya platform dari transaksi",
    tone: "gold",
    featured: true,
    features: [
      "Semua fitur Starter",
      "Event tanpa batas",
      "E-Voting Pasukan & E-Tiketing Penonton",
      "Notifikasi WhatsApp otomatis",
      "Dukungan prioritas hari-H"
    ]
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Untuk kejuaraan berskala besar",
    price: "Hubungi kami",
    unit: "penawaran khusus",
    tone: "cyan",
    featured: false,
    features: [
      "Semua fitur Event Pro",
      "Pendampingan setup & pelatihan panitia",
      "Konfigurasi kriteria khusus",
      "Dukungan SLA & pendampingan event"
    ]
  }
];

export default function HomeServicesSection({ onContact }) {
  return (
    <section className="section-wrap home-services" id="layanan" aria-labelledby="home-services-title">
      <div className="section-heading">
        <span className="eyebrow">LAYANAN &amp; PAKET HARGA</span>
        <h2 id="home-services-title">Layanan lengkap untuk setiap event</h2>
        <p>Tiga pilar layanan Rekap Baris, lengkap dengan rincian paket dan tarif yang transparan.</p>
      </div>

      <div className="service-grid">
        {services.map((service) => {
          const Icon = service.icon;
          return (
            <article className={`service-card tone-${service.tone}`} key={service.id}>
              <div className="service-card-head">
                <span className="service-icon"><Icon size={22} aria-hidden="true" /></span>
                <span className="service-tag">{service.tag}</span>
              </div>
              <p className="service-summary">{service.summary}</p>
              <ul className="service-includes">
                {service.includes.map((item) => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}
              </ul>
              <div className="service-price">
                <strong>{service.price}</strong>
                <small>{service.priceNote}</small>
              </div>
            </article>
          );
        })}
      </div>

      <div className="package-grid">
        {packages.map((pack) => (
          <article className={`package-card tone-${pack.tone}${pack.featured ? " is-featured" : ""}`} key={pack.id}>
            {pack.featured && <span className="package-badge">Paling populer</span>}
            <h3>{pack.name}</h3>
            <p className="package-tagline">{pack.tagline}</p>
            <div className="package-price"><strong>{pack.price}</strong><small>{pack.unit}</small></div>
            <ul className="package-features">
              {pack.features.map((item) => <li key={item}><Check size={14} aria-hidden="true" />{item}</li>)}
            </ul>
            <button className={`button ${pack.featured ? "button-primary" : "button-outline"}`} type="button" onClick={onContact}>
              {pack.id === "enterprise" ? "Hubungi kami" : "Mulai sekarang"}
            </button>
          </article>
        ))}
      </div>
      <p className="home-services-note">Tarif E-Voting dan E-Tiketing dapat disesuaikan oleh penyelenggara pada setiap event. Biaya platform mengikuti ketentuan yang berlaku saat event dibuat.</p>
    </section>
  );
}
