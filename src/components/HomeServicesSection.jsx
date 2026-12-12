import { BadgeCheck, Check, ClipboardList, CreditCard, Sparkles, TicketCheck, Vote } from "lucide-react";

const catalogIcons = {
  "clipboard-list": ClipboardList,
  "credit-card": CreditCard,
  "ticket-check": TicketCheck,
  vote: Vote,
  sparkles: Sparkles
};

function CatalogCard({ entry, onContact }) {
  const Icon = catalogIcons[entry.icon] || Sparkles;
  const features = Array.isArray(entry.features) ? entry.features : [];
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
    <button className="button button-outline" type="button" onClick={onContact}>
      <BadgeCheck size={15} /> Pelajari layanan
    </button>
  </article>;
}

export default function HomeServicesSection({ entries = [], onContact, onBrowse }) {
  const activeEntries = entries.filter((entry) => entry.isActive !== false);
  const categories = [...new Set(activeEntries.map((entry) => entry.category || "Katalog"))];
  return (
    <section className="section-wrap home-services" id="katalog" aria-labelledby="home-services-title">
      <div className="section-heading">
        <span className="eyebrow">KATALOG</span>
        <h2 id="home-services-title">Layanan, paket, dan produk</h2>
        <p>Informasi katalog yang ditampilkan di sini dikelola langsung melalui dashboard.</p>
      </div>
      {activeEntries.length ? categories.map((category) => <section className="home-catalog-category" key={category}>
        <h3>{category}</h3>
        <div className="service-grid">
          {activeEntries.filter((entry) => (entry.category || "Katalog") === category).map((entry) => (
            <CatalogCard key={entry.id} entry={entry} onContact={onContact} />
          ))}
        </div>
      </section>) : <p className="empty-inline">Belum ada layanan atau produk katalog yang ditampilkan.</p>}
      {onBrowse && <div className="home-services-action">
        <button className="button button-primary" type="button" onClick={onBrowse}>Jelajahi seluruh katalog</button>
      </div>}
    </section>
  );
}
