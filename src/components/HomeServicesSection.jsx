import { BadgeCheck, Check, ClipboardList, CreditCard, Sparkles, TicketCheck, Vote } from "lucide-react";
import { adminWhatsAppUrl, catalogInquiryMessage } from "../utils/admin-whatsapp.js";

const adminWhatsAppNumber = import.meta.env.VITE_ADMIN_WHATSAPP || import.meta.env.VITE_WHATSAPP_NUMBER;

const catalogIcons = {
  "clipboard-list": ClipboardList,
  "credit-card": CreditCard,
  "ticket-check": TicketCheck,
  vote: Vote,
  sparkles: Sparkles
};

function CatalogCard({ entry }) {
  const Icon = catalogIcons[entry.icon] || Sparkles;
  const features = Array.isArray(entry.features) ? entry.features : [];
  const contactUrl = adminWhatsAppUrl(adminWhatsAppNumber, catalogInquiryMessage(entry));
  return <article className={`service-card tone-${entry.accent || "blue"}`}>
    <div className="service-card-head">
      <span className="service-icon">{entry.imageUrl
        ? <img src={entry.imageUrl} alt="" loading="lazy" decoding="async" />
        : <Icon size={22} aria-hidden="true" />}</span>
      <span className="service-tag">{entry.title}</span>
    </div>
    {entry.badge && <span className="package-badge">{entry.badge}</span>}
    <p className="service-summary">{entry.description}</p>
    {features.length > 0 && <ul className="service-includes">
      {features.map((feature) => <li key={feature}><Check size={14} aria-hidden="true" />{feature}</li>)}
    </ul>}
    <div className="service-price">
      <strong>{entry.priceText}</strong>
      {entry.priceNote && <small>{entry.priceNote}</small>}
    </div>
    {contactUrl ? <a className="button button-outline" href={contactUrl} target="_blank" rel="noopener noreferrer">
      <BadgeCheck size={15} /> Pelajari layanan
    </a> : <button className="button button-outline" type="button" disabled title="WhatsApp admin belum dikonfigurasi">
      <BadgeCheck size={15} /> Pelajari layanan
    </button>}
  </article>;
}

export default function HomeServicesSection({
  entries = [],
  products = [],
  catalogError = false,
  productsError = false,
  onBrowse,
  homeReveal = false
}) {
  const activeEntries = entries.filter((entry) => entry.isActive !== false);
  return (
    <section className={`section-wrap home-services home-anchor-section${homeReveal ? " home-scroll-reveal" : ""}`} id="katalog" aria-labelledby="home-services-title">
      <div className="section-heading">
        <span className="eyebrow">KATALOG</span>
        <h2 id="home-services-title">Layanan, paket, dan produk</h2>
        <p>Informasi katalog yang ditampilkan di sini dikelola langsung melalui dashboard.</p>
      </div>
      {activeEntries.length > 0 && <div className="service-grid">
          {activeEntries.map((entry) => (
            <CatalogCard key={entry.id} entry={entry} />
          ))}
      </div>}
      {!activeEntries.length && <p className="empty-inline">{catalogError
        ? "Layanan katalog sementara belum dapat dimuat. Silakan coba kembali nanti."
        : "Belum ada layanan katalog yang ditampilkan."}</p>}
      {products.length > 0 && <div className="home-catalog-products">
        <h3>Produk katalog</h3>
        <div className="home-product-grid">{products.slice(0, 4).map((product) => (
          <article className="home-product-card" key={product.id}>
            {product.imageUrl && <img src={product.imageUrl} alt={product.name} loading="lazy" decoding="async" />}
            <strong>{product.name}</strong>
            <span>{product.description || "Produk Rekap Baris"}</span>
            <small>{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(product.price || 0)}</small>
          </article>
        ))}</div>
      </div>}
      {!products.length && <div className="home-catalog-products">
        <h3>Produk katalog</h3>
        <p className="empty-inline">{productsError
          ? "Produk katalog sementara belum dapat dimuat. Silakan coba kembali nanti."
          : "Belum ada produk katalog yang tersedia."}</p>
      </div>}
      {onBrowse && <div className="home-services-action">
        <button className="button button-primary" type="button" onClick={onBrowse}>Jelajahi seluruh katalog</button>
      </div>}
    </section>
  );
}
