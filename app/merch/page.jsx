import MerchandisePage from '../../src/views/MerchandisePage.jsx';

export default function MerchPage() {
  return <MerchandisePage adminWhatsAppNumber={process.env.VITE_ADMIN_WHATSAPP || ''} />;
}
