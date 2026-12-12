import CatalogPage from '../../src/views/MerchandisePage.jsx';

export default function CatalogRoute() {
  const adminWhatsAppNumber = process.env.VITE_ADMIN_WHATSAPP || process.env.VITE_WHATSAPP_NUMBER || '';
  return <CatalogPage adminWhatsAppNumber={adminWhatsAppNumber} />;
}
